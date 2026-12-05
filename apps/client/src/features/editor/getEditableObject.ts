import { type MapDescription } from '../environment/MapDescription'
import { type EditableObject } from './editorTypes'

type Input = { data: MapDescription; id: string | null }

export const getEditableObject = ({ data: { models = [], obstacles }, id }: Input): EditableObject | undefined =>
  models.find(object => object.id === id) ?? obstacles.find(object => object.id === id)
