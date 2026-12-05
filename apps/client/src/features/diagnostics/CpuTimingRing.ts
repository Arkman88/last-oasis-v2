import config from './stutterConfig.json'

export type CpuPhase = 'door-update' | 'player-update' | 'camera-update' | 'renderer-render-cpu' | 'diagnostics-update' | 'diagnostics-refresh' | 'diagnostics-snapshot'
export type FrameInterval = { startMilliseconds: number; timestampMilliseconds: number }
const PHASES: readonly CpuPhase[] = ['door-update', 'player-update', 'camera-update', 'renderer-render-cpu', 'diagnostics-update', 'diagnostics-refresh', 'diagnostics-snapshot']

// Numeric storage avoids allocating a timing record for every subsystem on every frame.
export class CpuTimingRing {
  private readonly starts = new Float64Array(config.cpuTimingCapacity)
  private readonly ends = new Float64Array(config.cpuTimingCapacity)
  private readonly phases = new Uint8Array(config.cpuTimingCapacity)
  private cursor = 0
  private size = 0
  private lastEvictedMilliseconds = -Infinity

  record(phase: CpuPhase, startMilliseconds: number) {
    const endMilliseconds = performance.now()

    if (this.size === config.cpuTimingCapacity) {
      this.lastEvictedMilliseconds = this.ends[this.cursor] ?? -Infinity
    }
    this.starts[this.cursor] = startMilliseconds
    this.ends[this.cursor] = endMilliseconds
    this.phases[this.cursor] = PHASES.indexOf(phase)
    this.cursor = (this.cursor + 1) % config.cpuTimingCapacity
    this.size = Math.min(this.size + 1, config.cpuTimingCapacity)
  }

  snapshot(cutoffMilliseconds: number, intervals: readonly FrameInterval[]) {
    const summaries = PHASES.map(phase => ({ phase, samples: 0, totalMilliseconds: 0, maxMilliseconds: 0, peakStartMilliseconds: 0, peakEndMilliseconds: 0 }))
    const correlated: (FrameInterval & { phase: CpuPhase; durationMilliseconds: number })[] = []
    let correlationTruncated = false
    let offset = 0
    let index = (this.cursor - 1 + config.cpuTimingCapacity) % config.cpuTimingCapacity

    while (offset < this.size && (this.ends[index] ?? 0) >= cutoffMilliseconds) {
      const startMilliseconds = this.starts[index] ?? 0
      const timestampMilliseconds = this.ends[index] ?? 0
      const summary = summaries[this.phases[index] ?? 0]
      const durationMilliseconds = timestampMilliseconds - startMilliseconds

      if (timestampMilliseconds >= cutoffMilliseconds && summary !== undefined) {
        summary.samples += 1
        summary.totalMilliseconds += durationMilliseconds
        if (durationMilliseconds >= summary.maxMilliseconds) {
          summary.maxMilliseconds = durationMilliseconds
          summary.peakStartMilliseconds = startMilliseconds
          summary.peakEndMilliseconds = timestampMilliseconds
        }
        if (intervals.some(interval => startMilliseconds <= interval.timestampMilliseconds && timestampMilliseconds >= interval.startMilliseconds)) {
          if (correlated.length < config.correlatedCpuLimit) {
            correlated.push({ phase: summary.phase, startMilliseconds, timestampMilliseconds, durationMilliseconds })
          } else {
            correlationTruncated = true
          }
        }
      }
      offset += 1
      index = (index - 1 + config.cpuTimingCapacity) % config.cpuTimingCapacity
    }
    return {
      capacity: config.cpuTimingCapacity, truncated: this.lastEvictedMilliseconds >= cutoffMilliseconds,
      summary: Object.fromEntries(summaries.map(({ phase, ...summary }) => [phase, { ...summary, avgMilliseconds: summary.samples > 0 ? summary.totalMilliseconds / summary.samples : null }])),
      correlated, correlationTruncated,
      scope: 'CPU elapsed time only. renderer-render-cpu includes driver submission, possible synchronous compilation/upload stalls, but is not GPU execution time. Diagnostic refresh/export spans are nested in diagnostics-update when called from the loop.',
    }
  }
}
