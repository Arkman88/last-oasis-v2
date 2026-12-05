import { type PointLight, type SpotLight } from 'three'

import { type MapLight } from './MapLight'

type Input = { light: PointLight | SpotLight; definition: MapLight; shadowMapSize: number }

export const applyLightDefinition = ({ light, definition, shadowMapSize }: Input) => {
  const { color, distance, position, rotation } = definition
  const [x = 0, y = 0, z = 0] = position
  const [rx = 0, ry = 0, rz = 0] = rotation

  light.position.set(x, y, z)
  light.rotation.set(rx, ry, rz)
  light.color.set(color)
  light.distance = distance
  light.shadow.mapSize.set(shadowMapSize, shadowMapSize)
  light.shadow.normalBias = 0.02
  light.shadow.camera.near = Math.min(0.05, distance / 100)
  light.shadow.camera.far = distance
  light.shadow.camera.updateProjectionMatrix()
  if ('isSpotLight' in light && definition.type === 'spot') {
    light.angle = definition.angle
    light.penumbra = definition.penumbra
    light.target.position.set(0, -1, 0).applyEuler(light.rotation).add(light.position)
  }
}
