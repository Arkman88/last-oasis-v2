import { PerspectiveCamera, Vector3 } from 'three'
import config from './thirdPersonConfig.json'
import { type createCameraCollision } from './createCameraCollision'

export const createThirdPersonCamera = () => {
  const camera = new PerspectiveCamera(config.fovDegrees, 1, config.nearMeters, config.farMeters)
  const anchor = new Vector3()
  const desired = new Vector3()
  const offset = new Vector3()
  const forward = new Vector3()
  let yaw = config.initialYawRadians
  let pitch = config.initialPitchRadians
  let initialized = false
  let collision: ReturnType<typeof createCameraCollision> | undefined
  const rotate = (x: number, y: number) => {
    yaw = (yaw - x * config.mouseRadiansPerPixel) % (Math.PI * 2)
    pitch = Math.max(config.minPitchRadians, Math.min(config.maxPitchRadians, pitch + y * config.mouseRadiansPerPixel))
  }
  const follow = (position: Vector3, deltaSeconds: number) => {
    const blend = 1 - Math.exp(-config.followRatePerSecond * deltaSeconds)
    let safeDistance = 0

    anchor.copy(position)
    anchor.y += config.targetHeightMeters
    offset.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(config.distanceMeters)
    offset.x += Math.cos(yaw) * config.shoulderMeters
    offset.z -= Math.sin(yaw) * config.shoulderMeters
    desired.copy(anchor).add(offset)
    if (initialized) {
      desired.lerpVectors(camera.position, desired, blend)
    }
    // Clamp AFTER smoothing, from the current player anchor. Retraction is
    // immediate; restoring distance and following remain frame-rate independent.
    safeDistance = collision?.distance(anchor, desired) ?? anchor.distanceTo(desired)
    offset.subVectors(desired, anchor).normalize().multiplyScalar(safeDistance)
    camera.position.copy(anchor).add(offset)
    camera.lookAt(anchor)
    initialized = true
  }
  const snap = (position: Vector3, headingRadians?: number) => {
    if (headingRadians !== undefined) {
      yaw = headingRadians + Math.PI
      pitch = config.initialPitchRadians
    }
    initialized = false
    follow(position, 0)
  }
  const resize = (width: number, height: number) => {
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  const setCollision = (value: ReturnType<typeof createCameraCollision>) => {
    collision = value
  }
  const movementForward = () => {
    camera.getWorldDirection(forward)
    forward.y = 0
    return forward.normalize()
  }
  const playerVisible = () => camera.position.distanceTo(anchor) >= config.hidePlayerDistanceMeters

  return { camera, rotate, follow, snap, resize, setCollision, movementForward, playerVisible }
}
