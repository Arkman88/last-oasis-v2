import { Box3, Mesh, Vector3, type Object3D } from 'three'

import { type AssetManager } from '../assets/AssetManager'
import { type AssetLease } from '../assets/assetTypes'
import { type MapDescription } from '../environment/MapDescription'
import { type InteractionRegistry } from '../interaction/InteractionRegistry'
import { type WorldState } from '../rooms/WorldState'
import { type RoomConnection } from '../rooms/buildRoomGraph'
import { DoorSystem } from './DoorSystem'
import { createDoorView } from './createDoorView'
import { type DoorRuntime, type DoorState } from './doorTypes'
import doorDefinitions from './doorDefinitions.json'
import config from './doorConfig.json'
import playerConfig from '../player/playerConfig.json'

type Input = {
  assets: AssetManager
  root: Object3D
  colliders: Box3[]
  objects: Map<string, Object3D>
  interactions: InteractionRegistry
  interactionBindings: Map<Object3D, string>
  worldState: WorldState
  roomsReady: (connection: RoomConnection) => boolean
  pocketColliders: (connection: RoomConnection) => ReadonlySet<Box3>
  onError: (message: string) => void
}
type Entry = { door: DoorRuntime; view: ReturnType<typeof createDoorView>; signature: string; lease: AssetLease | undefined; pending: Promise<void> | undefined; loaded: boolean; unregister: () => void; pockets: ReadonlySet<Box3> }
type Position = { x: number; y: number; z: number }

