import { CapsuleGeometry, Mesh, MeshStandardMaterial, Vector3 } from 'three'
import { type Box3 } from 'three'

import { type AssetManager } from '../assets/AssetManager'
import { CharacterVisual } from '../characters/CharacterVisual'
import { type CharacterDefinition } from '../characters/CharacterDefinition'

import { type MapDescription } from '../environment/MapDescription'

import { PlayerEntity } from './PlayerEntity'
import { PlayerInput } from './PlayerInput'
import { PlayerCollider } from './PlayerCollider'
import config from './playerConfig.json'

type Input = { assets: AssetManager; character: CharacterDefinition; canvas: HTMLCanvasElement; canInteract: () => boolean; colliders: Box3[]; spawn: MapDescription['spawn'] }

export const createPlayerController = ({ assets, character, canvas, canInteract, colliders, spawn: { x, y, z, headingRadians } }: Input) => {
  const entity = new PlayerEntity()
  const input = new PlayerInput(canvas, canInteract)
  const collider = new PlayerCollider(colliders)
  const geometry = new CapsuleGeometry(config.radiusMeters, config.heightMeters - 2 * config.radiusMeters, 6, 12)
  const material = new MeshStandardMaterial({ color: 0xd9b45f, roughness: 0.85 })
  const mesh = new Mesh(geometry, material)
  const visual = new CharacterVisual({ assets, definition: character, fallback: mesh })
  const position = new Vector3()
  const right = new Vector3()
  const direction = new Vector3()
  const update = (deltaSeconds: number, cameraForward: Vector3) => {
    const { keys } = input
    const horizontal = Number(keys.has('KeyD')) - Number(keys.has('KeyA'))
    const vertical = Number(keys.has('KeyW')) - Number(keys.has('KeyS'))
    const speed = keys.has('ShiftLeft') || keys.has('ShiftRight') ? config.runSpeedMetersPerSecond : config.speedMetersPerSecond
    const initialX = entity.position.x
    const initialZ = entity.position.z
    let remaining = deltaSeconds

    if (canInteract() === false) {
      input.reset()
      entity.velocity.x = 0
      entity.velocity.z = 0
      entity.speedMetersPerSecond = 0
    }
    right.set(-cameraForward.z, 0, cameraForward.x)
    direction.copy(right).multiplyScalar(horizontal).addScaledVector(cameraForward, vertical)
    if (direction.lengthSq() > 0) {
      direction.normalize()
    }
    while (remaining > 0) {
      const dt = Math.min(remaining, config.substepSeconds)
      const differenceX = direction.x * speed - entity.velocity.x
      const differenceZ = direction.z * speed - entity.velocity.z
      const difference = Math.hypot(differenceX, differenceZ)
      const fraction = difference > 0 ? Math.min(1, config.accelerationMetersPerSecondSquared * dt / difference) : 0
      const previousX = entity.position.x
      const previousZ = entity.position.z

      entity.velocity.x += differenceX * fraction
      entity.velocity.z += differenceZ * fraction
      collider.move(entity, entity.velocity.x * dt, entity.velocity.z * dt)
      entity.speedMetersPerSecond = Math.hypot(entity.position.x - previousX, entity.position.z - previousZ) / dt
      if (entity.speedMetersPerSecond > 0.001) {
        const target = Math.atan2(entity.velocity.x, entity.velocity.z)
        const angle = Math.atan2(Math.sin(target - entity.headingRadians), Math.cos(target - entity.headingRadians))

        entity.headingRadians += Math.max(-config.turnSpeedRadiansPerSecond * dt, Math.min(config.turnSpeedRadiansPerSecond * dt, angle))
      }
      remaining -= dt
    }
    position.set(entity.position.x, entity.position.y, entity.position.z)
    if (deltaSeconds > 0) {
      entity.speedMetersPerSecond = Math.hypot(entity.position.x - initialX, entity.position.z - initialZ) / deltaSeconds
    }
    visual.root.position.copy(position)
    visual.root.rotation.y = entity.headingRadians
    visual.update(deltaSeconds, entity.speedMetersPerSecond <= 0.001 ? 'idle'
      : entity.speedMetersPerSecond > config.speedMetersPerSecond + 0.001 ? 'run' : 'walk', entity.speedMetersPerSecond)
  }
  const dispose = () => {
    visual.dispose()
    input.dispose()
    geometry.dispose()
    material.dispose()
  }

  mesh.position.y = config.heightMeters / 2
  Object.assign(entity.position, { x, y, z })
  entity.headingRadians = headingRadians ?? 0
  return { consumeItemActions: () => input.consumeItemActions(), consumeInteraction: () => input.consumeInteraction(), mesh: visual.root, position, update, dispose, getDiagnostics: () => visual.getDiagnostics() }
}
