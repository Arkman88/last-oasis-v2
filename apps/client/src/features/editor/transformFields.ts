import { type TransformField } from './editorTypes'

// Consumed inspector metadata; component-specific fields can use the same pattern.
export type TransformFieldMetadata = {
  key: TransformField
  label: string
  step: number
  displayFactor: number
}

export const TRANSFORM_FIELDS: readonly TransformFieldMetadata[] = [
  { key: 'position', label: 'Позиция, м', step: 0.25, displayFactor: 1 },
  { key: 'rotation', label: 'Вращение, °', step: 15, displayFactor: 180 / Math.PI },
  { key: 'scale', label: 'Масштаб', step: 0.1, displayFactor: 1 },
]
