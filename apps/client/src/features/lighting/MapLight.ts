// Position/distance in meters; Euler XYZ rotation and spot half-angle in radians.
// Local -Y is the fixture's emission direction. Runtime switches never mutate this data.
type LightPlacement = {
  readonly roomId?: string
  readonly id: string
  readonly position: readonly number[]
  readonly rotation: readonly number[]
  readonly color: string
  readonly intensity: number
  readonly distance: number
  readonly enabled: boolean
  readonly castShadow: boolean
}

export type MapLight = LightPlacement & (
  | { readonly type: 'point' }
  | { readonly type: 'spot'; readonly angle: number; readonly penumbra: number }
)
