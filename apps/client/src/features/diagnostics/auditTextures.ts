import { CompressedTexture, RGBAFormat, RGBFormat, RGFormat, RedFormat, UnsignedByteType, FloatType, HalfFloatType, Texture } from 'three'

import { estimateTextureBytes } from './estimateTextureBytes'
import { getTextureFormatName } from './getTextureFormatName'
import { getTextureLayout } from './getTextureLayout'

export type TextureUsage = { models: Set<string>; slots: Set<string> }
type Input = { textures: Set<Texture>; usages: Map<Texture, TextureUsage> }
type Group = { count: number; estimatedBytes: number; unknownSizes: number }

export const auditTextures = ({ textures, usages }: Input) => {
  const byResolution = new Map<string, Group>()
  const byPurpose = new Map<string, Group>(['BaseColor', 'Normal', 'ORM', 'Other'].map(purpose => [purpose, { count: 0, estimatedBytes: 0, unknownSizes: 0 }]))
  const byModel = new Map<string, Group>()
  const byGpuFormat = new Map<string, Group>()
  const sources = new Set<Texture['source']>()
  const images = new Set<unknown>()
  const origins = new Map<string, { textures: string[]; images: Set<unknown> }>()
  const uncompressedFormats = new Set<number>([RGBAFormat, RGBFormat, RGFormat, RedFormat])
  const types = new Map<number, string>([[UnsignedByteType, 'UnsignedByte'], [FloatType, 'Float'], [HalfFloatType, 'HalfFloat']])
  const records = []
  let compressedTextures = 0
  let uncompressedTextures = 0
  let estimatedBytes = 0
  let unknownSizes = 0
  const add = (groups: Map<string, Group>, key: string, bytes: number | null) => {
    const group = groups.get(key) ?? { count: 0, estimatedBytes: 0, unknownSizes: 0 }

    group.count += 1
    group.estimatedBytes += bytes ?? 0
    group.unknownSizes += bytes === null ? 1 : 0
    groups.set(key, group)
  }

  for (const texture of textures) {
    const layout = getTextureLayout(texture)
    const formatName = getTextureFormatName(texture.format)
    const gpuCompressed = texture instanceof CompressedTexture && uncompressedFormats.has(texture.format) === false
    const bytes = estimateTextureBytes(texture)
    const usage = usages.get(texture)
    const slots = [...(usage?.slots ?? [])]
    const models = [...(usage?.models ?? ['(scene / unknown model)'])]
    const purpose = slots.includes('map') ? 'BaseColor'
      : slots.includes('normalMap') ? 'Normal'
      : slots.some(slot => slot === 'aoMap' || slot === 'roughnessMap' || slot === 'metalnessMap') ? 'ORM' : 'Other'
    const { source } = texture
    const imageValues: unknown[] = Array.isArray(source.data) ? source.data : [source.data]
    const metadata: unknown = texture.userData.performanceImageOrigin
    const image: unknown = source.data
    const imageUrl = typeof image === 'object' && image !== null && 'src' in image && typeof image.src === 'string' && image.src.startsWith('blob:') === false && image.src.startsWith('data:') === false ? image.src : null
    const origin = typeof metadata === 'string' ? metadata : imageUrl
    const resolution = layout?.resolution ?? 'unknown'

    sources.add(source)
    for (const value of imageValues) {
      if (value !== null && value !== undefined) { images.add(value) }
    }
    if (origin !== null) {
      const group = origins.get(origin) ?? { textures: [], images: new Set<unknown>() }

      group.textures.push(texture.uuid)
      for (const value of imageValues) {
        if (value !== null && value !== undefined) { group.images.add(value) }
      }
      origins.set(origin, group)
    }
    if (gpuCompressed) { compressedTextures += 1 } else { uncompressedTextures += 1 }
    add(byGpuFormat, formatName, bytes)
    estimatedBytes += bytes ?? 0
    unknownSizes += bytes === null ? 1 : 0
    add(byResolution, resolution, bytes)
    add(byPurpose, purpose, bytes)
    for (const model of models) { add(byModel, model, bytes) }
    records.push({ textureId: texture.uuid, name: texture.name, models, purpose, slots, resolution,
      format: { name: formatName, code: texture.format, type: types.get(texture.type) ?? texture.type, internalFormat: texture.internalFormat, colorSpace: texture.colorSpace },
      gpuCompressed, mipmaps: layout?.mipmaps ?? null, estimatedBytes: bytes, imageOrigin: origin })
  }
  return {
    uniqueTextures: textures.size, uniqueTextureSources: sources.size, uniqueImages: images.size,
    compressedTextures, uncompressedTextures,
    byGpuFormat: [...byGpuFormat].map(([format, group]) => ({ format, ...group })),
    estimatedBytes, unknownSizes,
    texturesWithKnownOrigin: records.filter(record => record.imageOrigin !== null).length,
    byResolution: [...byResolution].map(([resolution, group]) => ({ resolution, ...group })).sort((a, b) => b.estimatedBytes - a.estimatedBytes),
    byPurpose: [...byPurpose].map(([purpose, group]) => ({ purpose, ...group })),
    top20Textures: records.sort((a, b) => (b.estimatedBytes ?? -1) - (a.estimatedBytes ?? -1)).slice(0, 20),
    top15Models: [...byModel].map(([model, group]) => ({ model, ...group })).sort((a, b) => b.estimatedBytes - a.estimatedBytes).slice(0, 15),
    repeatedOrigins: [...origins].filter(([, group]) => group.textures.length > 1).map(([origin, group]) => ({ origin, textureIds: group.textures, uniqueImages: group.images.size, possibleRepeatedDecode: group.images.size > 1, classification: group.images.size > 1 ? 'same origin, separate image objects; possible repeated decode/load' : 'same image shared by multiple Texture objects' })),
    notes: 'Estimated bytes per unique Texture, not measured GPU/tab memory. Purpose groups are exclusive: BaseColor > Normal > ORM > Other; slots retain all uses. Per-model totals deduplicate Texture within each model; shared textures may appear in multiple model totals. Image identity and origin matches do not prove duplicate network requests or identical image content. Embedded images are identified within their model URL; no pixel hashing. Unknown sizes are excluded from byte totals.',
  }
}
