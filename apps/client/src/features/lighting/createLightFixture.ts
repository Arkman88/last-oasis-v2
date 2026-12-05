import { Group, Mesh, MeshStandardMaterial, type BoxGeometry } from 'three'

type Input = { geometry: BoxGeometry; housingMaterial: MeshStandardMaterial }

// Presentation owns its emissive material; a GLB can replace this module independently.
export const createLightFixture = ({ geometry, housingMaterial }: Input) => {
  const root = new Group()
  const housing = new Mesh(geometry, housingMaterial)
  const material = new MeshStandardMaterial({ color: '#c7c9c6', roughness: 0.6 })
  const diffuser = new Mesh(geometry, material)
  const setEnabled = (enabled: boolean, color: string) => {
    material.emissive.set(color)
    material.emissiveIntensity = enabled ? 1.8 : 0
  }
  const dispose = () => {
    material.dispose()
    root.removeFromParent()
    root.clear()
  }

  housing.scale.set(0.7, 0.12, 0.32)
  housing.position.y = 0.09
  diffuser.scale.set(0.58, 0.025, 0.24)
  diffuser.position.y = 0.015
  root.add(housing, diffuser)
  return { root, setEnabled, dispose }
}
