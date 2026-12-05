import { type MapDescription } from '../environment/MapDescription'

type Input = { rooms: MapDescription['rooms']; spawn: MapDescription['spawn'] }

export const getMapWarnings = ({ rooms, spawn }: Input): string[] => {
  const warnings: string[] = []
  const spawnInside = rooms.some(({ position, size }) => Math.abs(spawn.x - (position[0] ?? 0)) < (size[0] ?? 0) / 2 && Math.abs(spawn.z - (position[1] ?? 0)) < (size[1] ?? 0) / 2)

  if (spawnInside === false) {
    warnings.push('Spawn вне помещений.')
  }
  for (const [index, room] of rooms.entries()) {
    for (const other of rooms.slice(index + 1)) {
      const overlapX = ((room.size[0] ?? 0) + (other.size[0] ?? 0)) / 2 - Math.abs((room.position[0] ?? 0) - (other.position[0] ?? 0))
      const overlapZ = ((room.size[1] ?? 0) + (other.size[1] ?? 0)) / 2 - Math.abs((room.position[1] ?? 0) - (other.position[1] ?? 0))

      if (overlapX > 0 && overlapZ > 0) {
        warnings.push(`Пересечение: ${room.id} / ${other.id}.`)
      }
    }
    for (const { side, openings } of room.walls) {
      for (const { offset, width, height } of openings) {
        const horizontal = side === 'north' || side === 'south'
        const direction = side === 'north' || side === 'west' ? -1 : 1
        const x = (room.position[0] ?? 0) + (horizontal ? offset : direction * ((room.size[0] ?? 0) / 2 + 0.5))
        const z = (room.position[1] ?? 0) + (horizontal ? direction * ((room.size[1] ?? 0) / 2 + 0.5) : offset)
        const opposite = { north: 'south', south: 'north', west: 'east', east: 'west' }[side]
        const neighbor = rooms.some(other => {
          const inside = other.id !== room.id && Math.abs(x - (other.position[0] ?? 0)) < (other.size[0] ?? 0) / 2 && Math.abs(z - (other.position[1] ?? 0)) < (other.size[1] ?? 0) / 2
          const facingWall = other.walls.find(({ side }) => side === opposite)
          const center = horizontal ? x : z
          const otherCenter = other.position[horizontal ? 0 : 1] ?? 0
          const matchingOpening = facingWall === undefined || facingWall.openings.some(opening => {
            const left = Math.max(center - width / 2, otherCenter + opening.offset - opening.width / 2)
            const right = Math.min(center + width / 2, otherCenter + opening.offset + opening.width / 2)

            return right - left >= 0.9 && opening.height >= 1.9
          })

          return inside && matchingOpening
        })

        if (neighbor === false || width < 0.9 || height < 1.9) {
          warnings.push(`${room.id}, ${side}: возможно непроходимое соединение (узкий/низкий проём, нет соседа или встречного проёма).`)
        }
      }
    }
  }
  return warnings
}
