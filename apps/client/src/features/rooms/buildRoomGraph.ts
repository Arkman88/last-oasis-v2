import { type MapDescription } from '../environment/MapDescription'

export type RoomConnection = {
  readonly fromRoomId: string
  readonly toRoomId: string
  readonly portal: { readonly axis: 'x' | 'z'; readonly coordinate: number; readonly start: number; readonly end: number; readonly height: number }
}
type Aperture = { roomId: string; side: string; axis: 'x' | 'z'; coordinate: number; start: number; end: number; height: number; thickness: number }

export const buildRoomGraph = (data: MapDescription): readonly RoomConnection[] => {
  const apertures: Aperture[] = []
  const connections: RoomConnection[] = []
  const opposite: Record<string, string> = { north: 'south', south: 'north', east: 'west', west: 'east' }

  if (data.connections !== undefined) {
    return data.connections
  }
  for (const { id, position, size, walls, heightMeters, wallThicknessMeters } of data.rooms) {
    const [x = 0, z = 0] = position
    const [width = 0, depth = 0] = size
    const height = heightMeters ?? data.ceilingHeightMeters
    const thickness = wallThicknessMeters ?? data.wallThicknessMeters

    for (const side of ['north', 'south', 'west', 'east']) {
      const horizontal = side === 'north' || side === 'south'
      const wall = walls.find(wall => wall.side === side)
      const length = horizontal ? width : depth
      const center = horizontal ? x : z
      const coordinate = horizontal ? z + (side === 'north' ? -depth : depth) / 2 : x + (side === 'west' ? -width : width) / 2
      const openings = wall?.openings ?? [{ offset: 0, width: length, height }]

      for (const { offset, width, height } of openings) {
        apertures.push({ roomId: id, side, axis: horizontal ? 'z' : 'x', coordinate, start: center + offset - width / 2, end: center + offset + width / 2, height, thickness })
      }
    }
  }
  for (const [index, a] of apertures.entries()) {
    for (const b of apertures.slice(index + 1)) {
      const start = Math.max(a.start, b.start)
      const end = Math.min(a.end, b.end)
      const direction = a.side === 'east' || a.side === 'south' ? 1 : -1
      const gap = (b.coordinate - a.coordinate) * direction

      if (a.roomId !== b.roomId && a.axis === b.axis && opposite[a.side] === b.side
        && gap >= -0.001 && gap <= Math.max(a.thickness, b.thickness) * 2 + 0.001 && end > start) {
        connections.push({ fromRoomId: a.roomId, toRoomId: b.roomId, portal: { axis: a.axis, coordinate: (a.coordinate + b.coordinate) / 2, start, end, height: Math.min(a.height, b.height) } })
      }
    }
  }
  return connections
}
