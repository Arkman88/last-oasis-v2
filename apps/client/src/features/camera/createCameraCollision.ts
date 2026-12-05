import { Vector3, type Box3 } from 'three'

import config from './thirdPersonConfig.json'

// Sweep a camera sphere against the same solid bounds used by player movement.
export const createCameraCollision = (colliders: Box3[]) => {
  const direction = new Vector3()
  const sample = new Vector3()
  const closest = new Vector3()
  const radius = config.collisionRadiusMeters + config.collisionSkinMeters
  const distance = (origin: Vector3, end: Vector3) => {
    const length = direction.subVectors(end, origin).length()
    let travel = 0

    direction.normalize()
    for (let iteration = 0; iteration < config.collisionIterations; iteration += 1) {
      let clearance = length - travel

      sample.copy(origin).addScaledVector(direction, travel)
      for (const bounds of colliders) {
        bounds.clampPoint(sample, closest)
        clearance = Math.min(clearance, closest.distanceTo(sample) - radius)
      }
      if (clearance > config.collisionToleranceMeters) {
        travel += clearance
      } else {
        return travel
      }
    }
    return travel
  }

  return { distance }
}
