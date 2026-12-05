import { Ray, Vector3, type Box3 } from 'three'

import config from '../inventory/inventoryConfig.json'

type Input = { position: Vector3; forward: Vector3; colliders: readonly Box3[] }

export const getItemDropPosition = ({ position, forward, colliders }: Input): readonly number[] | undefined => {
  const origin = position.clone().add(new Vector3(0, 0.15, 0))
  const direction = forward.clone().setY(0).normalize()
  const ray = new Ray(origin, direction)
  const hit = new Vector3()
  let distance = config.dropDistanceMeters

  for (const bounds of colliders) {
    if (bounds.containsPoint(origin)) {
      distance = 0
    } else if (ray.intersectBox(bounds, hit) !== null) {
      distance = Math.min(distance, Math.max(0, origin.distanceTo(hit) - 0.2))
    }
  }
  if (distance >= 0.2) {
    return [position.x + direction.x * distance, position.y, position.z + direction.z * distance]
  }
  return undefined
}
