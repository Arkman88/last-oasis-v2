import { Box3, Group, Quaternion, Vector3, type Object3D } from 'three'

import { type DoorRuntime } from './doorTypes'
import { createDoorBox } from './createDoorBox'
import { getBoxAxisRadius } from './getBoxAxisRadius'
import config from './doorConfig.json'

type Input = { door: DoorRuntime }
type BoundPart = { jambClearance: boolean; leafIndex: number; local: Box3; current: Box3; candidate: Box3; swept: Box3 }

// Boxes and matrices are allocated once. Leaf strips avoid a room-sized swing AABB.
export const createDoorView = ({ door: { instance, definition, state } }: Input) => {
  const { connection: { portal }, side } = instance
  const root = new Group()
  const rotation = new Quaternion()
  const leaves = definition.leaves.map((definition, leafIndex) => {
    const { closedPosition, collider: { center, size }, axis } = definition
    const pivot = new Group()
    const parts: BoundPart[] = []
    const width = size[0] ?? 0
    const count = config.colliderSlices
    const localAxis = new Vector3().fromArray(axis).normalize()

    pivot.position.fromArray(closedPosition)
    for (let index = 0; index < count; index += 1) {
      const local = createDoorBox({ center: [(center[0] ?? 0) - width / 2 + width * (index + 0.5) / count, center[1] ?? 0, center[2] ?? 0], size: [width / count, size[1] ?? 0, size[2] ?? 0] })

      parts.push({ jambClearance: getBoxAxisRadius({ bounds: local, axis: localAxis }) <= definition.jambClearanceMeters, leafIndex, local, current: new Box3(), candidate: new Box3(), swept: new Box3() })
    }
    root.add(pivot)
    return { definition, pivot, axis: localAxis, parts, node: undefined as Object3D | undefined }
  })
  const frames = definition.frame.map(createDoorBox)
  const parts = leaves.flatMap(({ parts }) => parts)
  const colliders = [...frames, ...parts.map(({ current }) => current)]
  const motionMetersPerProgress = Math.max(...leaves.map(({ definition: { motion, travel, collider }, axis }) => motion === 'rotate'
    ? travel * getBoxAxisRadius({ bounds: createDoorBox(collider), axis }) : travel))
  const setPose = (progress: number) => {
    for (const { definition: { motion, closedPosition, travel, direction }, pivot, axis } of leaves) {
      const amount = progress * travel * direction * instance.direction

      pivot.position.fromArray(closedPosition)
      pivot.quaternion.identity()
      if (motion === 'rotate') {
        rotation.setFromAxisAngle(axis, amount)
        pivot.quaternion.copy(rotation)
      } else {
        pivot.position.addScaledVector(axis, amount)
      }
      pivot.updateMatrix()
      pivot.matrixWorld.multiplyMatrices(root.matrixWorld, pivot.matrix)
    }
    for (const { pivot, parts } of leaves) {
      for (const { local, candidate } of parts) {
        candidate.copy(local).applyMatrix4(pivot.matrixWorld)
      }
    }
  }
  const commit = (progress: number) => {
    setPose(progress)
    for (const { node, pivot } of leaves) {
      if (node !== undefined) {
        node.position.copy(pivot.position)
        node.quaternion.copy(pivot.quaternion)
      }
    }
    for (const { current, candidate } of parts) {
      current.copy(candidate)
    }
  }
  let attached: Object3D | undefined
  const detach = () => {
    attached?.removeFromParent()
    attached = undefined
    for (const leaf of leaves) {
      leaf.node = undefined
    }
  }
  const attach = (object: Object3D) => {
    object.updateMatrixWorld(true)
    for (const leaf of leaves) {
      const { definition: { nodeName, closedPosition } } = leaf
      // GLTFLoader sanitizes spaces/dots in names; the moving pivots use safe names.
      const node = object.getObjectByName(nodeName)
      const expected = new Vector3().fromArray(closedPosition)

      if (node !== undefined && node.position.distanceTo(expected) < config.transformTolerance && node.quaternion.angleTo(new Quaternion()) < config.transformTolerance
        && node.scale.distanceTo(new Vector3(1, 1, 1)) < config.transformTolerance && node.parent?.parent === object) {
        leaf.node = node
      } else {
        throw new Error(`Несовместимый узел двери: ${nodeName}`)
      }
    }
    attached = object
    root.add(object)
    commit(state.progress)
  }

  root.name = instance.id
  root.userData.instanceId = instance.id
  root.position.set(portal.axis === 'x' ? portal.coordinate : (portal.start + portal.end) / 2, 0,
    portal.axis === 'z' ? portal.coordinate : (portal.start + portal.end) / 2)
  root.rotation.y = (portal.axis === 'x' ? Math.PI / 2 : 0) + (side === -1 ? Math.PI : 0)
  root.updateMatrixWorld(true)
  for (const frame of frames) {
    frame.applyMatrix4(root.matrixWorld)
  }
  commit(state.progress)
  return { root, colliders, motionMetersPerProgress, parts, attach, detach, commit, setPose }
}
