import { type createThirdPersonCamera } from './createThirdPersonCamera'

type Input = { canvas: HTMLCanvasElement; camera: ReturnType<typeof createThirdPersonCamera>; isEnabled: () => boolean }

export const createCameraInput = ({ canvas, camera, isEnabled }: Input) => {
  const release = () => {
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock()
    }
  }
  const onPointerDown = ({ button }: PointerEvent) => {
    if (isEnabled() && button === 0 && document.pointerLockElement !== canvas) {
      canvas.focus({ preventScroll: true })
      void canvas.requestPointerLock().catch(() => {
        // Escape or a browser denial leaves the pointer free; click to retry.
      })
    }
  }
  const onMouseMove = ({ movementX, movementY }: MouseEvent) => {
    if (isEnabled() && document.pointerLockElement === canvas && document.activeElement === canvas) {
      camera.rotate(movementX, movementY)
    }
  }
  const onFocus = ({ target }: FocusEvent) => {
    if (target !== canvas) {
      release()
    }
  }
  const onVisibility = () => {
    if (document.hidden) {
      release()
    }
  }
  const dispose = () => {
    release()
    window.removeEventListener('blur', release)
    canvas.removeEventListener('pointerdown', onPointerDown)
    document.removeEventListener('mousemove', onMouseMove)
    document.removeEventListener('focusin', onFocus)
    document.removeEventListener('visibilitychange', onVisibility)
  }

  window.addEventListener('blur', release)
  canvas.addEventListener('pointerdown', onPointerDown)
  document.addEventListener('mousemove', onMouseMove)
  document.addEventListener('focusin', onFocus)
  document.addEventListener('visibilitychange', onVisibility)
  return { dispose }
}
