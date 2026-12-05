import { type Box3, type Vector3 } from 'three'

type Input = { bounds: Box3; axis: Vector3 }

export const getBoxAxisRadius = ({ bounds: { min, max }, axis }: Input) => {
  let radiusSquared = 0

  for (const x of [min.x, max.x]) {
    for (const y of [min.y, max.y]) {
      for (const z of [min.z, max.z]) {
        const projection = x * axis.x + y * axis.y + z * axis.z

        radiusSquared = Math.max(radiusSquared, x * x + y * y + z * z - projection * projection)
      }
    }
  }
  return Math.sqrt(radiusSquared)
}
