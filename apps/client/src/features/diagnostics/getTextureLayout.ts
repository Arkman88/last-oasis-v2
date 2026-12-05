import { Data3DTexture, CubeTexture, CompressedTexture, Texture } from 'three'

type Dimensions = { width: number; height: number; depth: number }
export type TextureLayout = { resolution: string; levels: Dimensions[]; mipmaps: { mode: string; levelsPerFace: number[] } }

export const getTextureLayout = (texture: Texture): TextureLayout | null => {
  const images: unknown[] = Array.isArray(texture.image) ? texture.image : [texture.image]
  const levels: Dimensions[] = []
  const levelsPerFace: number[] = []
  const resolutions: string[] = []
  const explicit = texture.mipmaps.length > 0
  const mode = explicit ? 'explicit (includes base level)' : texture.generateMipmaps ? 'generated (base + chain)' : 'base only'
  let valid = true

  for (const face of images) {
    const image: unknown = face instanceof Texture ? face.image : face
    const cubeMipmaps = texture instanceof CubeTexture && explicit

    // Cube/volume explicit layouts require distinct upload rules. Report unknown
    // instead of inventing sizes; the current GLB textures use the 2D path.
    if (cubeMipmaps || (texture instanceof Data3DTexture && explicit)) {
      valid = false
    } else {
      const mipmaps: unknown[] = explicit ? texture.mipmaps
        : texture instanceof CompressedTexture && typeof image === 'object' && image !== null && 'mipmaps' in image && Array.isArray(image.mipmaps) ? image.mipmaps : []
      const base: unknown = mipmaps.length > 0 ? mipmaps[0] : image

      if (typeof base === 'object' && base !== null && 'width' in base && 'height' in base && typeof base.width === 'number' && typeof base.height === 'number' && base.width > 0 && base.height > 0) {
        const { width, height } = base
        const depth = 'depth' in base && typeof base.depth === 'number' ? base.depth : 1
        const levelCount = mipmaps.length > 0 ? mipmaps.length
          : texture.generateMipmaps ? Math.floor(Math.log2(Math.max(width, height, texture instanceof Data3DTexture ? depth : 1))) + 1 : 1

        resolutions.push(`${width}×${height}${depth > 1 ? `×${depth}` : ''}`)
        levelsPerFace.push(levelCount)
        for (let level = 0; level < levelCount; level += 1) {
          const mip: unknown = mipmaps[level]

          if (mipmaps.length > 0) {
            if (typeof mip === 'object' && mip !== null && 'width' in mip && 'height' in mip && typeof mip.width === 'number' && typeof mip.height === 'number' && mip.width > 0 && mip.height > 0) {
              levels.push({ width: mip.width, height: mip.height, depth })
            } else {
              valid = false
            }
          } else {
            levels.push({ width: Math.max(1, Math.floor(width / 2 ** level)), height: Math.max(1, Math.floor(height / 2 ** level)), depth: texture instanceof Data3DTexture ? Math.max(1, Math.floor(depth / 2 ** level)) : depth })
          }
        }
      } else {
        valid = false
      }
    }
  }
  return valid && levels.length > 0 ? { resolution: resolutions.join(' / '), levels, mipmaps: { mode, levelsPerFace } } : null
}
