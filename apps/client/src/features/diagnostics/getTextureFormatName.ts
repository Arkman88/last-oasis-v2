import { RGBAFormat, RGBFormat, RGFormat, RedFormat, RGB_S3TC_DXT1_Format, RGBA_S3TC_DXT1_Format, RGBA_S3TC_DXT3_Format, RGBA_S3TC_DXT5_Format, RGB_ETC1_Format, RGB_ETC2_Format, RGBA_ETC2_EAC_Format, RGBA_ASTC_4x4_Format, RGBA_BPTC_Format, RGB_PVRTC_4BPPV1_Format, RGBA_PVRTC_4BPPV1_Format, RGB_PVRTC_2BPPV1_Format, RGBA_PVRTC_2BPPV1_Format } from 'three'

const formats = new Map<number, string>([
  [RGBAFormat, 'RGBA'], [RGBFormat, 'RGB'], [RGFormat, 'RG'], [RedFormat, 'Red'],
  [RGB_S3TC_DXT1_Format, 'BC1 RGB'], [RGBA_S3TC_DXT1_Format, 'BC1 RGBA'],
  [RGBA_S3TC_DXT3_Format, 'BC2'], [RGBA_S3TC_DXT5_Format, 'BC3'],
  [RGB_ETC1_Format, 'ETC1'], [RGB_ETC2_Format, 'ETC2 RGB'], [RGBA_ETC2_EAC_Format, 'ETC2 RGBA'],
  [RGBA_ASTC_4x4_Format, 'ASTC 4×4'], [RGBA_BPTC_Format, 'BC7'],
  [RGB_PVRTC_4BPPV1_Format, 'PVRTC RGB 4bpp'], [RGBA_PVRTC_4BPPV1_Format, 'PVRTC RGBA 4bpp'],
  [RGB_PVRTC_2BPPV1_Format, 'PVRTC RGB 2bpp'], [RGBA_PVRTC_2BPPV1_Format, 'PVRTC RGBA 2bpp'],
])

export const getTextureFormatName = (format: number): string => formats.get(format) ?? `Format ${format}`
