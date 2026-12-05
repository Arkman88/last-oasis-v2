import { type FrameStutterDiagnostics, type FinishSpan } from '../diagnostics/FrameStutterDiagnostics'
import { type MapDescription } from '../environment/MapDescription'
import { buildRoomGraph, type RoomConnection } from './buildRoomGraph'
import { findRoomId } from './findRoomId'
import { getVisibleRooms } from './getVisibleRooms'

export type RoomLifecycle = 'unloaded' | 'loading' | 'loaded' | 'active' | 'unloading'
type Entry = { state: RoomLifecycle; lastNeededSeconds: number; generation: number; finishLoad: FinishSpan | undefined }
type Position = { x: number; y: number; z: number }
type Input = {
  data: MapDescription
  visibleConnections: (connections: readonly RoomConnection[]) => readonly RoomConnection[]
  timeline: FrameStutterDiagnostics
  synchronize: (residentIds: ReadonlySet<string>, blocked: readonly RoomConnection[], unreadyRoomIds: ReadonlySet<string>) => void
  ready: (roomId: string) => Promise<void>
  onError: (message: string) => void
}

// Simulation policy only: no Three.js, DOM, asset loader or mutable map data.
export class RoomManager {
  readonly connections: readonly RoomConnection[]
  private readonly entries = new Map<string, Entry>()
  private readonly timeline: FrameStutterDiagnostics
  private readonly data: MapDescription
  private readonly synchronize: Input['synchronize']
  private readonly visibleConnections: Input['visibleConnections']
  private readonly ready: Input['ready']
  private readonly onError: Input['onError']
  private readonly errors = new Map<string, string>()
  private queue: string[] = []
  private currentRoomId: string | undefined
  private play = false
  private disposed = false
  private loads = 0
  private unloads = 0
  private elapsedSeconds = 0
  private lastPolicySeconds = -Infinity
  private position: Position

  constructor({ data, synchronize, ready, onError, timeline, visibleConnections }: Input) {
    const graphStarted = performance.now()

    this.visibleConnections = visibleConnections
    this.timeline = timeline
    this.data = data
    this.synchronize = synchronize
    this.ready = ready
    this.onError = onError
    this.position = { ...data.spawn }
    this.connections = buildRoomGraph(data)
    timeline.recordMeasure('room-graph-build', graphStarted, { mapId: data.mapId })
    for (const { id } of data.rooms) {
      this.entries.set(id, { state: 'unloaded', lastNeededSeconds: 0, generation: 0, finishLoad: undefined })
    }
  }

  private publish() {
    const resident = new Set([...this.entries].filter(([, { state }]) => state === 'loading' || state === 'loaded' || state === 'active').map(([id]) => id))
    const blocked = this.play ? this.connections.filter(({ fromRoomId, toRoomId }) => this.isReady(fromRoomId) === false || this.isReady(toRoomId) === false) : []

    const unreadyRoomIds = new Set(this.play ? [...this.entries.keys()].filter(id => this.isReady(id) === false) : [])

    this.synchronize(resident, blocked, unreadyRoomIds)
  }

  isReady(id: string) {
    const entry = this.entries.get(id)

    return entry?.state === 'loaded' || entry?.state === 'active'
  }

  private unload(id: string, entry: Entry) {
    if (id !== this.currentRoomId || this.disposed) {
      const finish = this.timeline.startSpan('room-unload', { mapId: this.data.mapId, roomId: id })

      this.timeline.recordRoomEvent('unload-start', { mapId: this.data.mapId, roomId: id })
      if (entry.state === 'loading') {
        entry.finishLoad?.('cancelled')
        this.timeline.recordRoomEvent('load-cancelled', { mapId: this.data.mapId, roomId: id })
      }
      entry.finishLoad = undefined
      entry.generation += 1
      entry.state = 'unloading'
      this.publish()
      entry.state = 'unloaded'
      this.unloads += 1
      finish()
      this.timeline.recordRoomEvent('unload-complete', { mapId: this.data.mapId, roomId: id })
    }
  }

  private pump() {
    const limit = this.play ? (this.data.streaming?.maxConcurrentLoads ?? 2) : this.entries.size
    let loading = [...this.entries.values()].filter(({ state }) => state === 'loading').length

    while (this.queue.length > 0 && loading < limit && this.disposed === false) {
      const id = this.queue.shift()
      const entry = id === undefined ? undefined : this.entries.get(id)

      if (id !== undefined && entry?.state === 'unloaded') {
        const generation = ++entry.generation

        entry.finishLoad = this.timeline.startSpan('room-load', { mapId: this.data.mapId, roomId: id })
        this.timeline.recordRoomEvent('load-start', { mapId: this.data.mapId, roomId: id })
        entry.state = 'loading'
        loading += 1
        try {
          this.publish()
          void this.ready(id).then(() => {
            if (this.disposed === false && entry.generation === generation && entry.state === 'loading') {
              entry.state = this.play && id === this.currentRoomId ? 'active' : 'loaded'
              this.loads += 1
              this.errors.delete(id)
              this.publish()
              entry.finishLoad?.()
              entry.finishLoad = undefined
              this.timeline.recordRoomEvent('load-complete', { mapId: this.data.mapId, roomId: id })
              this.pump()
            }
          }).catch((cause: unknown) => this.fail(id, entry, generation, cause))
        } catch (cause) {
          this.fail(id, entry, generation, cause)
        }
      }
    }
  }

