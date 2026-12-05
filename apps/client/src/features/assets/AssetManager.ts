import { CompressedTexture, MeshStandardMaterial, NoColorSpace, RepeatWrapping, SRGBColorSpace, TextureLoader, Vector2, Mesh, RGBAFormat, RGBFormat, RGFormat, RedFormat, SkinnedMesh, Texture, type Skeleton, type WebGLRenderer } from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'

import { collectAssetResources, type AssetResource } from './collectAssetResources'
import { type AssetDefinition, type AssetInstance, type AssetLease } from './assetTypes'

import { SURFACE_MATERIALS, type SurfaceMaterialDefinition, type SurfaceMaterialId } from '../surfaces/surfaceMaterials'
import { estimateTextureBytes } from '../diagnostics/estimateTextureBytes'

type Entry = {
  key: string
  assetId: string
  resolvedUrl: string
  owners: number
  promise?: Promise<GLTF>
  resources?: ReturnType<typeof collectAssetResources>
  state: 'pending' | 'loaded' | 'failed'
  fallbackReason: string | null
  error: string | null
}
type Input = { renderer: WebGLRenderer; manifest: readonly AssetDefinition[] }

export class AssetManager {
  private readonly loader = new GLTFLoader()
  private readonly ktx2: KTX2Loader
  private readonly definitions = new Map<string, AssetDefinition>()
  private readonly entries = new Map<string, Entry>()
  private readonly leases = new Set<AssetLease>()
  private readonly instances = new Set<AssetInstance>()
  private readonly resourceOwners = new Map<AssetResource, number>()
  private readonly imageOwners = new Map<ImageBitmap, number>()
  private readonly uncompressedFormats = new Set<number>([RGBAFormat, RGBFormat, RGFormat, RedFormat])
  private readonly surfaceMaterials = new Map<SurfaceMaterialId, MeshStandardMaterial>()
  private readonly surfaceOwners = new Map<SurfaceMaterialId, number>()
  private readonly surfaceTextures = new Map<string, Texture>()
  private readonly surfaceTextureLoads = new Map<Texture, Promise<unknown>>()
  private readonly surfaceTextureErrors = new Map<Texture, string>()
  private readonly surfaceLoads = new Set<Promise<unknown>>()
  private readonly surfaceErrors = new Map<string, string>()
  private disposed = false
  private disposal: Promise<void> | undefined

  constructor({ renderer, manifest }: Input) {
    this.ktx2 = new KTX2Loader()
      .setTranscoderPath(`${import.meta.env.BASE_URL}basis/`)
      .setWorkerLimit(2)
      .detectSupport(renderer)
    this.loader.setKTX2Loader(this.ktx2)
    for (const definition of manifest) {
      const { assetId } = definition

      if (this.definitions.has(assetId)) {
        throw new Error(`Duplicate assetId: ${assetId}`)
      }
      this.definitions.set(assetId, definition)
    }
    // Donor metadata describes the Blender pivot; Three.js expects a numeric pivot.
    this.loader.register(parser => ({
      name: 'LAST_OASIS_PIVOT_METADATA',
      beforeRoot: async () => {
        for (const { extras } of parser.json.nodes ?? []) {
          if (extras !== undefined && typeof extras.pivot === 'string') {
            extras.pivotDescription = extras.pivot
            delete extras.pivot
          }
        }
      },
    }))
  }

