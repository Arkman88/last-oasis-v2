import { TextureUtils, type Texture } from 'three'

import { getTextureLayout } from './getTextureLayout'

export const estimateTextureBytes = (texture: Texture): number | null => {
  const layout = getTextureLayout(texture)
  let bytes = 0

  try {
    if (layout !== null) {
      // Explicit mip arrays already include level zero. Never add the image
      // separately or apply an additional 4/3 mip-chain multiplier.
      for (const { width, height, depth } of layout.levels) {
        bytes += TextureUtils.getByteLength(width, height, texture.format, texture.type) * depth
      }
      return Number.isFinite(bytes) ? bytes : null
    }
  } catch {
    return null
  }
  return null
}
