import { type MapDescription } from '../environment/MapDescription'
import { findRoomId } from './findRoomId'

type Input = { data: MapDescription; entity: { readonly roomId?: string; readonly position: readonly number[] } }

// Explicit ownership supports objects spanning bounds; unowned exterior objects remain map-wide.
export const getEntityRoomId = ({ data, entity: { roomId, position } }: Input) => {
  const [x = 0, y = 0, z = 0] = position

  return roomId ?? findRoomId({ rooms: data.rooms, x, y, z, ceilingHeightMeters: data.ceilingHeightMeters, margin: data.wallThicknessMeters })
}
