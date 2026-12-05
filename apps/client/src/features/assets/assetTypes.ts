import { type AnimationClip, type Object3D } from 'three'

export type AssetDefinition = {
  readonly assetId: string
  readonly category: string
  readonly originalUrl: string
  readonly ktx2Url?: string
  readonly displayName?: string
  readonly triangles?: number
  readonly textureCount?: number
  readonly textureResolutions?: readonly (readonly number[])[]
  readonly originalBytes?: number
  readonly ktx2Bytes?: number
  readonly sourceSha256?: string
  readonly ktx2Sha256?: string
  readonly publisherPolicySha256?: string
  readonly previewUrl?: string
}

export type AssetInstance = { object: Object3D; animations: readonly AnimationClip[] }
// A lease owns its pending request as well as its eventual instance.
export type AssetLease = { ready: Promise<AssetInstance>; release: () => void }
