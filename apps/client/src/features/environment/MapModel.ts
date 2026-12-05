import { type ItemPlacement } from '../items/itemTypes'
import { type InteractionDefinition } from '../interaction/interactionTypes'

export type MapModel = {
  readonly item?: ItemPlacement | undefined
  readonly interaction?: InteractionDefinition | undefined
  readonly roomId?: string
  readonly id: string
  readonly assetId: string
  readonly position: readonly number[]
  // XYZ Euler rotation in radians; collider is an optional local-space box.
  readonly rotation: readonly number[]
  readonly scale: readonly number[]
  readonly collider?: {
    readonly center: readonly number[]
    readonly size: readonly number[]
  }
}
