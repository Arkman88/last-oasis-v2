import { useState } from 'react'

import config from '../lighting/lightingConfig.json'
import { type MapLight } from '../lighting/MapLight'
import { type EditorDocument } from './createEditorDocument'

type Input = { light: MapLight; document: EditorDocument }
const NUMBERS = [
  { key: 'intensity', label: 'Интенсивность (кд)', min: 0, max: undefined, step: 1 },
  { key: 'distance', label: 'Дальность (м)', min: 0.05, max: undefined, step: 0.25 },
  { key: 'angle', label: 'Полуугол (рад)', min: 0.01, max: 1.57, step: 0.05 },
  { key: 'penumbra', label: 'Мягкость края', min: 0, max: 1, step: 0.05 },
] as const

export const LightInspector = ({ light, document }: Input) => {
  const [message, setMessage] = useState('')
  const apply = (next: MapLight) => {
    try {
      document.setLight(next)
      setMessage('')
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : String(cause))
    }
  }

  return <>
    <p className="object-id">{light.id}</p>
    <label className="room-field">Тип<select value={light.type} onChange={({ currentTarget: { value } }) => {
      const { id, position, rotation, color, intensity, distance, enabled, castShadow } = light
      const common = { id, position, rotation, color, intensity, distance, enabled, castShadow }

      apply(value === 'spot' ? { ...common, type: 'spot', angle: config.defaultAngle, penumbra: config.defaultPenumbra } : { ...common, type: 'point' })
    }}><option value="point">Point</option><option value="spot">Spot</option></select></label>
    {(['position', 'rotation'] as const).map(key => <fieldset key={key}>
      <legend>{key === 'position' ? 'Положение · метры' : 'Вращение XYZ · радианы'}</legend>
      <div className="transform-fields">{['X', 'Y', 'Z'].map((axis, index) => <label key={`${key}-${axis}-${light[key][index]}`}>
        {axis}<input type="number" step="0.05" defaultValue={light[key][index] ?? 0} onBlur={({ currentTarget }) => {
          const values = [...light[key]]

          values[index] = currentTarget.valueAsNumber
          apply({ ...light, [key]: values })
          currentTarget.value = String(light[key][index] ?? 0)
        }} onKeyDown={({ key, currentTarget }) => {
          if (key === 'Enter') {
            currentTarget.blur()
          }
        }} />
      </label>)}</div>
    </fieldset>)}
    <label className="room-field">Цвет<input type="color" value={light.color} onChange={({ currentTarget: { value } }) => apply({ ...light, color: value })} /></label>
    {NUMBERS.map(({ key, label, min, max, step }) => {
      const value = key === 'angle' || key === 'penumbra' ? (light.type === 'spot' ? light[key] : undefined) : light[key]

      return value === undefined ? null : <label className="room-field" key={`${key}-${value}`}>
        {label}<input type="number" min={min} max={max} step={step} defaultValue={value} onBlur={({ currentTarget }) => {
          apply({ ...light, [key]: currentTarget.valueAsNumber })
          currentTarget.value = String(value)
        }} onKeyDown={({ key, currentTarget }) => {
          if (key === 'Enter') {
            currentTarget.blur()
          }
        }} />
      </label>
    })}
    {(['enabled', 'castShadow'] as const).map(key => <label className="room-field" key={key}>
      {key === 'enabled' ? 'Включён' : 'Запрашивать тени'}<input type="checkbox" checked={light[key]} onChange={({ currentTarget: { checked } }) => apply({ ...light, [key]: checked })} />
    </label>)}
    <p className="editor-note">Направление Spot: локальная ось −Y. Тени ограничены общим бюджетом.</p>
    {message.length > 0 && <p role="alert">{message}</p>}
  </>
}
