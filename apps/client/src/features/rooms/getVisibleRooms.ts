import { type RoomConnection } from './buildRoomGraph'

type Input = { currentRoomId: string; x: number; z: number; connections: readonly RoomConnection[] }
type Sector = { roomId: string; start: number; end: number }

// Angular clipping is deliberately conservative: no camera/frustum dependency and no depth occlusion.
export const getVisibleRooms = ({ currentRoomId, x, z, connections }: Input): Set<string> => {
  const visible = new Set([currentRoomId])
  const sectors = new Map<string, [number, number][]>([[currentRoomId, [[-Math.PI, Math.PI]]]])
  const queue: Sector[] = [{ roomId: currentRoomId, start: -Math.PI, end: Math.PI }]

  for (let index = 0; index < queue.length; index += 1) {
    const sector = queue[index]

    if (sector !== undefined) {
      for (const { fromRoomId, toRoomId, portal: { axis, coordinate, start, end } } of connections) {
        if (fromRoomId === sector.roomId || toRoomId === sector.roomId) {
          const roomId = fromRoomId === sector.roomId ? toRoomId : fromRoomId
          const a = Math.atan2((axis === 'x' ? start : coordinate) - z, (axis === 'x' ? coordinate : start) - x)
          const b = Math.atan2((axis === 'x' ? end : coordinate) - z, (axis === 'x' ? coordinate : end) - x)
          const low = Math.min(a, b)
          const high = Math.max(a, b)
          const intervals = high - low > Math.PI ? [[-Math.PI, low], [high, Math.PI]] : [[low, high]]

          for (const [low = 0, high = 0] of intervals) {
            const clippedStart = Math.max(low, sector.start)
            const clippedEnd = Math.min(high, sector.end)
            const previous = sectors.get(roomId) ?? []
            const covered = previous.some(([start, end]) => start <= clippedStart && end >= clippedEnd)

            if (clippedEnd >= clippedStart && covered === false) {
              previous.push([clippedStart, clippedEnd])
              sectors.set(roomId, previous)
              visible.add(roomId)
              queue.push({ roomId, start: clippedStart, end: clippedEnd })
            }
          }
        }
      }
    }
  }
  return visible
}
