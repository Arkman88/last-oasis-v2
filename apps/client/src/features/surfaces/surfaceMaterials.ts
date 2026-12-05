import definitions from './surfaceMaterials.json'

export type SurfaceMaterialDefinition = {
  label: string
  baseColor: string
  normalMap: string
  ormTexture?: string
  roughnessMap?: string
  roughness: number
  metalness: number
  repeatMeters: number
  tint: string
  normalStrength: number
}

export const SURFACE_MATERIALS = definitions satisfies Record<string, SurfaceMaterialDefinition>

export type SurfaceMaterialId = keyof typeof SURFACE_MATERIALS
export const DEFAULT_SURFACE_MATERIALS = {
  wallMaterialId: 'concrete_wall_aged', floorMaterialId: 'concrete_floor_worn', ceilingMaterialId: 'concrete_ceiling_aged',
} as const satisfies Record<string, SurfaceMaterialId>
