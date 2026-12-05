import { type Scene, type WebGLRenderer } from 'three'

import { type AssetManager } from '../assets/AssetManager'
import config from './stutterConfig.json'
import { type FrameStutterDiagnostics } from './FrameStutterDiagnostics'
import { createLongTaskObserver } from './createLongTaskObserver'
import { captureSceneSnapshot } from './captureSceneSnapshot'

type Input = { timeline: FrameStutterDiagnostics; container: HTMLElement; scene: Scene; renderer: WebGLRenderer; assets: AssetManager; getCharacterDiagnostics: () => unknown; getLightingDiagnostics: () => unknown; getRoomDiagnostics: (includeResourceAudit: boolean) => unknown; getMode: () => 'Edit' | 'Play' }
type HeapPerformance = Performance & { memory?: { usedJSHeapSize: number; totalJSHeapSize: number; jsHeapSizeLimit: number } }

export const createPerformancePanel = ({ container, scene, renderer, assets, timeline, getCharacterDiagnostics, getLightingDiagnostics, getRoomDiagnostics, getMode }: Input) => {
  const longTaskObserver = createLongTaskObserver(timeline)
  const panel = document.createElement('section')
  const output = document.createElement('pre')
  const snapshotButton = document.createElement('button')
  const urls = new Set<string>()
  let enabled = false
  let frames = 0
  let started: number | null = null
  let live = { fps: 0, frameTimeMilliseconds: 0, drawCalls: 0, triangles: 0 }
  const snapshot = (includeAudit = false) => {
    const { memory } = performance as HeapPerformance

    return {
      ...live,
      shaderPrograms: renderer.info.programs?.length ?? 0,
      stutter: timeline.snapshot(includeAudit),
      ...(includeAudit ? captureSceneSnapshot(scene) : {}),
      resourceAudit: includeAudit ? 'Included on explicit snapshot request' : 'Scene, texture, asset and room resource audits run only on Snapshot JSON',
      assets: includeAudit ? assets.getDiagnostics() : null,
      character: getCharacterDiagnostics() ?? null,
      lighting: getLightingDiagnostics() ?? null,
      rooms: getRoomDiagnostics(includeAudit) ?? null,
      mode: getMode(),
      jsHeap: memory === undefined ? null : {
        usedBytes: memory.usedJSHeapSize, totalBytes: memory.totalJSHeapSize, limitBytes: memory.jsHeapSizeLimit,
      },
      frameTiming: 'Mean interval between rendered frames; not GPU execution time',
    }
  }
  const exportSnapshot = () => {
    const diagnosticsStarted = performance.now()
    const data = snapshot(true)
    const serialized = JSON.stringify(data, null, 2)
    const blob = new Blob([serialized], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    urls.add(url)
    link.href = url
    link.download = 'last-oasis-v2-snapshot.json'
    link.click()
    output.textContent = serialized
    timeline.recordCpuTiming('diagnostics-snapshot', diagnosticsStarted)
  }
  const refresh = () => {
    const diagnosticsStarted = performance.now()

    output.textContent = JSON.stringify(snapshot(), null, 2)
    timeline.recordCpuTiming('diagnostics-refresh', diagnosticsStarted)
  }
  const resetTiming = () => {
    frames = 0
    started = null
  }
  const onVisibilityChange = () => {
    resetTiming()
    timeline.resetFrameClock()
  }
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.code === 'F8' && event.repeat === false) {
      event.preventDefault()
      enabled = enabled === false
      panel.hidden = enabled === false
      resetTiming()
      if (enabled) {
        refresh()
      }
    }
  }
  const update = (timeMilliseconds: number) => {
    const diagnosticsStarted = performance.now()

    timeline.recordFrame(timeMilliseconds)
    live.drawCalls = renderer.info.render.calls
    live.triangles = renderer.info.render.triangles
    if (started === null) {
      started = timeMilliseconds
    } else {
      const elapsed = timeMilliseconds - started

      frames += 1
      if (elapsed >= config.snapshotIntervalMilliseconds) {
        live = {
          fps: Number((frames * 1000 / elapsed).toFixed(1)),
          frameTimeMilliseconds: Number((elapsed / frames).toFixed(2)),
          drawCalls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
        }
        started = timeMilliseconds
        frames = 0
        if (enabled) {
          refresh()
        }
      }
    }
    timeline.recordCpuTiming('diagnostics-update', diagnosticsStarted)
  }
  const dispose = () => {
    longTaskObserver.dispose()
    window.removeEventListener('keydown', onKeyDown)
    document.removeEventListener('visibilitychange', onVisibilityChange)
    snapshotButton.removeEventListener('click', exportSnapshot)
    for (const url of urls) {
      URL.revokeObjectURL(url)
    }
    urls.clear()
    panel.remove()
  }

  panel.className = 'diagnostics'
  panel.hidden = true
  panel.setAttribute('aria-label', 'Диагностика F8')
  snapshotButton.textContent = 'Snapshot JSON'
  panel.append(snapshotButton, output)
  container.append(panel)
  snapshotButton.addEventListener('click', exportSnapshot)
  window.addEventListener('keydown', onKeyDown)
  document.addEventListener('visibilitychange', onVisibilityChange)
  return { update, dispose, isOpen: () => enabled }
}
