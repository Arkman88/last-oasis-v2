import { useState } from 'react'

import { buildRoomGraph } from '../rooms/buildRoomGraph'
import config from '../doors/doorConfig.json'
import doorDefinitions from '../doors/doorDefinitions.json'
import { type DoorInstance } from '../doors/doorTypes'
import { type EditorDocument } from './createEditorDocument'

type Input = { document: EditorDocument }

export const DoorInspector = ({ document }: Input) => {
  const { data, selectedId } = document.getSnapshot()
  const definitions = data.doorDefinitions ?? doorDefinitions
  const connections = buildRoomGraph(data)
  const selected = data.doors?.find(({ id }) => id === selectedId)
  const [connectionIndex, setConnectionIndex] = useState(0)
  const [definitionId, setDefinitionId] = useState(definitions[0]?.id ?? '')
  const [partnerId, setPartnerId] = useState('')
  const [delay, setDelay] = useState(1)
  const [message, setMessage] = useState('')
  const connection = connections[connectionIndex]
  const definition = definitions.find(({ id }) => id === definitionId)
  const compatible = definition !== undefined && connection !== undefined
    && Math.abs(connection.portal.end - connection.portal.start - definition.openingWidthMeters) <= config.openingToleranceMeters
    && Math.abs(connection.portal.height - definition.openingHeightMeters) <= config.openingToleranceMeters
  const airlock = data.airlocks?.find(({ doorIds }) => selected !== undefined && doorIds.includes(selected.id))
  const apply = (action: () => void) => {
    try {
      action()
      setMessage('')
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : String(cause))
    }
  }
  const setDoor = (door: DoorInstance) => apply(() => document.setDoor(door))

  return <fieldset><legend>Двери и шлюзы</legend>
    <label>Существующий проём<select value={connectionIndex} onChange={({ currentTarget }) => setConnectionIndex(Number(currentTarget.value))}>
      {connections.map(({ fromRoomId, toRoomId, portal }, index) => <option key={index} value={index}>{fromRoomId} ↔ {toRoomId} · {(portal.end - portal.start).toFixed(2)} × {portal.height.toFixed(2)} м</option>)}
    </select></label>
    <label>Тип двери<select value={definitionId} onChange={({ currentTarget }) => setDefinitionId(currentTarget.value)}>
      {definitions.map(({ id, name, openingWidthMeters, openingHeightMeters }) => <option key={id} value={id}>{name} · {openingWidthMeters} × {openingHeightMeters} м</option>)}
    </select></label>
    <p className="editor-note">{compatible ? 'Размеры совместимы. Масштаб 1:1.' : 'Несовместимые размеры. Измените проём; дверь не масштабируется.'}</p>
    <button disabled={compatible === false} onClick={() => {
      if (connection !== undefined) {
        const existing = data.doors?.find(door => JSON.stringify(door.connection) === JSON.stringify(connection))

        setDoor({ id: existing?.id ?? crypto.randomUUID(), definitionId, connection, side: existing?.side ?? 1, direction: existing?.direction ?? 1,
          initial: existing?.initial ?? { open: false, locked: false, powered: true, fault: false } })
      }
    }}>Назначить выбранному проёму</button>
    <ul>{data.doors?.map(({ id, definitionId }) => <li key={id}><button onClick={() => document.select(id)} aria-pressed={id === selectedId}>{definitionId} · {id}</button></li>)}</ul>
    {selected !== undefined && <>
      <p>{selected.connection.fromRoomId} ↔ {selected.connection.toRoomId}</p>
      <label>Сторона установки<select value={selected.side} onChange={({ currentTarget }) => setDoor({ ...selected, side: currentTarget.value === '1' ? 1 : -1 })}>
        <option value="1">Лицевая</option><option value="-1">Обратная</option>
      </select></label>
      <label>Направление движения<select value={selected.direction} onChange={({ currentTarget }) => setDoor({ ...selected, direction: currentTarget.value === '1' ? 1 : -1 })}>
        <option value="1">По определению</option><option value="-1">Обратное</option>
      </select></label>
      {([{ key: 'open', label: 'Изначально открыта' }, { key: 'powered', label: 'Питание' }, { key: 'locked', label: 'Заперта' }, { key: 'fault', label: 'Неисправна' }] as const).map(({ key, label }) => <label key={key}>
        <input type="checkbox" checked={selected.initial[key]} onChange={({ currentTarget }) => setDoor({ ...selected, initial: { ...selected.initial, [key]: currentTarget.checked } })} />{label}
      </label>)}
      <button onClick={() => document.previewDoor(selected.id)}>Предпросмотр: открыть / закрыть</button>
      <button onClick={() => apply(() => document.removeDoor(selected.id))}>Удалить дверь</button>
      {airlock !== undefined ? <>
        <p>Шлюз {airlock.id} · камера {airlock.chamberRoomId}</p>
        <label>Задержка переключения, с<input type="number" min="0" step="0.1" value={airlock.switchDelaySeconds} onChange={({ currentTarget }) => apply(() => document.setAirlock({ ...airlock, switchDelaySeconds: currentTarget.valueAsNumber }))} /></label>
        <button onClick={() => apply(() => document.removeAirlock(airlock.id))}>Развязать шлюз</button>
      </> : <>
        <label>Вторая дверь<select value={partnerId} onChange={({ currentTarget }) => setPartnerId(currentTarget.value)}><option value="">Выберите дверь</option>
          {data.doors?.filter(({ id }) => id !== selected.id).map(({ id }) => <option key={id} value={id}>{id}</option>)}
        </select></label>
        <label>Задержка, с<input type="number" min="0" step="0.1" value={delay} onChange={({ currentTarget }) => setDelay(currentTarget.valueAsNumber)} /></label>
        <button onClick={() => apply(() => {
          const partner = data.doors?.find(({ id }) => id === partnerId)
          const chamberRoomId = [selected.connection.fromRoomId, selected.connection.toRoomId].find(id => partner !== undefined && [partner.connection.fromRoomId, partner.connection.toRoomId].includes(id))

          if (partner !== undefined && chamberRoomId !== undefined) {
            document.setAirlock({ id: crypto.randomUUID(), doorIds: [selected.id, partner.id], chamberRoomId, switchDelaySeconds: delay })
          } else {
            throw new Error('У дверей должно быть общее промежуточное помещение')
          }
        })}>Связать в шлюз</button>
      </>}
    </>}
    {message.length > 0 && <p role="status">{message}</p>}
  </fieldset>
}
