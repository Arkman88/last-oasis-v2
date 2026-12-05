import { type BufferGeometry } from 'three'

// Planar coordinates in meters, anchored to world origin across doorway blocks.
export const applyWorldSurfaceUvs = (geometry: BufferGeometry) => {
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  const uv = geometry.getAttribute('uv')

  for (let index = 0; index < position.count; index += 1) {
    const x = position.getX(index)
    const y = position.getY(index)
    const z = position.getZ(index)
    const nx = normal.getX(index)
    const ny = normal.getY(index)
    const nz = normal.getZ(index)

    if (Math.abs(ny) > 0.5) {
      uv.setXY(index, x, -z * ny)
    } else if (Math.abs(nx) > 0.5) {
      uv.setXY(index, -z * nx, y)
    } else {
      uv.setXY(index, x * nz, y)
    }
  }
  uv.needsUpdate = true
}