  private fail(id: string, entry: Entry, generation: number, cause: unknown) {
    if (this.disposed === false && entry.generation === generation) {
      const message = cause instanceof Error ? cause.message : String(cause)

      entry.state = 'unloaded'
      this.errors.set(id, message)
      this.publish()
      entry.finishLoad?.('error')
      entry.finishLoad = undefined
      this.timeline.recordRoomEvent('load-error', { mapId: this.data.mapId, roomId: id })
      this.onError(`Room ${id}: ${message}`)
      this.pump()
    }
  }

  setPlay(play: boolean) {
    this.timeline.recordRoomEvent(play ? 'mode-play' : 'mode-edit', { mapId: this.data.mapId })
    this.play = play
    if (play) {
      Object.assign(this.position, this.data.spawn)
      this.currentRoomId = undefined
    }
    this.lastPolicySeconds = -Infinity
    this.update(this.position, 0)
  }

  update(position: Position, deltaSeconds: number, viewpoint: Position = position) {
    const current = findRoomId({ rooms: this.data.rooms, ...position, ceilingHeightMeters: this.data.ceilingHeightMeters })
    const changed = current !== undefined && current !== this.currentRoomId

    Object.assign(this.position, position)
    this.elapsedSeconds += deltaSeconds
    if (changed) {
      this.timeline.recordRoomEvent('active-room', { mapId: this.data.mapId, roomId: current })
    }
    if (current !== undefined) {
      this.currentRoomId = current
    }
    if (changed || this.elapsedSeconds - this.lastPolicySeconds >= 0.1) {
      const spatialStarted = performance.now()
      const required = new Set<string>()
      const neighbors = new Set<string>()
      const currentRoomId = this.currentRoomId

      this.lastPolicySeconds = this.elapsedSeconds
      if (this.play && currentRoomId !== undefined) {
        const viewpointRoomId = findRoomId({ rooms: this.data.rooms, x: viewpoint.x, y: 0, z: viewpoint.z, ceilingHeightMeters: this.data.ceilingHeightMeters }) ?? currentRoomId

        required.add(currentRoomId)
        for (const { fromRoomId, toRoomId } of this.connections) {
          if (fromRoomId === currentRoomId || toRoomId === currentRoomId) {
            neighbors.add(fromRoomId === currentRoomId ? toRoomId : fromRoomId)
          }
        }
        for (const id of neighbors) {
          required.add(id)
        }
        for (const id of getVisibleRooms({ currentRoomId, x: position.x, z: position.z, connections: this.visibleConnections(this.connections) })) {
          required.add(id)
        }
        for (const id of getVisibleRooms({ currentRoomId: viewpointRoomId, x: viewpoint.x, z: viewpoint.z, connections: this.visibleConnections(this.connections) })) {
          required.add(id)
        }
        {
          const candidates = new Set<string>()

          for (const { fromRoomId, toRoomId } of this.connections) {
            if (neighbors.has(fromRoomId)) {
              candidates.add(toRoomId)
            }
            if (neighbors.has(toRoomId)) {
              candidates.add(fromRoomId)
            }
          }
          for (const id of [...candidates].filter(id => required.has(id) === false).slice(0, this.data.streaming?.preloadRooms ?? 1)) {
            required.add(id)
          }
        }
      } else {
        for (const id of this.entries.keys()) {
          required.add(id)
        }
      }
      this.queue = [...required].filter(id => this.entries.get(id)?.state === 'unloaded' && this.errors.has(id) === false)
      for (const [id, entry] of this.entries) {
        if (required.has(id)) {
          entry.lastNeededSeconds = this.elapsedSeconds
        } else if (entry.state !== 'unloaded' && this.elapsedSeconds - entry.lastNeededSeconds >= (this.data.streaming?.unloadDelaySeconds ?? 3)) {
          this.unload(id, entry)
        }
        if (entry.state === 'loaded' || entry.state === 'active') {
          entry.state = this.play && id === currentRoomId ? 'active' : 'loaded'
        }
      }
      this.publish()
      this.pump()
      this.timeline.recordMeasure('room-spatial-update', spatialStarted, { mapId: this.data.mapId, roomId: currentRoomId })
    }
  }

  canMove() {
    return this.currentRoomId !== undefined && this.isReady(this.currentRoomId)
  }

  getDiagnostics() {
    const counts = { unloaded: 0, loading: 0, loaded: 0, active: 0, unloading: 0 }
    const rooms = Object.fromEntries([...this.entries].map(([id, { state }]) => [id, state]))

    for (const { state } of this.entries.values()) {
      counts[state] += 1
    }
    return {
      counts,
      connections: this.connections.map(({ fromRoomId, toRoomId, portal }) => ({
        fromRoomId, toRoomId, portal,
        fromState: this.entries.get(fromRoomId)?.state,
        toState: this.entries.get(toRoomId)?.state,
        ready: this.isReady(fromRoomId) && this.isReady(toRoomId),
      })),
      currentRoomId: this.currentRoomId ?? null, totalRooms: this.entries.size, rooms,
      activeRooms: [...this.entries].filter(([, { state }]) => state === 'active').map(([id]) => id),
      loadedRooms: [...this.entries].filter(([, { state }]) => state === 'loaded' || state === 'active').map(([id]) => id),
      unloadedRooms: [...this.entries].filter(([, { state }]) => state === 'unloaded').map(([id]) => id),
      loadingQueue: [...this.queue], loads: this.loads, unloads: this.unloads, loadErrors: Object.fromEntries(this.errors),
    }
  }

  dispose() {
    this.disposed = true
    this.queue = []
    for (const [id, entry] of this.entries) {
      if (entry.state !== 'unloaded') {
        this.unload(id, entry)
      }
    }
  }
}
