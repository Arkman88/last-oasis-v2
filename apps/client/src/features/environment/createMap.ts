import { Box3, BoxGeometry, Group, Mesh, MeshStandardMaterial, Vector3, type Object3D } from 'three'

import { type RoomConnection } from '../rooms/buildRoomGraph'
import { createLighting } from '../lighting/createLighting'
import { type FrameStutterDiagnostics } from '../diagnostics/FrameStutterDiagnostics'
import { getEntityRoomId } from '../rooms/getEntityRoomId'
import { type AssetManager } from '../assets/AssetManager'
import { createMapModels } from './createMapModels'
import { createRoomGeometry } from './createRoomGeometry'
import { DEFAULT_SURFACE_MATERIALS } from '../surfaces/surfaceMaterials'
import { InteractionRegistry } from '../interaction/InteractionRegistry'
import { createPickupInteraction } from '../items/createPickupInteraction'
import { type ItemPlacement } from '../items/itemTypes'
import { createInteractionObject } from '../interaction/createInteractionObject'
import { type InteractionDefinition } from '../interaction/interactionTypes'
import { WorldState } from '../rooms/WorldState'
import { type MapDescription } from './MapDescription'

type Input = { timeline: FrameStutterDiagnostics; assets: AssetManager; onError: (message: string) => void; onItemsChanged: () => void }
type RoomRuntime = { signature: string; geometry: ReturnType<typeof createRoomGeometry>; surfaces: ReturnType<AssetManager['acquireSurface']>[] }

