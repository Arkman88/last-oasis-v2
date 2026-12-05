import { AnimationMixer, Bone, Group, LoopOnce, Mesh, type AnimationAction, type Object3D } from 'three'

import { type AssetManager } from '../assets/AssetManager'
import { type AssetLease } from '../assets/assetTypes'
import { type CharacterDefinition, type CharacterState } from './CharacterDefinition'
import { createInPlaceClip } from './createInPlaceClip'

type Input = { assets: AssetManager; definition: CharacterDefinition; fallback: Object3D }

export class CharacterVisual {
  readonly root = new Group()
  private readonly definition: CharacterDefinition
  private readonly fallback: Object3D
  private lease: AssetLease | undefined
  private mixer: AnimationMixer | undefined
  private model: Object3D | undefined
  private readonly actions = new Map<CharacterState, AnimationAction>()
  private state: CharacterState = 'idle'
  private active: AnimationAction | undefined
  private bones = 0
  private clips = 0
  private error: string | null = null
  private disposed = false
  private groundOffsetMeters = 0

  constructor({ assets, definition, fallback }: Input) {
    this.definition = definition
    this.fallback = fallback
    this.root.add(fallback)
    try {
      this.lease = assets.acquire(definition.assetId)
      void this.lease.ready.then(({ object, animations }) => {
        if (this.disposed === false) {
          const { scale, orientationRadians, visualOffsetMeters, rootMotion } = definition
          const mixer = new AnimationMixer(object)

          this.model = object
          this.mixer = mixer
          this.clips = animations.length
          object.scale.multiplyScalar(scale)
          object.rotation.set(orientationRadians.x, orientationRadians.y, orientationRadians.z)
          object.position.set(visualOffsetMeters.x, visualOffsetMeters.y, visualOffsetMeters.z)
          object.traverse(node => {
            if (node instanceof Bone) {
              this.bones += 1
            }
            if (node instanceof Mesh) {
              node.castShadow = true
              node.receiveShadow = true
              // Animated limbs can leave the loader's cached bind-pose bounds.
              node.frustumCulled = false
            }
          })
          for (const state of Object.keys(definition.animations) as CharacterState[]) {
            const { clip } = definition.animations[state]
            const source = animations.find(animation => animation.name === clip)

            if (source !== undefined) {
              const action = mixer.clipAction(createInPlaceClip({ clip: source, object, rootMotion }))

              if (state === 'jump' || state === 'death') {
                action.setLoop(LoopOnce, 1)
                action.clampWhenFinished = true
              }
              this.actions.set(state, action)
            } else {
              throw new Error(`Missing character clip: ${clip}`)
            }
          }
          this.groundOffsetMeters = definition.animations[this.state].groundOffsetMeters
          this.root.add(object)
          fallback.visible = false
          this.update(0, this.state, 0)
        }
      }).catch((cause: unknown) => this.fail(cause))
    } catch (cause) {
      this.fail(cause)
    }
  }

  private clearModel() {
    this.mixer?.stopAllAction()
    if (this.model !== undefined) {
      this.mixer?.uncacheRoot(this.model)
    }
    this.actions.clear()
    this.active = undefined
    this.mixer = undefined
    this.model = undefined
    this.lease?.release()
    this.lease = undefined
  }

  private fail(cause: unknown) {
    if (this.disposed === false) {
      this.error = cause instanceof Error ? cause.message : String(cause)
      this.clearModel()
      this.fallback.visible = true
    }
  }

  update(deltaSeconds: number, state: CharacterState, speedMetersPerSecond: number) {
    const action = this.actions.get(state)

    this.state = state
    if (action !== undefined) {
      const { playbackSpeed, referenceSpeedMetersPerSecond, groundOffsetMeters } = this.definition.animations[state]
      const rate = referenceSpeedMetersPerSecond === undefined ? playbackSpeed
        : playbackSpeed * speedMetersPerSecond / referenceSpeedMetersPerSecond

      if (this.active !== action) {
        action.reset().setEffectiveWeight(1).play()
        if (this.active !== undefined) {
          action.crossFadeFrom(this.active, this.definition.transitionSeconds, false)
        }
        this.active = action
      }
      action.setEffectiveTimeScale(rate)
      this.groundOffsetMeters += (groundOffsetMeters - this.groundOffsetMeters)
        * (this.definition.transitionSeconds > 0 ? Math.min(1, deltaSeconds / this.definition.transitionSeconds) : 1)
    }
    // Outgoing locomotion actions must follow actual speed throughout the fade too.
    for (const [key, outgoing] of this.actions) {
      const { playbackSpeed, referenceSpeedMetersPerSecond } = this.definition.animations[key]

      if (outgoing !== action && referenceSpeedMetersPerSecond !== undefined) {
        outgoing.setEffectiveTimeScale(playbackSpeed * speedMetersPerSecond / referenceSpeedMetersPerSecond)
      }
    }
    this.mixer?.update(deltaSeconds)
    if (this.model !== undefined) {
      this.model.position.y = this.definition.visualOffsetMeters.y + this.groundOffsetMeters
    }
  }

  getDiagnostics() {
    return {
      assetId: this.definition.assetId,
      state: this.state,
      activeClip: this.active?.getClip().name ?? null,
      boneCount: this.bones,
      clipCount: this.clips,
      playbackSpeed: this.active?.getEffectiveTimeScale() ?? 0,
      fallback: this.fallback.visible,
      error: this.error,
    }
  }

  dispose() {
    this.disposed = true
    this.clearModel()
    this.root.removeFromParent()
    this.root.clear()
  }
}
