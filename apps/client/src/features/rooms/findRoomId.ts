import { type MapDescription } from '../environment/MapDescription'

type Input = { rooms: MapDescription['rooms']; x: number; y: number; z: number; ceilingHeightMeters: number; margin?: number }

export const findRoomId = ({ rooms, x, y, z, ceilingHeightMeters, margin = 0 }: Input): string | undefined => rooms.find(({ position, size, heightMeters }) => {
  const [cx = 0, cz = 0] = position
  const [width = 0, depth = 0] = size

  return Math.abs(x - cx) <= width / 2 + margin && Math.abs(z - cz) <= depth / 2 + margin
    && y >= 0 && y <= (heightMeters ?? ceilingHeightMeters)
})?.id