export const createMap = (initialData: MapDescription, { assets, onError, timeline, onItemsChanged }: Input) => {
  const root = new Group()
  const colliders: Box3[] = []
  const geometry = new BoxGeometry(1, 1, 1)
  const objects = new Map<string, Object3D>()
  const rooms = new Map<string, RoomRuntime>()
  const ceilings: ReturnType<typeof createRoomGeometry>['ceilings'] = []
  const walls: ReturnType<typeof createRoomGeometry>['walls'] = []
  const obstaclePlacements: Group[] = []
  const obstacleColliders: Box3[] = []
  const spawn = { ...initialData.spawn }
  const obstacleMaterial = new MeshStandardMaterial({ color: 0xb27c46, roughness: 1 })
  const worldState = new WorldState()
  const lighting = createLighting(worldState, timeline)
  const interactions = new InteractionRegistry()
  const interactionBindings = new Map<Object3D, string>()
  const obstacleUnregister: (() => void)[] = []
  const registerInteraction = (instanceId: string, definition: InteractionDefinition | undefined, object: Object3D, item?: ItemPlacement) => {
    const interaction = item !== undefined
      ? createPickupInteraction({ instanceId, item, worldState, onItemsChanged })
      : definition === undefined ? undefined : createInteractionObject({ instanceId, definition, worldState })

    if (interaction !== undefined) {
      const unregister = interactions.register(interaction)

      interactionBindings.set(object, instanceId)
      return () => {
        interactionBindings.delete(object)
        unregister()
      }
    }
    return () => undefined
  }
  let obstacleSignature = ''
  let dataWallThickness = initialData.wallThicknessMeters
  const modelEntries = new Map<string, { signature: string; root: Group; colliders: Box3[]; objects: Map<string, Object3D>; instances: ReturnType<typeof createMapModels> }>()
  const dispose = () => {
    lighting.dispose()
    interactions.clear()
    interactionBindings.clear()
    obstacleUnregister.length = 0
    for (const { instances } of modelEntries.values()) {
      instances.dispose()
    }
    modelEntries.clear()
    for (const { geometry, surfaces } of rooms.values()) {
      geometry.dispose()
      for (const surface of surfaces) {
        surface.release()
      }
    }
    rooms.clear()
    geometry.dispose()
    obstacleMaterial.dispose()
    objects.clear()
    root.clear()
  }
  const update = (data: MapDescription) => {
    const roomIds = new Set(data.rooms.map(({ id }) => id))
    const nextObstacleSignature = JSON.stringify(data.obstacles)
    const modelIds = new Set(data.models?.map(({ id }) => id))
    let colliderListStarted = 0

    dataWallThickness = Math.max(data.wallThicknessMeters, ...data.rooms.map(({ wallThicknessMeters }) => wallThicknessMeters ?? data.wallThicknessMeters))
    Object.assign(spawn, data.spawn)
    for (const [id, runtime] of rooms) {
      if (roomIds.has(id) === false) {
        runtime.geometry.dispose()
        for (const surface of runtime.surfaces) {
          surface.release()
        }
        rooms.delete(id)
        objects.delete(id)
      }
    }
    for (const room of data.rooms) {
      const { wallMaterialId, floorMaterialId, ceilingMaterialId } = room
      const signature = JSON.stringify([room, data.ceilingHeightMeters, data.wallThicknessMeters, data.slabThicknessMeters,
        data.doors?.filter(({ connection: { fromRoomId, toRoomId } }) => fromRoomId === room.id || toRoomId === room.id), data.doorDefinitions])
      const previous = rooms.get(room.id)

      if (previous?.signature !== signature) {
        const surfaces = [
          assets.acquireSurface(wallMaterialId ?? DEFAULT_SURFACE_MATERIALS.wallMaterialId),
          assets.acquireSurface(floorMaterialId ?? DEFAULT_SURFACE_MATERIALS.floorMaterialId),
          assets.acquireSurface(ceilingMaterialId ?? DEFAULT_SURFACE_MATERIALS.ceilingMaterialId),
        ]
        const next = createRoomGeometry({ room, defaults: data, geometry, timeline, mapId: data.mapId, materials: surfaces.map(({ material }) => material) })

        previous?.geometry.dispose()
        for (const surface of previous?.surfaces ?? []) {
          surface.release()
        }
        rooms.set(room.id, { signature, geometry: next, surfaces })
        objects.set(room.id, next.root)
        root.add(next.root)
      }
    }
    if (nextObstacleSignature !== obstacleSignature) {
      for (const unregister of obstacleUnregister) {
        unregister()
      }
      obstacleUnregister.length = 0
      for (const placement of obstaclePlacements) {
        objects.delete(placement.name)
        placement.removeFromParent()
      }
      obstaclePlacements.length = 0
      obstacleColliders.length = 0
      for (const { id, size, position, interaction, rotation = [0, 0, 0], scale = [1, 1, 1] } of data.obstacles) {
        const [width = 0, height = 0, depth = 0] = size
        const [x = 0, y = 0, z = 0] = position
        const [rx = 0, ry = 0, rz = 0] = rotation
        const [sx = 1, sy = 1, sz = 1] = scale
        const placement = new Group()
        const mesh = new Mesh(geometry, obstacleMaterial)
        const colliderStarted = performance.now()
        const bounds = new Box3().setFromCenterAndSize(new Vector3(), new Vector3(width, height, depth))

        mesh.castShadow = true
        mesh.receiveShadow = true
        placement.name = id
        placement.userData.instanceId = id
        placement.position.set(x, y, z)
        placement.rotation.set(rx, ry, rz)
        placement.scale.set(sx, sy, sz)
        placement.updateMatrix()
        mesh.scale.set(width, height, depth)
        placement.add(mesh)
        bounds.applyMatrix4(placement.matrix)
        obstacleColliders.push(bounds)
        timeline.recordMeasure('collider-create', colliderStarted, { mapId: data.mapId, entityId: id, roomId: getEntityRoomId({ data, entity: { position } }) })
        obstaclePlacements.push(placement)
        objects.set(id, placement)
        root.add(placement)
        obstacleUnregister.push(registerInteraction(id, interaction, placement))
      }
      obstacleSignature = nextObstacleSignature
    }
    for (const [id, entry] of modelEntries) {
      if (modelIds.has(id) === false) {
        entry.instances.dispose()
        entry.root.removeFromParent()
        modelEntries.delete(id)
      }
    }
    for (const model of data.models ?? []) {
      const signature = JSON.stringify(model)
      const previous = modelEntries.get(model.id)

      if (previous?.signature !== signature) {
        const nextRoot = new Group()
        const nextColliders: Box3[] = []
        const nextObjects = new Map<string, Object3D>()
        const instances = createMapModels({ registerInteraction, models: [model], assets, timeline, mapId: data.mapId, roomId: getEntityRoomId({ data, entity: model }), root: nextRoot, colliders: nextColliders, onError, objects: nextObjects })

        previous?.instances.dispose()
        previous?.root.removeFromParent()
        modelEntries.set(model.id, { signature, root: nextRoot, colliders: nextColliders, objects: nextObjects, instances })
        root.add(nextRoot)
      }
    }
    lighting.update(data.lights ?? [])
    objects.clear()
    for (const [id, { placement }] of lighting.entries) {
      objects.set(id, placement)
    }
    for (const [id, { geometry }] of rooms) {
      objects.set(id, geometry.root)
    }
    for (const placement of obstaclePlacements) {
      objects.set(placement.name, placement)
    }
    for (const { objects: modelObjects } of modelEntries.values()) {
      for (const [id, object] of modelObjects) {
        objects.set(id, object)
      }
    }
    colliderListStarted = performance.now()
    colliders.length = 0
    ceilings.length = 0
    walls.length = 0
    for (const { geometry } of rooms.values()) {
      colliders.push(...geometry.colliders)
      ceilings.push(...geometry.ceilings)
      walls.push(...geometry.walls)
    }
    colliders.push(...obstacleColliders)
    for (const { colliders: modelColliders } of modelEntries.values()) {
      colliders.push(...modelColliders)
    }
    timeline.recordMeasure('collider-list-update', colliderListStarted, { mapId: data.mapId })
  }

  const ready = (modelIds: readonly string[], roomIds: readonly string[]) => Promise.all([
    ...modelIds.map(id => modelEntries.get(id)?.instances.ready),
    assets.readySurfaces(roomIds.flatMap(id => rooms.get(id)?.surfaces.map(({ materialId }) => materialId) ?? [])),
  ]).then(() => undefined)

  // Sliding leaves retract into the two host walls, not into props or other walls.
  const pocketColliders = ({ fromRoomId, toRoomId, portal: { axis, coordinate } }: RoomConnection) => {
    const result = new Set<Box3>()

    for (const id of [fromRoomId, toRoomId]) {
      for (const bounds of rooms.get(id)?.geometry.colliders ?? []) {
        const thickness = bounds.max[axis] - bounds.min[axis]
        const center = (bounds.max[axis] + bounds.min[axis]) / 2

        if (thickness <= dataWallThickness * 2 + 0.001 && Math.abs(center - coordinate) <= dataWallThickness * 2 + 0.001) {
          result.add(bounds)
        }
      }
    }
    return result
  }

  const getEntityColliderCount = (id: string) => rooms.get(id)?.geometry.colliders.length
    ?? modelEntries.get(id)?.colliders.length
    ?? Number(obstaclePlacements.some(({ name }) => name === id))

  root.add(lighting.root)
  try {
    update(initialData)

    return { pocketColliders, interactions, interactionBindings, root, colliders, objects, ceilings, walls, spawn, lighting, worldState, ready, getEntityColliderCount, update, dispose }
  } catch (cause) {
    dispose()
    throw cause
  }
}
