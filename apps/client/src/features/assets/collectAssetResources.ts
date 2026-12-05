import { BufferGeometry, Material, Mesh, Skeleton, SkinnedMesh, Texture, type Object3D } from 'three'

export type AssetResource = BufferGeometry | Material | Texture | Skeleton

export const collectAssetResources = (roots: readonly Object3D[]) => {
  const resources = new Set<AssetResource>()
  const images = new Set<ImageBitmap>()
  const collectTexture = (value: unknown) => {
    if (value instanceof Texture) {
      const { source: { data } } = value
      const values: unknown[] = Array.isArray(data) ? data : [data]

      resources.add(value)
      for (const image of values) {
        if (typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap) {
          images.add(image)
        }
      }
    } else if (Array.isArray(value)) {
      for (const item of value) {
        collectTexture(item)
      }
    }
  }

  for (const root of roots) {
    root.traverse(object => {
      if (object instanceof Mesh) {
        resources.add(object.geometry)
        for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
          resources.add(material)
          for (const value of Object.values(material)) {
            collectTexture(value)
          }
        }
      }
      if (object instanceof SkinnedMesh) {
        resources.add(object.skeleton)
      }
    })
  }
  return { resources, images }
}
