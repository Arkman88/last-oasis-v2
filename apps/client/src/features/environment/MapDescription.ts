import { type AirlockDefinition, type DoorDefinition, type DoorInstance } from '../doors/doorTypes'
import { type SurfaceMaterialId } from '../surfaces/surfaceMaterials'
import { type MapLight } from '../lighting/MapLight'
import { type RoomConnection } from '../rooms/buildRoomGraph'
import { type InteractionDefinition } from '../interaction/interactionTypes'
import { type MapModel } from './MapModel'

// Content contract: dimensions and positions are in meters, with axis-aligned walls.
export type MapDescription = {
  readonly doorDefinitions?: readonly DoorDefinition[]
  readonly doors?: readonly DoorInstance[]
  readonly airlocks?: readonly AirlockDefinition[]
  readonly mapId?: string
  // When present, connections is the authoritative graph (including an empty graph).
  readonly connections?: readonly RoomConnection[]
  // Extra second-hop rooms; required/visible rooms bypass this budget. Delays use simulation seconds.
  readonly streaming?: { readonly preloadRooms?: number; readonly unloadDelaySeconds?: number; readonly maxConcurrentLoads?: number }
  readonly lights?: readonly MapLight[]
  readonly models?: readonly MapModel[]
  readonly ceilingHeightMeters: number
  readonly wallThicknessMeters: number
  readonly slabThicknessMeters: number
  readonly spawn: { readonly x: number; readonly y: number; readonly z: number; readonly headingRadians?: number }
  readonly rooms: readonly {
    readonly wallMaterialId?: SurfaceMaterialId
    readonly floorMaterialId?: SurfaceMaterialId
    readonly ceilingMaterialId?: SurfaceMaterialId
    readonly heightMeters?: number
    readonly wallThicknessMeters?: number
    readonly id: string
    readonly size: readonly number[]
    readonly position: readonly number[]
    readonly walls: readonly {
      readonly side: string
      readonly openings: readonly { readonly offset: number; readonly width: number; readonly height: number }[]
    }[]
  }[]
  readonly obstacles: readonly {
    readonly interaction?: InteractionDefinition | undefined
    readonly roomId?: string
    readonly rotation?: readonly number[]
    readonly scale?: readonly number[]
    readonly id: string
    readonly size: readonly number[]
    readonly position: readonly number[]
  }[]
}
