import { Box3, Group, Mesh, Vector3, type Object3D } from 'three'

import { type FrameStutterDiagnostics, type FinishSpan } from '../diagnostics/FrameStutterDiagnostics'
import { type AssetManager } from '../assets/AssetManager'
import { type AssetLease } from '../assets/assetTypes'
import { type InteractionDefinition } from '../interaction/interactionTypes'
import { type ItemPlacement } from '../items/itemTypes'
import { type MapModel } from './MapModel'

type Input = {
  timeline: FrameStutterDiagnostics
  mapId: string | undefined
  roomId: string | undefined
  registerInteraction: (instanceId: string, definition: InteractionDefinition | undefined, object: Object3D, item?: ItemPlacement) => () => void
  models: readonly MapModel[]
  assets: AssetManager
  root: Group
  colliders: Box3[]
  onError: (message: string) => void
  objects: Map<string, Object3D>
}

export const createMapModels = ({ models, assets, registerInteraction, root, colliders, onError, objects, timeline, mapId, roomId }: Input) => {
  const leases: AssetLease[] = []
  const unregisterInteractions: (() => void)[] = []
  const modelSpans: FinishSpan[] = []
  const pending: Promise<void>[] = []
  const placements: Group[] = []
  const boundsList: Box3[] = []
  const ids = new Set<string>()
  const ready = Promise.resolve().then(() => Promise.all(pending)).then(() => undefined)
  let disposed = false
  const dispose = () => {
    disposed = true
    for (const unregister of unregisterInteractions) {
      unregister()
    }
    unregisterInteractions.length = 0
    for (const finish of modelSpans) {
      finish('cancelled')
    }
    for (const lease of leases) {
      lease.release()
    }
    for (const placement of placements) {
      objects.delete(placement.name)
      placement.removeFromParent()
    }
    for (const bounds of boundsList) {
      const index = colliders.indexOf(bounds)

      if (index >= 0) {
        colliders.splice(index, 1)
      }
    }
    modelSpans.length = 0
    leases.length = 0
    placements.length = 0
    boundsList.length = 0
  }

  // Observe rejection immediately; the owning room also awaits readiness.
  void ready.catch(() => undefined)
  for (const { id } of models) {
    if (ids.has(id)) {
      throw new Error(`Duplicate map instance ID: ${id}`)
    }
    ids.add(id)
  }
  try {
    for (const { id, assetId, position, rotation, scale, collider, interaction, item } of models) {
      const placement = new Group()
      const [x = 0, y = 0, z = 0] = position
      const [rx = 0, ry = 0, rz = 0] = rotation
      const [sx = 1, sy = 1, sz = 1] = scale
      const finishModelLoad = timeline.startSpan('model-load', { mapId, roomId, entityId: id, assetId })
      const lease = assets.acquire(assetId)

      modelSpans.push(finishModelLoad)
      leases.push(lease)
      placements.push(placement)
      pending.push(lease.ready.then(({ object }) => {
        if (disposed === false) {
          const attachStarted = performance.now()

          object.traverse(node => {
            if (node instanceof Mesh) {
              node.castShadow = true
              node.receiveShadow = true
            }
          })
          placement.add(object)
          unregisterInteractions.push(registerInteraction(id, interaction, placement, item))
          timeline.recordMeasure('model-attach', attachStarted, { mapId, roomId, entityId: id, assetId })
          finishModelLoad()
        }
      }).catch((cause: unknown) => {
        finishModelLoad(disposed ? 'cancelled' : 'error')
        lease.release()
        if (disposed === false) {
          const message = cause instanceof Error ? cause.message : String(cause)

          onError(`Asset ${assetId} (${id}): ${message}`)
          throw cause
        }
      }))
      objects.set(id, placement)
      placement.name = id
      placement.userData.instanceId = id
      placement.userData.assetId = assetId
      placement.position.set(x, y, z)
      placement.rotation.set(rx, ry, rz)
      placement.scale.set(sx, sy, sz)
      placement.updateMatrix()
      if (collider !== undefined) {
        const { center, size } = collider
        const [cx = 0, cy = 0, cz = 0] = center
        const [width = 0, height = 0, depth = 0] = size
        const colliderStarted = performance.now()
        const bounds = new Box3().setFromCenterAndSize(new Vector3(cx, cy, cz), new Vector3(width, height, depth))

        // Conservative world AABB uses exactly the same transform as the visual.
        bounds.applyMatrix4(placement.matrix)
        colliders.push(bounds)
        boundsList.push(bounds)
        timeline.recordMeasure('collider-create', colliderStarted, { mapId, roomId, entityId: id, assetId })
      }

      root.add(placement)
    }
  } catch (cause) {
    dispose()
    throw cause
  }
  return { dispose, ready }
}