export const createDoorWorld = ({ assets, root, colliders, objects, interactions, interactionBindings, worldState, roomsReady, pocketColliders, onError }: Input) => {
  const entries = new Map<string, Entry>()
  const doors = new Map<string, DoorRuntime>()
  const actor = new Box3()
  const actorSize = new Vector3(playerConfig.radiusMeters * 2, playerConfig.heightMeters, playerConfig.radiusMeters * 2)
  const actorCenter = new Vector3()
  let system: DoorSystem
  let play = false
  const remove = (entry: Entry) => {
    const { lease } = entry

    entry.lease = undefined
    entry.pending = undefined
    entry.loaded = false
    entry.unregister()
    entry.view.detach()
    lease?.release()
    interactionBindings.delete(entry.view.root)
    entry.view.root.removeFromParent()
    objects.delete(entry.door.instance.id)
    for (const collider of entry.view.colliders) {
      const index = colliders.indexOf(collider)

      if (index >= 0) {
        colliders.splice(index, 1)
      }
    }
  }
  const advance = ({ instance: { id }, definition, state }: DoorRuntime, progress: number) => {
    const entry = entries.get(id)

    if (entry !== undefined && entry.loaded) {
      const { view, pockets } = entry
      const retractsIntoWall = definition.leaves.every(({ motion }) => motion === 'translate')
      const start = state.progress
      const steps = Math.max(1, Math.ceil(Math.abs(progress - start) * view.motionMetersPerProgress / config.sweepStepMeters))
      let clear = true

      for (const { current, swept } of view.parts) {
        swept.copy(current)
      }
      for (let step = 1; step <= steps && clear; step += 1) {
        view.setPose(start + (progress - start) * step / steps)
        for (const { candidate, swept, leafIndex, jambClearance } of view.parts) {
          // Conservative envelope includes the tiny arc between samples.
          swept.union(candidate).expandByScalar(config.sweepPaddingMeters)
          if (play && swept.intersectsBox(actor)) {
            clear = false
          }
          for (const other of view.parts) {
            if (other.leafIndex !== leafIndex && swept.intersectsBox(other.candidate)) {
              clear = false
            }
          }
          for (const collider of colliders) {
            const own = view.colliders.includes(collider)
            const pocket = pockets.has(collider) && (retractsIntoWall || jambClearance)

            if (own === false && pocket === false && swept.intersectsBox(collider)) {
              clear = false
            }
          }
          swept.copy(candidate)
        }
      }
      view.commit(clear ? progress : start)
      return clear
    }
    return false
  }
  const reset = () => {
    for (const { door: { instance: { initial }, state }, view } of entries.values()) {
      Object.assign(state, { locked: initial.locked, powered: initial.powered, fault: initial.fault, progress: initial.open ? 1 : 0, phase: initial.open ? 'open' : 'closed', requestedOpen: initial.open, indication: initial.open ? 'Открыта' : 'Закрыта' })
      view.commit(state.progress)
    }
  }
  const update = (data: MapDescription) => {
    const definitions = data.doorDefinitions ?? doorDefinitions
    const ids = new Set(data.doors?.map(({ id }) => id))

    for (const [id, entry] of entries) {
      if (ids.has(id) === false) {
        remove(entry)
        entries.delete(id)
        doors.delete(id)
      }
    }
    for (const instance of data.doors ?? []) {
      const definition = definitions.find(({ id }) => id === instance.definitionId)
      const signature = JSON.stringify([instance, definition])
      const previous = entries.get(instance.id)

      if (definition !== undefined && previous?.signature !== signature) {
        const { open, locked, powered, fault } = instance.initial
        const owner = worldState.get(instance.id)
        const state: DoorState = previous === undefined && owner.door !== undefined ? owner.door : {
          phase: open ? 'open' : 'closed',
          progress: open ? 1 : 0,
          locked, powered, fault, requestedOpen: open, indication: open ? 'Открыта' : 'Закрыта',
        }
        const door: DoorRuntime = { instance, definition, state }
        const view = createDoorView({ door })
        const unregister = () => undefined

        if (previous !== undefined) {
          remove(previous)
        }
        owner.door = state
        doors.set(instance.id, door)
        entries.set(instance.id, { door, view, signature, lease: undefined, pending: undefined, loaded: false, unregister, pockets: new Set() })
      }
    }
    reset()
    system = new DoorSystem({ doors, airlocks: data.airlocks ?? [], roomsReady: ({ instance: { connection } }) => roomsReady(connection), advance })
  }
  const synchronize = (resident: ReadonlySet<string>) => {
    for (const entry of entries.values()) {
      const { door: { instance: { id, connection: { fromRoomId, toRoomId } }, definition, state }, view } = entry
      const included = resident.has(fromRoomId) || resident.has(toRoomId)

      entry.pockets = pocketColliders(entry.door.instance.connection)
      if (included) {
        root.add(view.root)
        objects.set(id, view.root)
        for (const collider of view.colliders) {
          if (colliders.includes(collider) === false) {
            colliders.push(collider)
          }
        }
        if (entry.lease === undefined) {
          const lease = assets.acquire(definition.assetId)

          entry.lease = lease
          entry.pending = lease.ready.then(({ object }) => {
            if (entry.lease === lease) {
              view.attach(object)
              object.traverse(node => {
                if (node instanceof Mesh) {
                  node.castShadow = true
                  node.receiveShadow = true
                }
              })
              entry.loaded = true
              interactionBindings.set(view.root, id)
              entry.unregister = interactions.register({ instanceId: id, name: definition.name, distanceMeters: 2.5, actions: [{
                id: 'toggle-door', get label() { return `Открыть / закрыть · ${system.indication(id)}` },
                availability: () => system.availability(id),
                execute: () => system.request(id),
              }] })
            }
          }).catch((cause: unknown) => {
            if (entry.lease === lease) {
              state.fault = true
              state.indication = 'Ошибка загрузки двери'
              onError(`Дверь ${id}: ${cause instanceof Error ? cause.message : String(cause)}`)
              throw cause
            }
          })
          void entry.pending.catch(() => undefined)
        }
      } else if (entry.lease !== undefined) {
        remove(entry)
      }
    }
  }
  const ready = (roomId: string) => Promise.all([...entries.values()].filter(({ door: { instance: { connection: { fromRoomId, toRoomId } } } }) => fromRoomId === roomId || toRoomId === roomId).map(({ pending }) => pending))
  const tick = (position: Position, deltaSeconds: number) => {
    actorCenter.set(position.x, position.y + playerConfig.heightMeters / 2, position.z)
    actor.setFromCenterAndSize(actorCenter, actorSize).expandByScalar(config.actorClearanceMeters)
    system.update(deltaSeconds)
  }
  const visibleConnections = (connections: readonly RoomConnection[]) => connections.filter(connection => {
    for (const { instance, definition, state } of doors.values()) {
      if (definition.opaque && state.progress === 0 && instance.connection.portal.axis === connection.portal.axis
        && instance.connection.portal.coordinate === connection.portal.coordinate && instance.connection.portal.start === connection.portal.start
        && instance.connection.portal.end === connection.portal.end) {
        return false
      }
    }
    return true
  })
  const setPlay = (next: boolean) => {
    if (play !== next) {
      reset()
      system.reset()
    }
    play = next
  }
  const getDiagnostics = () => ({
    doors: [...entries.values()].map(({ door: { instance: { id, connection }, state }, view, loaded }) => ({ id, connection, ...state, resident: loaded, colliderCount: loaded ? view.colliders.length : 0, airlock: system.indication(id) })),
    dynamicColliderCount: [...entries.values()].filter(({ loaded }) => loaded).reduce((count, { view }) => count + view.parts.length, 0),
  })
  const preview = (id: string) => system.request(id)
  const dispose = () => {
    for (const entry of entries.values()) {
      remove(entry)
    }
    entries.clear()
    doors.clear()
  }

  return { update, synchronize, ready, tick, setPlay, preview, visibleConnections, getDiagnostics, dispose }
}
