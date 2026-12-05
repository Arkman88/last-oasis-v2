import { type PointLight, type SpotLight } from 'three'

export const releaseLightShadow = ({ shadow }: PointLight | SpotLight) => {
  shadow.dispose()
  shadow.map = null
  shadow.mapPass = null
}
