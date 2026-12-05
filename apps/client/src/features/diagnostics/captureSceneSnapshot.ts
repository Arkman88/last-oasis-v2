import { BufferGeometry, Light, Material, Mesh, Texture, type Scene } from 'three'

import { auditTextures, type TextureUsage } from './auditTextures'

export const captureSceneSnapshot = (scene: Scene) => {
  const geometries = new Set<BufferGeometry>()
  const materials = new Set<Material>()
  const textures = new Set<Texture>()
  const buffers = new Set<object>()
  const materialModels = new Map<Material, Set<string>>()
  const usages = new Map<Texture, TextureUsage>()
  let objects = 0
  let meshes = 0
  let lights = 0
  let shadowLights = 0
  let shadowMaps = 0
  let textureAudit: ReturnType<typeof auditTextures>
  let geometryBytes = 0
  const collectTexture = (value: unknown, slot: string, models: Set<string>) => {
    if (value instanceof Texture) {
      const usage = usages.get(value) ?? { models: new Set<string>(), slots: new Set<string>() }

      textures.add(value)
      usage.slots.add(slot)
      for (const model of models) { usage.models.add(model) }
      usages.set(value, usage)
    } else if (Array.isArray(value)) {
      for (const item of value) { collectTexture(item, slot, models) }
    }
  }

  scene.traverse(object => {
    objects += 1
    if (object instanceof Mesh) { meshes += 1 }
    if ('geometry' in object && object.geometry instanceof BufferGeometry) { geometries.add(object.geometry) }
    if ('material' in object) {
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        if (material instanceof Material) {
          const models = materialModels.get(material) ?? new Set<string>()
          let owner = object.parent
          let model: unknown = object.userData.performanceModelUrl

          while (owner !== null && typeof model !== 'string') {
            model = owner.userData.performanceModelUrl
            owner = owner.parent
          }
          materials.add(material)
          models.add(typeof model === 'string' ? model : '(scene / unknown model)')
          materialModels.set(material, models)
        }
      }
    }
    if (object instanceof Light) {
      lights += 1
      if (object.castShadow) { shadowLights += 1 }
      if ('shadow' in object && typeof object.shadow === 'object' && object.shadow !== null && 'map' in object.shadow && object.shadow.map !== null) { shadowMaps += 1 }
    }
  })
  for (const material of materials) {
    const models = materialModels.get(material) ?? new Set(['(scene / unknown model)'])

    for (const [slot, value] of Object.entries(material)) { collectTexture(value, slot, models) }
    if ('uniforms' in material && typeof material.uniforms === 'object' && material.uniforms !== null) {
      for (const uniform of Object.values(material.uniforms)) {
        if (typeof uniform === 'object' && uniform !== null && 'value' in uniform) { collectTexture(uniform.value, 'uniform', models) }
      }
    }
  }
  collectTexture(scene.background, 'background', new Set(['(scene background)']))
  collectTexture(scene.environment, 'environment', new Set(['(scene environment)']))
  for (const geometry of geometries) {
    const attributes = [...Object.values(geometry.attributes), ...Object.values(geometry.morphAttributes).flat(), ...(geometry.index === null ? [] : [geometry.index])]

    for (const attribute of attributes) {
      if (attribute !== undefined) {
        const { array } = 'data' in attribute ? attribute.data : attribute

        if (buffers.has(array) === false) {
          buffers.add(array)
          geometryBytes += array.byteLength
        }
      }
    }
  }
  textureAudit = auditTextures({ textures, usages })
  return {
    capturedAt: new Date().toISOString(), objects, meshes, uniqueGeometries: geometries.size,
    uniqueMaterials: materials.size, uniqueTextures: textures.size, lights, shadowLights, shadowMaps,
    textureAudit,
    estimatedMemory: {
      textureBytes: textureAudit.estimatedBytes, unknownTextureSizes: textureAudit.unknownSizes, geometryBufferBytes: geometryBytes,
      scope: 'Scene resources, including hidden objects. Texture format/type and mip levels; unique attribute arrays. Excludes render targets, driver overhead, decoded images and collision data. Not actual GPU or tab memory.',
    },
  }
}
