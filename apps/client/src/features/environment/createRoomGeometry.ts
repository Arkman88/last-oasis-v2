import { Box3, Group, Mesh, Vector3, type BoxGeometry, type MeshStandardMaterial } from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { type FrameStutterDiagnostics } from '../diagnostics/FrameStutterDiagnostics'
import { applyWorldSurfaceUvs } from '../surfaces/applyWorldSurfaceUvs'
import { type MapDescription } from './MapDescription'
import { getDoorWallCutouts } from './getDoorWallCutouts'
import { subtractWallCutouts } from './subtractWallCutouts'

type Block = { x: number; y: number; z: number; width: number; height: number; depth: number }
type Input = {
  timeline: FrameStutterDiagnostics
  mapId: string | undefined
  room: MapDescription['rooms'][number]
  defaults: Pick<MapDescription, 'ceilingHeightMeters' | 'wallThicknessMeters' | 'slabThicknessMeters' | 'doors' | 'doorDefinitions'>
  geometry: BoxGeometry
  materials: readonly MeshStandardMaterial[]
}

export const createRoomGeometry = ({ room, defaults, geometry, materials, timeline, mapId }: Input) => {
  const geometryStarted = performance.now()
  const root = new Group()
  const colliders: Box3[] = []
  const ceilings: Mesh[] = []
  const walls: Mesh[] = []
  const batches: Block[][] = [[], [], []]
  const meshes: Mesh[] = []
  const surfaceMeshes = new Map<number, Mesh>()
  const cutouts = getDoorWallCutouts({ roomId: room.id, ...defaults })
  const setMaterials = (materials: readonly MeshStandardMaterial[]) => {
    for (const [index, mesh] of surfaceMeshes) {
      const material = materials[index]

      if (material !== undefined) {
        mesh.material = material
      }
    }
  }
  const addBox = (batch: number, x: number, y: number, z: number, width: number, height: number, depth: number) => {
    if (width > 0 && height > 0 && depth > 0) {
      const colliderStarted = performance.now()

      const bounds = new Box3(
        new Vector3(x - width / 2, y - height / 2, z - depth / 2),
        new Vector3(x + width / 2, y + height / 2, z + depth / 2),
      )
      const pieces = batch === 0 ? subtractWallCutouts({ bounds, cutouts }) : [bounds]

      for (const piece of pieces) {
        const { min, max } = piece

        batches[batch]?.push({ x: (min.x + max.x) / 2, y: (min.y + max.y) / 2, z: (min.z + max.z) / 2,
          width: max.x - min.x, height: max.y - min.y, depth: max.z - min.z })
        colliders.push(piece)
      }
      timeline.recordMeasure('collider-create', colliderStarted, { mapId, roomId: room.id })
    }
  }
  const dispose = () => {
    root.removeFromParent()
    for (const mesh of meshes) {
      mesh.geometry.dispose()
    }
    root.clear()
    surfaceMeshes.clear()
  }

  {
    const { size, position, walls, id } = room
    const ceilingHeightMeters = room.heightMeters ?? defaults.ceilingHeightMeters
    const wallThicknessMeters = room.wallThicknessMeters ?? defaults.wallThicknessMeters
    const { slabThicknessMeters } = defaults
    const [width = 0, depth = 0] = size
    const [x = 0, z = 0] = position

    root.name = id
    root.userData.instanceId = id

    addBox(1, x, -slabThicknessMeters / 2, z, width + wallThicknessMeters * 2, slabThicknessMeters, depth + wallThicknessMeters * 2)
    addBox(2, x, ceilingHeightMeters + slabThicknessMeters / 2, z, width + wallThicknessMeters * 2, slabThicknessMeters, depth + wallThicknessMeters * 2)
    for (const { side, openings } of walls) {
      const horizontal = side === 'north' || side === 'south'
      const length = horizontal ? width : depth
      const wallX = horizontal ? x : x + (side === 'west' ? -1 : 1) * (width + wallThicknessMeters) / 2
      const wallZ = horizontal ? z + (side === 'north' ? -1 : 1) * (depth + wallThicknessMeters) / 2 : z
      const addWall = (start: number, end: number, bottom: number, top: number) => {
        const center = (start + end) / 2

        addBox(0, wallX + (horizontal ? center : 0), (bottom + top) / 2, wallZ + (horizontal ? 0 : center),
          horizontal ? end - start : wallThicknessMeters, top - bottom, horizontal ? wallThicknessMeters : end - start)
      }
      let cursor = -length / 2 - wallThicknessMeters

      for (const { offset, width, height } of openings) {
        const start = offset - width / 2
        const end = offset + width / 2

        addWall(cursor, start, 0, ceilingHeightMeters)
        addWall(start, end, height, ceilingHeightMeters)
        cursor = end
      }
      addWall(cursor, length / 2 + wallThicknessMeters, 0, ceilingHeightMeters)
    }
  }
  for (const [index, blocks] of batches.entries()) {
    const material = materials[index]

    if (blocks.length > 0 && material !== undefined) {
      const parts = blocks.map(({ x, y, z, width, height, depth }) => {
        const part = geometry.clone()

        part.scale(width, height, depth)
        part.translate(x, y, z)
        applyWorldSurfaceUvs(part)
        return part
      })
      const merged = mergeGeometries(parts)
      const mesh = new Mesh(merged, material)

      for (const part of parts) {
        part.dispose()
      }
      mesh.castShadow = true
      mesh.receiveShadow = true
      merged.computeBoundingSphere()
      meshes.push(mesh)
      surfaceMeshes.set(index, mesh)
      root.add(mesh)
      if (index === 0) {
        walls.push(mesh)
      }
      if (index === 2) {
        ceilings.push(mesh)
      }
    }
  }
  timeline.recordMeasure('room-geometry', geometryStarted, { mapId, roomId: room.id })
  return { root, colliders, ceilings, walls, setMaterials, dispose }
}
