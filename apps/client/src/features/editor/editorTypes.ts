import { type MapDescription } from '../environment/MapDescription'
import { type MapModel } from '../environment/MapModel'

export type EditableObject = MapModel | MapDescription['obstacles'][number]
export type ObjectTransform = { position: readonly number[]; rotation: readonly number[]; scale: readonly number[] }
export type TransformField = keyof ObjectTransform
export type EditorMode = 'translate' | 'rotate' | 'scale'
export type EditorSnapshot = {
  play: boolean
  workLight: boolean
  data: MapDescription
  selectedId: string | null
  mode: EditorMode
  snap: boolean
  wallsVisible: boolean
  topView: boolean
  ceilingsVisible: boolean
  canUndo: boolean
  canRedo: boolean
}

export type RoomDescription = MapDescription['rooms'][number]
