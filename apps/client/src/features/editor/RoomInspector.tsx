import { useState } from 'react'

import { SURFACE_MATERIALS, DEFAULT_SURFACE_MATERIALS, type SurfaceMaterialId } from '../surfaces/surfaceMaterials'
import { type EditorDocument } from './createEditorDocument'
import { type RoomDescription } from './editorTypes'

type Input = { room: RoomDescription; document: EditorDocument }
const ROOM_FIELDS = [
  { key: 'x', label: 'Положение X', min: undefined },
  { key: 'z', label: 'Положение Z', min: undefined },
  { key: 'width', label: 'Ширина', min: 0.01 },
  { key: 'depth', label: 'Длина', min: 0.01 },
  { key: 'heightMeters', label: 'Высота', min: 0.01 },
  { key: 'wallThicknessMeters', label: 'Толщина стен', min: 0.01 },
] as const
const OPENING_FIELDS = [
  { key: 'offset', label: 'Положение от центра', min: undefined },
  { key: 'width', label: 'Ширина', min: 0.01 },
  { key: 'height', label: 'Высота', min: 0.01 },
] as const

export const RoomInspector = ({ room, document }: Input) => {
  const { data } = document.getSnapshot()
  const [message, setMessage] = useState('')
  const [side, setSide] = useState('north')
  const wall = room.walls.find(wall => wall.side === side)
  const openings = wall?.openings ?? []
  const values = {
    x: room.position[0] ?? 0, z: room.position[1] ?? 0,
    width: room.size[0] ?? 0, depth: room.size[1] ?? 0,
    heightMeters: room.heightMeters ?? data.ceilingHeightMeters,
    wallThicknessMeters: room.wallThicknessMeters ?? data.wallThicknessMeters,
  }
  const apply = (next: RoomDescription) => {
    try {
      document.setRoom(next)
      setMessage('')
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : String(cause))
    }
  }
  const setOpenings = (next: typeof openings) => {
    const replacement = { side, openings: [...next].sort((a, b) => a.offset - b.offset) }

    apply({ ...room, walls: [...room.walls.filter(wall => wall.side !== side), replacement] })
  }

  return <>
    <p className="object-id">{room.id}</p>
    <fieldset><legend>Помещение · метры</legend>
      {ROOM_FIELDS.map(({ key, label, min }) => <label className="room-field" key={`${key}-${values[key]}`}>
        {label}<input type="number" step="0.05" min={min} defaultValue={values[key]} onBlur={({ currentTarget }) => {
          const number = currentTarget.valueAsNumber
          const next = { ...values, [key]: number }

          apply({ ...room, position: [next.x, next.z], size: [next.width, next.depth], heightMeters: next.heightMeters, wallThicknessMeters: next.wallThicknessMeters })
          currentTarget.value = String(values[key])
        }} onKeyDown={({ key, currentTarget }) => {
          if (key === 'Enter') {
            currentTarget.blur()
          }
        }} />
      </label>)}
    </fieldset>
    <fieldset><legend>Материалы поверхностей</legend>
      {([
        ['wallMaterialId', 'Стены'], ['floorMaterialId', 'Пол'], ['ceilingMaterialId', 'Потолок'],
      ] as const).map(([key, label]) => <label className="room-field" key={key}>
        {label}<select value={room[key] ?? ''} onChange={({ currentTarget }) => {
          const next = { ...room }
          const { value } = currentTarget

          if (value === '') {
            delete next[key]
          } else if (Object.hasOwn(SURFACE_MATERIALS, value)) {
            next[key] = value as SurfaceMaterialId
          }
          apply(next)
        }}>
          <option value="">По умолчанию · {SURFACE_MATERIALS[DEFAULT_SURFACE_MATERIALS[key]].label}</option>
          {Object.entries(SURFACE_MATERIALS).map(([id, { label }]) => <option key={id} value={id}>{label}</option>)}
        </select>
      </label>)}
    </fieldset>
    <button onClick={() => document.setSpawn({ x: values.x, y: 0, z: values.z })}>Spawn в центре помещения</button>
    <fieldset><legend>Дверные проёмы</legend>
      <label>Стена <select value={side} onChange={({ currentTarget }) => setSide(currentTarget.value)}>
        {['north', 'south', 'west', 'east'].map(side => <option key={side}>{side}</option>)}
      </select></label>
      <button onClick={() => setOpenings([...openings, { offset: 0, width: 1, height: Math.min(2, values.heightMeters) }])}>Добавить проём</button>
      {openings.map((opening, index) => <fieldset key={`${side}-${index}`}><legend>Проём {index + 1}</legend>
        {OPENING_FIELDS.map(({ key, label, min }) => <label className="room-field" key={`${key}-${opening[key]}`}>
          {label}<input type="number" step="0.05" min={min} defaultValue={opening[key]} onBlur={({ currentTarget }) => {
            const number = currentTarget.valueAsNumber

            setOpenings(openings.map((current, currentIndex) => currentIndex === index ? { ...current, [key]: number } : current))
            currentTarget.value = String(opening[key])
          }} onKeyDown={({ key, currentTarget }) => {
            if (key === 'Enter') {
              currentTarget.blur()
            }
          }} />
        </label>)}
        <button onClick={() => setOpenings(openings.filter((_, currentIndex) => currentIndex !== index))}>Удалить проём</button>
      </fieldset>)}
    </fieldset>
    {message.length > 0 && <p role="alert">{message}</p>}
  </>
}
