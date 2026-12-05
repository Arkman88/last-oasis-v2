import { type TimingPhase, type TimingSample } from './FrameStutterDiagnostics'

type Summary = { samples: number; completed: number; cancelled: number; errors: number; totalMilliseconds: number; maxMilliseconds: number }

export const summarizeTimings = (samples: readonly TimingSample[]) => {
  const summaries = new Map<TimingPhase, Summary>()

  for (const { phase, durationMilliseconds, status } of samples) {
    const summary = summaries.get(phase) ?? { samples: 0, completed: 0, cancelled: 0, errors: 0, totalMilliseconds: 0, maxMilliseconds: 0 }

    summary.samples += 1
    summary.completed += Number(status === 'complete')
    summary.cancelled += Number(status === 'cancelled')
    summary.errors += Number(status === 'error')
    summary.totalMilliseconds += durationMilliseconds
    summary.maxMilliseconds = Math.max(summary.maxMilliseconds, durationMilliseconds)
    summaries.set(phase, summary)
  }
  return Object.fromEntries([...summaries].map(([phase, summary]) => [phase, { ...summary, avgMilliseconds: summary.totalMilliseconds / summary.samples }]))
}
