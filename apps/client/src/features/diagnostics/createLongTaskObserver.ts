import { type FrameStutterDiagnostics } from './FrameStutterDiagnostics'

export const createLongTaskObserver = (timeline: FrameStutterDiagnostics) => {
  let observer: PerformanceObserver | undefined
  const dispose = () => observer?.disconnect()

  if (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('longtask') === true) {
    try {
      observer = new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          timeline.recordLongTask(entry)
        }
      })
      observer.observe({ type: 'longtask', buffered: true })
      timeline.longTaskSupport = 'supported'
    } catch (cause) {
      timeline.longTaskSupport = `unavailable: ${cause instanceof Error ? cause.message : String(cause)}`
      observer?.disconnect()
    }
  } else {
    timeline.longTaskSupport = 'unsupported'
  }
  return { dispose }
}
