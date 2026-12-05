import { type Box3 } from 'three'

import config from './playerConfig.json'
import { type PlayerEntity } from './PlayerEntity'

export class PlayerCollider {
  constructor(private readonly obstacles: Box3[]) {}

  move(entity: PlayerEntity, dx: number, dz: number) {
    const { radiusMeters, heightMeters } = config
    const { position } = entity

    for (const axis of ['x', 'z'] as const) {
      const candidate = position[axis] + (axis === 'x' ? dx : dz)
      const x = axis === 'x' ? candidate : position.x
      const z = axis === 'z' ? candidate : position.z
      const blocked = this.obstacles.some(({ min, max }) => {
        const closestX = Math.max(min.x, Math.min(max.x, x))
        const closestZ = Math.max(min.z, Math.min(max.z, z))

        return max.y > position.y + 0.001 && min.y < position.y + heightMeters
          && (x - closestX) ** 2 + (z - closestZ) ** 2 < radiusMeters ** 2
      })

      if (blocked === false) {
        position[axis] = candidate
      }
    }
    position.y = 0
  }
}
