import { Box3, Vector3 } from 'three'

import { createDoorWorld } from '../doors/createDoorWorld'
import { type FrameStutterDiagnostics } from '../diagnostics/FrameStutterDiagnostics'
import { type AssetManager } from '../assets/AssetManager'
import { collectAssetResources } from '../assets/collectAssetResources'
import { createMap } from '../environment/createMap'
import { type MapDescription } from '../environment/MapDescription'
import { getEntityRoomId } from './getEntityRoomId'
import { RoomManager } from './RoomManager'
import { findRoomId } from './findRoomId'
import { getVisibleRooms } from './getVisibleRooms'
import lightingConfig from '../lighting/lightingConfig.json'

type Input = { timeline: FrameStutterDiagnostics; assets: AssetManager; onError: (message: string) => void; onChange: () => void; initialPlay: boolean }
type Position = { x: number; y: number; z: number }
type ReadinessBarrier = { kind: 'portal' | 'room'; roomIds: readonly string[]; bounds: Box3 }

export const createRoomWorld = (initialData: MapDescription, { assets, onError, onChange, initialPlay, timeline }: Input) => {
  const map = createMap({ ...initialData, rooms: [], models: [], obstacles: [], lights: [] }, { assets, onError, timeline, onItemsChanged: () => refreshItems() })
  let lightDefinitions = (initialData.lights ?? []).map(entity => {
    const roomId = getEntityRoomId({ data: initialData, entity })

    return roomId === undefined ? entity : { ...entity, roomId }
  })
  let selectionElapsedSeconds = Infinity
  let lightRoomId: string | undefined
  let data = initialData
  let play = initialPlay
  let manager: RoomManager
  const doors = createDoorWorld({
    ...map, assets, onError,
    roomsReady: ({ fromRoomId, toRoomId }) => manager.isReady(fromRoomId) && manager.isReady(toRoomId),
  })
  let signature = ''
  const readinessBarriers: ReadinessBarrier[] = []
  let retainedIds = new Set<string>()
  let residentIdsSnapshot = new Set<string>()
  let replacing = false
  let blockedSnapshot: Parameters<ConstructorParameters<typeof RoomManager>[0]['synchronize']>[1] = []
  let unreadySnapshot: ReadonlySet<string> = new Set()
  const synchronizeRooms: ConstructorParameters<typeof RoomManager>[0]['synchronize'] = (residentIds, blocked, unreadyRoomIds) => {
    const effectiveIds = new Set([...residentIds, ...retainedIds])
    const nextSignature = JSON.stringify([[...effectiveIds], blocked, [...unreadyRoomIds], play, map.worldState.itemRevision])

    residentIdsSnapshot = effectiveIds
    blockedSnapshot = blocked
    unreadySnapshot = unreadyRoomIds

    if (replacing === false && nextSignature !== signature) {
      const included = (entity: { readonly roomId?: string; readonly position: readonly number[] }) => {
        const owner = getEntityRoomId({ data, entity })

        return owner === undefined || effectiveIds.has(owner)
      }

      let barrierCreationStarted = 0

      map.update({
        ...data,
        rooms: data.rooms.filter(({ id }) => effectiveIds.has(id)),
        models: [...(data.models ?? []), ...(play ? map.worldState.getDroppedItems() : [])]
          .filter(included)
          .filter(model => play === false || model.item === undefined || map.worldState.itemState(model.id, model.item).count > 0),
        obstacles: data.obstacles.filter(included),
        lights: lightDefinitions,
      })
      doors.synchronize(effectiveIds)
      map.lighting.setResidentRooms(effectiveIds)
      barrierCreationStarted = performance.now()
      readinessBarriers.length = 0
      for (const { fromRoomId, toRoomId, portal: { axis, coordinate, start, end, height } } of blocked) {
        const bounds = new Box3(
          new Vector3(axis === 'x' ? coordinate - 0.05 : start, 0, axis === 'z' ? coordinate - 0.05 : start),
          new Vector3(axis === 'x' ? coordinate + 0.05 : end, height, axis === 'z' ? coordinate + 0.05 : end),
        )

        map.colliders.push(bounds)
        readinessBarriers.push({ kind: 'portal', roomIds: [fromRoomId, toRoomId], bounds })
      }
      // Whole-room barriers also protect unmatched/explicitly disconnected openings.
      for (const { id, position, size, heightMeters } of data.rooms) {
        if (unreadyRoomIds.has(id)) {
          const [x = 0, z = 0] = position
          const [width = 0, depth = 0] = size
          const bounds = new Box3(
            new Vector3(x - width / 2, 0, z - depth / 2),
            new Vector3(x + width / 2, heightMeters ?? data.ceilingHeightMeters, z + depth / 2),
          )

          map.colliders.push(bounds)
          readinessBarriers.push({ kind: 'room', roomIds: [id], bounds })
        }
      }
      timeline.recordMeasure('collider-create', barrierCreationStarted, { mapId: data.mapId, entityId: 'readiness-barriers' })
      signature = nextSignature
      onChange()
    }
  }
  const refreshItems = () => synchronizeRooms(residentIdsSnapshot, blockedSnapshot, unreadySnapshot)
  const createManager = () => new RoomManager({
    data,
    onError,
    timeline,
    visibleConnections: doors.visibleConnections,
    ready: roomId => Promise.all([doors.ready(roomId), map.ready([...(data.models ?? []), ...map.worldState.getDroppedItems()].filter(entity => {
      const owner = getEntityRoomId({ data, entity })

      return owner === undefined || owner === roomId
    }).map(({ id }) => id), [roomId])]).then(() => undefined),
    synchronize: synchronizeRooms,
  })
  const setPlay = (next: boolean) => {
    play = next
    doors.setPlay(next)
    selectionElapsedSeconds = Infinity
    lightRoomId = undefined
    map.lighting.setRuntime(next)
    manager.setPlay(next)
    if (next) {
      manager.update(data.spawn, 0)
    }
  }
  const update = (next: MapDescription) => {
    const changedMap = data.mapId !== next.mapId

    timeline.recordRoomEvent('map-change', { mapId: next.mapId })
    retainedIds = new Set(residentIdsSnapshot)
    replacing = true
    manager.dispose()
    replacing = false
    if (changedMap) {
      doors.dispose()
      map.worldState.clear()
    }
    data = next
    doors.update(data)
    lightDefinitions = (data.lights ?? []).map(entity => {
      const roomId = getEntityRoomId({ data, entity })

      return roomId === undefined ? entity : { ...entity, roomId }
    })
    selectionElapsedSeconds = Infinity
    lightRoomId = undefined
    signature = ''
    manager = createManager()
    manager.setPlay(play)
    retainedIds.clear()
    manager.setPlay(play)
  }
  const dispose = () => {
    manager.dispose()
    doors.dispose()
    map.dispose()
  }
  const getRoomDiagnostics = (includeResourceAudit = false) => {
    const diagnostics = manager.getDiagnostics()
    const loadedIds = new Set(diagnostics.loadedRooms)
    const entityIds = [
      ...data.rooms.filter(({ id }) => loadedIds.has(id)).map(({ id }) => id),
      ...[...data.obstacles, ...(data.models ?? []), ...map.worldState.getDroppedItems(), ...(data.lights ?? [])].filter(entity => {
        const roomId = getEntityRoomId({ data, entity })

        return roomId !== undefined && loadedIds.has(roomId)
      }).map(({ id }) => id),
    ]
    const barriers = readinessBarriers.filter(({ bounds }) => map.colliders.includes(bounds)).map(({ kind, roomIds, bounds: { min, max } }) => ({
      kind, roomIds, bounds: { min: min.toArray(), max: max.toArray() },
      blockingRooms: roomIds.filter(id => diagnostics.rooms[id] !== 'loaded' && diagnostics.rooms[id] !== 'active').map(roomId => ({
        roomId,
        state: diagnostics.rooms[roomId],
        reason: diagnostics.loadErrors[roomId] === undefined ? `room-${diagnostics.rooms[roomId]}` : 'load-error',
        error: diagnostics.loadErrors[roomId] ?? null,
      })),
    }))
    let loadedRoomResources: number | null = null
    let residentResources: number | null = null

    if (includeResourceAudit) {
      const roots = entityIds.flatMap(id => {
        const object = map.objects.get(id)

        return object === undefined ? [] : [object]
      })

      loadedRoomResources = collectAssetResources(roots).resources.size
      residentResources = collectAssetResources([map.root]).resources.size
    }

    return {
      ...diagnostics,
      doorSystem: doors.getDiagnostics(),
      loadedRoomResources,
      loadedRoomColliders: entityIds.reduce((sum, id) => sum + map.getEntityColliderCount(id), 0),
      residentResources,
      residentColliders: map.colliders.length - barriers.length,
      readinessBarrierColliders: barriers.length,
      readinessBarriers: barriers,
    }
  }

  const tick = (position: Position, deltaSeconds: number, viewpoint: Position = position) => {
    const doorUpdateStarted = performance.now()

    doors.tick(position, deltaSeconds)
    timeline.recordCpuTiming('door-update', doorUpdateStarted)
    manager.update(position, deltaSeconds, viewpoint)
    selectionElapsedSeconds += deltaSeconds
    if (play && selectionElapsedSeconds >= lightingConfig.selectionIntervalSeconds) {
      const currentRoomId = findRoomId({ rooms: data.rooms, ...position, ceilingHeightMeters: data.ceilingHeightMeters }) ?? lightRoomId
      const neighborRoomIds = new Set<string>()
      const viewpointRoomId = findRoomId({ rooms: data.rooms, x: viewpoint.x, y: 0, z: viewpoint.z, ceilingHeightMeters: data.ceilingHeightMeters }) ?? currentRoomId
      const visibleRoomIds = currentRoomId === undefined ? new Set<string>() : getVisibleRooms({ currentRoomId, x: position.x, z: position.z, connections: doors.visibleConnections(manager.connections) })

      selectionElapsedSeconds = 0
      lightRoomId = currentRoomId
      if (viewpointRoomId !== undefined) {
        for (const id of getVisibleRooms({ currentRoomId: viewpointRoomId, x: viewpoint.x, z: viewpoint.z, connections: doors.visibleConnections(manager.connections) })) {
          visibleRoomIds.add(id)
        }
      }
      for (const { fromRoomId, toRoomId } of manager.connections) {
        if (fromRoomId === currentRoomId) {
          neighborRoomIds.add(toRoomId)
        }
        if (toRoomId === currentRoomId) {
          neighborRoomIds.add(fromRoomId)
        }
      }
      map.lighting.select({ position, currentRoomId, neighborRoomIds, visibleRoomIds })
    }
    map.lighting.tick(deltaSeconds)
  }

  doors.update(initialData)
  doors.setPlay(initialPlay)
  map.lighting.setRuntime(initialPlay)
  manager = createManager()
  manager.setPlay(initialPlay)
  return { ...map, previewDoor: doors.preview, refreshItems, getRoomId: (position: Position) => findRoomId({ rooms: data.rooms, ...position, ceilingHeightMeters: data.ceilingHeightMeters }), update, dispose, setPlay, getRoomDiagnostics, tick, canMove: () => manager.canMove() }
}
