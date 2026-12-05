import { useState } from 'react'

import { type EditorDocument } from './createEditorDocument'
import { type EditableObject } from './editorTypes'
import { type InteractionActionDefinition } from '../interaction/interactionTypes'

type Input = { object: EditableObject; document: EditorDocument }

export const InteractionInspector = ({ object: { id, interaction }, document }: Input) => {
  const [error, setError] = useState('')
  const updateAction = (index: number, patch: Partial<InteractionActionDefinition>) => {
    if (interaction !== undefined) {
      try {
        document.setInteraction(id, { ...interaction, actions: interaction.actions.map((action, current) => current === index ? { ...action, ...patch } : action) })
        setError('')
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : String(cause))
      }
    }
  }

  return <fieldset className="interaction-inspector">
    <legend>Взаимодействие</legend>
    <label><input type="checkbox" checked={interaction !== undefined} onChange={({ currentTarget }) => {
      document.setInteraction(id, currentTarget.checked ? {
        name: id, distanceMeters: 2.5,
        actions: [{ id: 'inspect', label: 'Осмотреть', handler: 'inspect', enabled: true, unavailableReason: 'Недоступно', message: 'Объект осмотрен.' }],
      } : undefined)
    }} /> Интерактивный объект</label>
    {interaction !== undefined && <>
      <label>Название<input key={`${id}-name-${interaction.name}`} defaultValue={interaction.name} onBlur={({ currentTarget }) => {
        if (currentTarget.value.trim().length > 0) {
          document.setInteraction(id, { ...interaction, name: currentTarget.value })
        }
      }} /></label>
      <label>Дистанция, м<input key={`${id}-distance-${interaction.distanceMeters}`} type="number" min="0.1" step="0.1" defaultValue={interaction.distanceMeters} onBlur={({ currentTarget }) => {
        const { valueAsNumber } = currentTarget

        if (Number.isFinite(valueAsNumber) && valueAsNumber > 0) {
          document.setInteraction(id, { ...interaction, distanceMeters: valueAsNumber })
        }
      }} /></label>
      {interaction.actions.map((action, index) => <fieldset key={`${id}-${action.id}`}>
        <legend>{index === 0 ? 'E — действие' : 'Дополнительное действие'}</legend>
        {(['id', 'label', 'unavailableReason', 'message'] as const).map((field, fieldIndex) => <label key={`${field}-${action[field]}`}>
          {['ID действия', 'Название действия', 'Причина недоступности', 'Сообщение осмотра'][fieldIndex]}
          <input defaultValue={action[field]} onBlur={({ currentTarget }) => updateAction(index, { [field]: currentTarget.value })} />
        </label>)}
        <p>Обработчик: Осмотр</p>
        <label><input type="checkbox" checked={action.enabled} onChange={({ currentTarget }) => updateAction(index, { enabled: currentTarget.checked })} /> Условие доступности выполнено</label>
        <button disabled={interaction.actions.length === 1} onClick={() => document.setInteraction(id, { ...interaction, actions: interaction.actions.filter((_, current) => current !== index) })}>Удалить действие</button>
      </fieldset>)}
      <button disabled={interaction.actions.length >= 9} onClick={() => document.setInteraction(id, {
        ...interaction,
        actions: [...interaction.actions, { id: crypto.randomUUID(), label: 'Осмотреть', handler: 'inspect', enabled: true, unavailableReason: 'Недоступно', message: 'Объект осмотрен.' }],
      })}>Добавить действие</button>
    </>}
    {error.length > 0 && <p role="alert">{error}</p>}
  </fieldset>
}
