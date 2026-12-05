import { Raycaster, Vector2, Vector3, type Camera, type Object3D, type Intersection } from 'three'

import { type InteractionRegistry } from './InteractionRegistry'
import { type InteractionTarget } from './interactionTypes'

type Input = { root: Object3D; bindings: ReadonlyMap<Object3D, string>; registry: InteractionRegistry }
type Frame = { camera: Camera; position: Vector3 }

export const createInteractionTargeting = ({ root, bindings, registry }: Input) => {
  const raycaster = new Raycaster()
  const center = new Vector2()
  const origin = new Vector3()
  const direction = new Vector3()
  const hits: Intersection[] = []
  let target: InteractionTarget | undefined
  let distanceMeters = Infinity
  const owner = (object: Object3D) => {
    let node: Object3D | null = object

    while (node !== null) {
      const id = bindings.get(node)

      if (id !== undefined) {
        return id
      }
      node = node.parent
    }
    return undefined
  }
  const firstVisibleHit = () => {
    hits.length = 0
    raycaster.intersectObject(root, true, hits)
    return hits.find(({ object }) => {
      let node: Object3D | null = object
      let visible = true

      while (node !== null && visible) {
        visible = node.visible
        node = node.parent
      }
      return visible
    })
  }
  const update = ({ camera, position }: Frame) => {
    root.updateWorldMatrix(true, true)
    camera.updateWorldMatrix(true, false)
    raycaster.near = 0
    raycaster.far = Infinity
    raycaster.setFromCamera(center, camera)
    target = undefined
    distanceMeters = Infinity
    {
      const hit = firstVisibleHit()
      const instanceId = hit === undefined ? undefined : owner(hit.object)

      if (hit !== undefined && instanceId !== undefined) {
        // Distance is measured from the character's feet to the aimed surface.
        const candidateDistance = position.distanceTo(hit.point)
        const candidate = registry.describe(instanceId, candidateDistance)

        if (candidate !== undefined) {
          origin.copy(position)
          origin.y += 1
          direction.copy(hit.point).sub(origin)
          raycaster.far = direction.length() + 0.01
          raycaster.set(origin, direction.normalize())
          {
            const obstruction = firstVisibleHit()

            if (obstruction === undefined || owner(obstruction.object) === instanceId) {
              target = candidate
              distanceMeters = candidateDistance
            }
          }
        }
      }
    }
    hits.length = 0
    return target
  }
  const execute = (actionId: string) => target === undefined ? undefined : registry.execute(target.instanceId, actionId, distanceMeters)
  const clear = () => {
    target = undefined
    distanceMeters = Infinity
    hits.length = 0
  }

  return { update, execute, clear }
}
