import config from './stutterConfig.json'
import { CpuTimingRing, type CpuPhase } from './CpuTimingRing'
import { DiagnosticRing } from './DiagnosticRing'
import { summarizeTimings } from './summarizeTimings'
import { summarizeFrameTimes } from './summarizeFrameTimes'

export type TimingPhase = 'room-load' | 'room-unload' | 'model-load' | 'model-attach' | 'room-geometry' | 'collider-create' | 'collider-list-update' | 'room-graph-build' | 'room-spatial-update' | 'lighting-update'
export type TimingContext = { mapId?: string | undefined; roomId?: string | undefined; entityId?: string | undefined; assetId?: string | undefined }
export type TimingStatus = 'complete' | 'cancelled' | 'error'
export type FinishSpan = (status?: TimingStatus) => void
export type TimingSample = TimingContext & { phase: TimingPhase; startMilliseconds: number; timestampMilliseconds: number; durationMilliseconds: number; status: TimingStatus }
export type RoomEventType = 'load-start' | 'load-complete' | 'load-error' | 'load-cancelled' | 'unload-start' | 'unload-complete' | 'active-room' | 'mode-edit' | 'mode-play' | 'map-change'
type RoomEvent = TimingContext & { type: RoomEventType; timestampMilliseconds: number }
type LongTask = { timestampMilliseconds: number; startMilliseconds: number; durationMilliseconds: number; name: string }

export type LightingState = { pointLights: number; spotLights: number; enabledPointLights: number; enabledSpotLights: number; shadowLightIds: readonly string[] }
type RendererState = { timestampMilliseconds: number; programs: number | null; textures: number; geometries: number }

// A scene owns one timeline. All timestamps use performance.timeOrigin + monotonic milliseconds.
export class FrameStutterDiagnostics {
  private readonly cpuTimings = new CpuTimingRing()
  private readonly lightingChanges = new DiagnosticRing<LightingState & { timestampMilliseconds: number }>(config.stateEventCapacity)
  private readonly rendererChanges = new DiagnosticRing<RendererState>(config.stateEventCapacity)
  private lastLightingSignature = ''
  private lastRendererState: RendererState | undefined
  private readonly frameEnds = new Float64Array(config.frameCapacity)
  private readonly frameDurations = new Float64Array(config.frameCapacity)
  private readonly measurements = new DiagnosticRing<TimingSample>(config.measurementCapacity)
  private readonly roomEvents = new DiagnosticRing<RoomEvent>(config.roomEventCapacity)
  private readonly longTasks = new DiagnosticRing<LongTask>(config.longTaskCapacity)
  private cursor = 0
  private size = 0
  private previousFrameMilliseconds: number | undefined
  private lastEvictedFrameMilliseconds = -Infinity
  longTaskSupport = 'not initialized'

  recordCpuTiming(phase: CpuPhase, startMilliseconds: number) {
    this.cpuTimings.record(phase, startMilliseconds)
  }

  recordLightingState(state: LightingState) {
    const signature = JSON.stringify(state)

    if (signature !== this.lastLightingSignature) {
      this.lastLightingSignature = signature
      this.lightingChanges.push({ ...state, timestampMilliseconds: performance.now() })
    }
  }

  recordRendererState(programs: number | null, textures: number, geometries: number) {
    const previous = this.lastRendererState

    if (previous === undefined || previous.programs !== programs || previous.textures !== textures || previous.geometries !== geometries) {
      const state = { timestampMilliseconds: performance.now(), programs, textures, geometries }

      this.lastRendererState = state
      this.rendererChanges.push(state)
    }
  }

  resetFrameClock() {
    this.previousFrameMilliseconds = undefined
  }

  recordFrame(timestampMilliseconds: number) {
    const previous = this.previousFrameMilliseconds
    const duration = previous === undefined ? 0 : timestampMilliseconds - previous

    this.previousFrameMilliseconds = timestampMilliseconds
    if (duration > 0) {
      if (this.size === config.frameCapacity) {
        this.lastEvictedFrameMilliseconds = this.frameEnds[this.cursor] ?? -Infinity
      }
      this.frameEnds[this.cursor] = timestampMilliseconds
      this.frameDurations[this.cursor] = duration
      this.cursor = (this.cursor + 1) % config.frameCapacity
      this.size = Math.min(this.size + 1, config.frameCapacity)
    }
  }

  recordMeasure(phase: TimingPhase, startMilliseconds: number, context: TimingContext, status: TimingStatus = 'complete') {
    const timestampMilliseconds = performance.now()

    this.measurements.push({ ...context, phase, startMilliseconds, timestampMilliseconds, durationMilliseconds: timestampMilliseconds - startMilliseconds, status })
  }

  startSpan(phase: TimingPhase, context: TimingContext): FinishSpan {
    const started = performance.now()
    let pending = true

    return (status = 'complete') => {
      if (pending) {
        pending = false
        this.recordMeasure(phase, started, context, status)
      }
    }
  }

  recordRoomEvent(type: RoomEventType, context: TimingContext) {
    this.roomEvents.push({ ...context, type, timestampMilliseconds: performance.now() })
  }

  recordLongTask({ startTime, duration, name }: PerformanceEntry) {
    this.longTasks.push({ startMilliseconds: startTime, timestampMilliseconds: startTime + duration, durationMilliseconds: duration, name })
  }

