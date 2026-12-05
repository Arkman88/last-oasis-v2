import { ItemInspector } from './ItemInspector'
import { InteractionInspector } from './InteractionInspector'
import { useState } from 'react'

import { type EditorDocument } from './createEditorDocument'
import { type EditableObject, type ObjectTransform } from './editorTypes'
import { TRANSFORM_FIELDS } from './transformFields'

type Input = { object: EditableObject; document: EditorDocument }

export const TransformInspector = ({ object, document }: Input) => {
  const [message, setMessage] = useState('')
  const transform: ObjectTransform = {
    position: object.position, rotation: object.rotation ?? [0, 0, 0], scale: object.scale ?? [1, 1, 1],
  }

  return <>
    <p className="object-id">{object.id}</p>
    {'assetId' in object && <p>{object.assetId}</p>}
    {TRANSFORM_FIELDS.map(({ key, label, step, displayFactor }) => <fieldset key={key}>
      <legend>{label}</legend>
      <div className="transform-fields">
        {['X', 'Y', 'Z'].map((axis, index) => <label key={`${object.id}-${key}-${axis}-${transform[key][index]}`}>
          {axis}
          <input type="number" step={step} defaultValue={(transform[key][index] ?? 0) * displayFactor}
            aria-label={`${label} ${axis}`} onBlur={({ currentTarget }) => {
              const number = currentTarget.valueAsNumber / displayFactor
              const valid = Number.isFinite(number) && (key !== 'scale' || Math.abs(number) > 0)
              const values = [...transform[key]]
              const changed = currentTarget.valueAsNumber !== (transform[key][index] ?? 0) * displayFactor

              if (valid) {
                if (changed) {
                  values[index] = number
                  document.setTransform(object.id, { ...transform, [key]: values })
                }
                setMessage('')
              } else {
                currentTarget.value = String((transform[key][index] ?? 0) * displayFactor)
                setMessage('Введите конечное число; масштаб должен быть ненулевым.')
              }
            }} onKeyDown={event => {
              if (event.key === 'Enter') {
                event.currentTarget.blur()
              }
            }} />
        </label>)}
      </div>
    </fieldset>)}
    {'assetId' in object && <ItemInspector object={object} document={document} />}
    <InteractionInspector object={object} document={document} />
    {message.length > 0 && <p role="alert">{message}</p>}
    <p className="editor-note">Поля применяются по Enter или при потере фокуса. Размеры и параметры коллизий сохраняются в документе.</p>
  </>
}
