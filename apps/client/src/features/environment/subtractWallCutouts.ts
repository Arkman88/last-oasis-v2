import { Box3, Vector3 } from 'three'

type Input = { bounds: Box3; cutouts: readonly Box3[] }
type Slab = readonly [number, number, number, number, number, number]

export const subtractWallCutouts = ({ bounds, cutouts }: Input) => {
  const toleranceMeters = 0.000001
  let pieces = [bounds]

  for (const cutout of cutouts) {
    const next: Box3[] = []

    for (const piece of pieces) {
      const overlap = piece.clone().intersect(cutout)
      const { min, max } = piece
      const [x0, y0, z0] = overlap.min.toArray()
      const [x1, y1, z1] = overlap.max.toArray()
      const slabs: Slab[] = [
        [min.x, min.y, min.z, x0, max.y, max.z],
        [x1, min.y, min.z, max.x, max.y, max.z],
        [x0, min.y, min.z, x1, y0, max.z],
        [x0, y1, min.z, x1, max.y, max.z],
        [x0, y0, min.z, x1, y1, z0],
        [x0, y0, z1, x1, y1, max.z],
      ]

      if (x1 - x0 > toleranceMeters && y1 - y0 > toleranceMeters && z1 - z0 > toleranceMeters) {
        for (const [left, bottom, back, right, top, front] of slabs) {
          if (right - left > toleranceMeters && top - bottom > toleranceMeters && front - back > toleranceMeters) {
            next.push(new Box3(new Vector3(left, bottom, back), new Vector3(right, top, front)))
          }
        }
      } else {
        next.push(piece)
      }
    }
    pieces = next
  }
  return pieces
}
