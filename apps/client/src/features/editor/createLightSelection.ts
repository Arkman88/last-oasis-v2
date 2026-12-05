import { ArrowHelper, ConeGeometry, Group, Mesh, MeshBasicMaterial, SphereGeometry, Vector3, type Object3D } from 'three'

import { type MapLight } from '../lighting/MapLight'

type Input = { definition: MapLight; object: Object3D }

export const createLightSelection = () => {
  const root = new Group()
  const sphereGeometry = new SphereGeometry(1, 24, 12)
  const coneGeometry = new ConeGeometry(1, 1, 24, 1, true)
  const material = new MeshBasicMaterial({ color: '#ffd46b', wireframe: true, depthTest: false, transparent: true, opacity: 0.35 })
  const sphere = new Mesh(sphereGeometry, material)
  const cone = new Mesh(coneGeometry, material)
  const direction = new ArrowHelper(new Vector3(0, -1, 0), new Vector3(), 1, 0xffd46b)
  const update = ({ definition, object }: Input) => {
    const { distance, type } = definition

    root.visible = true
    root.position.copy(object.position)
    root.quaternion.copy(object.quaternion)
    sphere.visible = type === 'point'
    sphere.scale.setScalar(distance)
    cone.visible = type === 'spot'
    direction.setLength(Math.min(distance, 2), 0.25, 0.12)
    if (definition.type === 'spot') {
      const radius = Math.tan(definition.angle) * distance

      cone.scale.set(radius, distance, radius)
      cone.position.y = -distance / 2
    }
  }
  const dispose = () => {
    root.removeFromParent()
    sphereGeometry.dispose()
    coneGeometry.dispose()
    material.dispose()
    direction.dispose()
    root.clear()
  }

  root.visible = false
  root.add(sphere, cone, direction)
  return { root, update, dispose }
}