  snapshot(includeDetails = true) {
    const nowMilliseconds = performance.now()
    const cutoff = nowMilliseconds - config.windowMilliseconds
    const durations: number[] = []
    const slowFrames: { startMilliseconds: number; timestampMilliseconds: number; durationMilliseconds: number }[] = []
    const timings = this.measurements.snapshot(cutoff)
    const events = this.roomEvents.snapshot(cutoff)
    const tasks = this.longTasks.snapshot(cutoff)
    const lightingChanges = this.lightingChanges.snapshot(cutoff)
    const rendererChanges = this.rendererChanges.snapshot(cutoff)
    let cpuTimings: ReturnType<CpuTimingRing['snapshot']>

    for (let offset = 0; offset < this.size; offset += 1) {
      const index = (this.cursor - this.size + offset + config.frameCapacity) % config.frameCapacity
      const timestampMilliseconds = this.frameEnds[index] ?? 0
      const durationMilliseconds = this.frameDurations[index] ?? 0

      if (timestampMilliseconds >= cutoff) {
        durations.push(durationMilliseconds)
        if (durationMilliseconds > 16.7) {
          slowFrames.push({ startMilliseconds: timestampMilliseconds - durationMilliseconds, timestampMilliseconds, durationMilliseconds })
        }
      }
    }
    slowFrames.sort((a, b) => b.durationMilliseconds - a.durationMilliseconds)
    slowFrames.length = Math.min(slowFrames.length, config.slowFrameLimit)
    slowFrames.sort((a, b) => a.timestampMilliseconds - b.timestampMilliseconds)
    cpuTimings = this.cpuTimings.snapshot(cutoff, includeDetails ? slowFrames : [])
    return {
      windowMilliseconds: config.windowMilliseconds,
      nowMilliseconds,
      timeOriginUnixMilliseconds: performance.timeOrigin,
      frameSampling: 'RAF intervals; hidden-tab pauses and explicit clock resets are excluded. Recording continues with F8 closed.',
      clock: 'All frame intervals, timings, room events and Long Tasks share the performance.now() timeline. Overlap is correlation, not proof of causation.',
      ...summarizeFrameTimes(durations),
      frameBuffer: { capacity: config.frameCapacity, truncated: this.lastEvictedFrameMilliseconds >= cutoff },
      slowestFrames: includeDetails ? slowFrames.map(frame => ({
        ...frame,
        // Indexes refer to the arrays in this same snapshot, avoiding duplicated spans.
        overlappingTimingIndexes: timings.entries.flatMap(({ startMilliseconds, timestampMilliseconds }, index) => startMilliseconds <= frame.timestampMilliseconds && timestampMilliseconds >= frame.startMilliseconds ? [index] : []),
        roomEventIndexes: events.entries.flatMap(({ timestampMilliseconds }, index) => timestampMilliseconds >= frame.startMilliseconds && timestampMilliseconds <= frame.timestampMilliseconds ? [index] : []),
        cpuTimingIndexes: cpuTimings.correlated.flatMap(({ startMilliseconds, timestampMilliseconds }, index) => startMilliseconds <= frame.timestampMilliseconds && timestampMilliseconds >= frame.startMilliseconds ? [index] : []),
        longTaskIndexes: tasks.entries.flatMap(({ startMilliseconds, timestampMilliseconds }, index) => startMilliseconds <= frame.timestampMilliseconds && timestampMilliseconds >= frame.startMilliseconds ? [index] : []),
        lightingChangeIndexes: lightingChanges.entries.flatMap(({ timestampMilliseconds }, index) => timestampMilliseconds >= frame.startMilliseconds && timestampMilliseconds <= frame.timestampMilliseconds ? [index] : []),
        rendererChangeIndexes: rendererChanges.entries.flatMap(({ timestampMilliseconds }, index) => timestampMilliseconds >= frame.startMilliseconds && timestampMilliseconds <= frame.timestampMilliseconds ? [index] : []),
      })) : slowFrames,
      detailScope: includeDetails ? 'Full timing records and correlations' : 'Summary only; full timing records/correlations are available on Snapshot JSON',
      cpuTimings,
      lightingChanges,
      rendererChanges: { ...rendererChanges, current: this.lastRendererState ?? null, note: 'Resident renderer.info counts, not compile/upload duration or GPU time. Count changes are clues, not proof of a shader compilation; unchanged counts do not exclude it.' },
      timingSummary: summarizeTimings(timings.entries),
      timings: includeDetails ? timings : { capacity: timings.capacity, truncated: timings.truncated, samples: timings.entries.length },
      roomEvents: events,
      longTasks: { support: this.longTaskSupport, ...tasks },
      spatialIndex: { updateTimeMilliseconds: null, implementation: 'No separate spatial index: linear room bounds and collider arrays', measuredPhases: ['room-graph-build', 'collider-list-update', 'room-spatial-update'] },
      timingNotes: 'Room load/model load are elapsed wall time (including async wait), not CPU time. Nested phases overlap; room-spatial-update includes synchronous lifecycle work. Geometry timing includes its nested collider creation spans. GPU execution/first-use shader compilation are not directly measured.',
    }
  }
}