  private load({ originalUrl, ktx2Url }: AssetDefinition, entry: Entry): Promise<GLTF> {
    const original = new URL(originalUrl, new URL(import.meta.env.BASE_URL, document.baseURI)).href
    const selected = ktx2Url === undefined ? original : new URL(ktx2Url, new URL(import.meta.env.BASE_URL, document.baseURI)).href

    entry.resolvedUrl = selected
    entry.fallbackReason = ktx2Url === undefined ? 'No KTX2 variant in manifest; using original.' : null
    return this.loader.loadAsync(selected).catch((cause: unknown) => {
      if (ktx2Url !== undefined && this.disposed === false) {
        const message = cause instanceof Error ? cause.message : String(cause)

        entry.resolvedUrl = original
        entry.fallbackReason = `KTX2 load/transcode failed: ${message}; using original.`
        return this.loader.loadAsync(original)
      }
      throw cause
    }).then(gltf => {
      const { scene } = gltf
      const resources = collectAssetResources(gltf.scenes)
      let uncompressed = 0

      scene.userData.performanceModelUrl = entry.resolvedUrl
      scene.traverse(object => {
        if (object instanceof Mesh) {
          for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
            for (const texture of Object.values(material)) {
              if (texture instanceof Texture) {
                const reference = gltf.parser.associations.get(texture)
                const gpuCompressed = texture instanceof CompressedTexture && this.uncompressedFormats.has(texture.format) === false
                const source: unknown = reference?.textures === undefined ? undefined : (gltf.parser.json.textures?.[reference.textures]?.extensions?.KHR_texture_basisu?.source ?? gltf.parser.json.textures?.[reference.textures]?.source)

                if (typeof source === 'number') {
                  texture.userData.performanceImageOrigin = `${entry.resolvedUrl}#image=${source}`
                }
                uncompressed += Number(gpuCompressed === false)
              }
            }
          }
        }
      })
      if (ktx2Url !== undefined && entry.resolvedUrl === selected && uncompressed > 0) {
        entry.fallbackReason = 'KTX2 transcoded to an uncompressed GPU format; see supportedCompressedFormats.'
      }
      entry.resources = resources
      entry.state = 'loaded'
      for (const resource of resources.resources) {
        this.resourceOwners.set(resource, (this.resourceOwners.get(resource) ?? 0) + 1)
      }
      for (const image of resources.images) {
        this.imageOwners.set(image, (this.imageOwners.get(image) ?? 0) + 1)
      }
      if (entry.owners === 0) {
        this.evict(entry)
      }
      return gltf
    }).catch((cause: unknown) => {
      entry.state = 'failed'
      entry.error = cause instanceof Error ? cause.message : String(cause)
      if (entry.owners === 0) {
        this.evict(entry)
      }
      throw cause
    })
  }

  private evict(entry: Entry) {
    const { resources, state, key } = entry

    if ((state === 'loaded' || state === 'failed') && this.entries.get(key) === entry) {
      this.entries.delete(key)
      delete entry.promise
      delete entry.resources
      if (resources !== undefined) {
        for (const resource of resources.resources) {
          const owners = (this.resourceOwners.get(resource) ?? 1) - 1

          if (owners > 0) {
            this.resourceOwners.set(resource, owners)
          } else {
            resource.dispose()
            this.resourceOwners.delete(resource)
          }
        }
        for (const image of resources.images) {
          const owners = (this.imageOwners.get(image) ?? 1) - 1

          if (owners > 0) {
            this.imageOwners.set(image, owners)
          } else {
            image.close()
            this.imageOwners.delete(image)
          }
        }
      }
    }
  }

  acquire(assetId: string): AssetLease {
    const definition = this.definitions.get(assetId)

    if (this.disposed === false && definition !== undefined) {
      const url = new URL(definition.ktx2Url ?? definition.originalUrl, new URL(import.meta.env.BASE_URL, document.baseURI)).href
      const key = JSON.stringify([assetId, url])
      const entry: Entry = this.entries.get(key) ?? {
        key, assetId, resolvedUrl: url, owners: 0, state: 'pending', fallbackReason: null, error: null,
      }
      const skeletons = new Set<Skeleton>()
      const promise = entry.promise ?? this.load(definition, entry)
      let active = true
      let instance: AssetInstance | undefined
      const ready = promise.then(({ scene, animations }) => {
        if (active && this.disposed === false) {
          const object = clone(scene)

          object.traverse(node => {
            if (node instanceof SkinnedMesh) {
              skeletons.add(node.skeleton)
            }
          })
          instance = { object, animations }
          this.instances.add(instance)
          return instance
        }
        throw new Error(`Asset lease released: ${assetId}`)
      })
      const release = () => {
        if (active) {
          active = false
          if (instance !== undefined) {
            instance.object.removeFromParent()
            this.instances.delete(instance)
          }
          for (const skeleton of skeletons) {
            skeleton.dispose()
          }
          skeletons.clear()
          entry.owners -= 1
          this.leases.delete(lease)
          if (entry.owners === 0) {
            this.evict(entry)
          }
        }
      }
      const lease = { ready, release }

      this.entries.set(key, entry)
      entry.promise = promise
      entry.owners += 1
      this.leases.add(lease)
      return lease
    }
    throw new Error(this.disposed ? 'AssetManager disposed' : `Unknown assetId: ${assetId}`)
  }

  getSurfaceMaterial(materialId: SurfaceMaterialId): MeshStandardMaterial {
    const cached = this.surfaceMaterials.get(materialId)
    const definition: SurfaceMaterialDefinition = SURFACE_MATERIALS[materialId]
    const { baseColor, normalMap, ormTexture, roughnessMap, roughness, metalness, repeatMeters, tint, normalStrength } = definition

    if (this.disposed === false) {
      if (cached !== undefined) {
        return cached
      }
      const loadTexture = (path: string, color = false) => {
        const key = `${path}:${color}:${repeatMeters}`
        const cachedTexture = this.surfaceTextures.get(key)

        if (cachedTexture !== undefined) {
          return cachedTexture
        }
        const url = new URL(path, new URL(import.meta.env.BASE_URL, document.baseURI)).href
        const texture = path.endsWith('.ktx2') ? new CompressedTexture([], 1, 1) : new Texture()
        const pending = (path.endsWith('.ktx2') ? this.ktx2.loadAsync(url) : new TextureLoader().loadAsync(url)).then(loaded => {
          if (this.disposed === false && this.surfaceTextures.get(key) === texture) {
            this.surfaceErrors.delete(path)
            texture.copy(loaded)
            texture.wrapS = RepeatWrapping
            texture.wrapT = RepeatWrapping
            texture.repeat.set(1 / repeatMeters, 1 / repeatMeters)
            // Normal, roughness and ORM channels are numeric data, independent of file metadata.
            texture.colorSpace = color ? SRGBColorSpace : NoColorSpace
            texture.userData.performanceImageOrigin = url
            texture.needsUpdate = true
          }
          loaded.dispose()
        }).catch((cause: unknown) => {
          const message = cause instanceof Error ? cause.message : String(cause)

          if (this.disposed === false && this.surfaceTextures.get(key) === texture) {
            this.surfaceErrors.set(path, message)
            this.surfaceTextureErrors.set(texture, message)
          }
        }).finally(() => this.surfaceLoads.delete(pending))

        this.surfaceTextureLoads.set(texture, pending)
        this.surfaceLoads.add(pending)
        this.surfaceTextures.set(key, texture)
        return texture
      }
      const orm = ormTexture === undefined ? null : loadTexture(ormTexture)
      const material = new MeshStandardMaterial({
        name: materialId, color: tint, map: loadTexture(baseColor, true), normalMap: loadTexture(normalMap),
        normalScale: new Vector2(normalStrength, normalStrength), roughness, metalness,
        aoMap: orm, roughnessMap: roughnessMap === undefined ? orm : loadTexture(roughnessMap), metalnessMap: orm,
      })

      material.userData.surfaceMaterialId = materialId
      this.surfaceMaterials.set(materialId, material)
      return material
    }
    throw new Error('AssetManager disposed')
  }

  acquireSurface(materialId: SurfaceMaterialId) {
    const material = this.getSurfaceMaterial(materialId)
    let active = true
    const release = () => {
      if (active) {
        const owners = (this.surfaceOwners.get(materialId) ?? 1) - 1

        active = false
        if (owners > 0) {
          this.surfaceOwners.set(materialId, owners)
        } else {
          this.surfaceOwners.delete(materialId)
          this.surfaceMaterials.delete(materialId)
          material.dispose()
          for (const [key, texture] of this.surfaceTextures) {
            const used = [...this.surfaceMaterials.values()].some(material => Object.values(material).includes(texture))

            if (used === false) {
              texture.dispose()
              this.surfaceTextures.delete(key)
              this.surfaceTextureLoads.delete(texture)
              this.surfaceTextureErrors.delete(texture)
            }
          }
        }
      }
    }

    this.surfaceOwners.set(materialId, (this.surfaceOwners.get(materialId) ?? 0) + 1)
    return { materialId, material, release }
  }

  async readySurfaces(materialIds: readonly SurfaceMaterialId[]) {
    const textures = new Set<Texture>()

    for (const id of materialIds) {
      const material = this.surfaceMaterials.get(id)

      if (material !== undefined) {
        for (const value of Object.values(material)) {
          if (value instanceof Texture) {
            textures.add(value)
          }
        }
      }
    }
    await Promise.all([...textures].map(texture => this.surfaceTextureLoads.get(texture)))
    for (const texture of textures) {
      const error = this.surfaceTextureErrors.get(texture)

      if (error !== undefined) {
        throw new Error(`Surface texture: ${error}`)
      }
    }
  }

  getDiagnostics() {
    const entries = [...this.entries.values()]
    const { workerConfig, workerPool } = this.ktx2

    return {
      uniqueSurfaceMaterials: this.surfaceMaterials.size,
      surfaceTextureBytes: [...this.surfaceTextures.values()].reduce((sum, texture) => sum + (estimateTextureBytes(texture) ?? 0), 0),
      pendingSurfaceTextures: this.surfaceLoads.size,
      surfaceTextureErrors: Object.fromEntries(this.surfaceErrors),
      loadedUniqueModels: entries.filter(({ state }) => state === 'loaded').length,
      instances: this.instances.size,
      resourceOwners: this.leases.size,
      uniqueManagedResources: this.resourceOwners.size,
      pendingModels: entries.filter(({ state }) => state === 'pending').length,
      supportedCompressedFormats: { ...workerConfig },
      activeWorkers: workerPool.workers.length,
      workerLimit: workerPool.pool,
      fallbackReasons: entries.filter(({ fallbackReason }) => fallbackReason !== null).map(({ assetId, fallbackReason }) => ({ assetId, reason: fallbackReason })),
      models: entries.map(({ assetId, resolvedUrl, owners, state, error }) => ({ assetId, resolvedUrl, owners, state, error })),
    }
  }

  dispose() {
    if (this.disposed === false) {
      const pending = [...[...this.entries.values()].map(({ promise }) => promise), ...this.surfaceLoads]

      this.disposed = true
      for (const lease of this.leases) {
        lease.release()
      }
      for (const material of this.surfaceMaterials.values()) {
        material.dispose()
      }
      for (const texture of this.surfaceTextures.values()) {
        texture.dispose()
      }
      this.surfaceMaterials.clear()
      this.surfaceTextureLoads.clear()
      this.surfaceTextureErrors.clear()
      this.surfaceOwners.clear()
      this.surfaceTextures.clear()
      this.definitions.clear()
      // Keep transcoders alive until in-flight work settles; late results have zero owners.
      this.disposal = Promise.allSettled(pending).then(() => this.ktx2.dispose())
    }
    return this.disposal ?? Promise.resolve()
  }
}
