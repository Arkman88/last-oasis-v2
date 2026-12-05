import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'

import { DoorInspector } from './DoorInspector'
import manifest from '../../../../../assets/manifest.json'
import { type EditorDocument } from './createEditorDocument'
import { getEditableObject } from './getEditableObject'
import { parseMapDocument } from './parseMapDocument'
import { LightInspector } from './LightInspector'
import { RoomInspector } from './RoomInspector'
import { SpawnInspector } from './SpawnInspector'
import { getMapWarnings } from './getMapWarnings'
import { TransformInspector } from './TransformInspector'
import { type EditorMode } from './editorTypes'

type Input = { editor: EditorDocument; children: ReactNode }
const MODES: readonly { mode: EditorMode; label: string }[] = [
  { mode: 'translate', label: 'Перемещение (W)' },
  { mode: 'rotate', label: 'Вращение (E)' },
  { mode: 'scale', label: 'Масштаб (R)' },
]

export const EditorUI = ({ editor, children }: Input) => {
  const snapshot = useSyncExternalStore(editor.subscribe, editor.getSnapshot)
  const { data, selectedId, snap, ceilingsVisible, wallsVisible, topView, canUndo, canRedo, play, workLight } = snapshot
  const object = getEditableObject({ data, id: selectedId })
  const light = data.lights?.find(({ id }) => id === selectedId)
  const room = data.rooms.find(({ id }) => id === selectedId)
  const warnings = useMemo(() => getMapWarnings(data), [data.rooms, data.spawn])
  const urls = useRef(new Set<string>())
  const [message, setMessage] = useState('')
  const importGeneration = useRef(0)
  const exportMap = () => {
    const blob = new Blob([JSON.stringify(editor.getSnapshot().data, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    urls.current.add(url)
    link.href = url
    link.download = 'last-oasis-map.json'
    link.click()
    window.setTimeout(() => {
      URL.revokeObjectURL(url)
      urls.current.delete(url)
    }, 1000)
  }

  useEffect(() => {
    const { current } = urls

    return () => {
      importGeneration.current += 1
      for (const url of current) {
        URL.revokeObjectURL(url)
      }
      current.clear()
    }
  }, [])

  return <div className="editor-layout">
    <header className="editor-toolbar">
      <strong>Last Oasis · Редактор</strong>
      <button aria-pressed={play} onClick={() => editor.setPlay(play === false)}>{play ? 'Вернуться в Edit' : 'Play'}</button>
      <span className="editor-actions" inert={play}>
        <label><input type="checkbox" checked={workLight} onChange={({ currentTarget }) => editor.setWorkLight(currentTarget.checked)} /> Рабочее освещение</label>
        <button onClick={() => editor.addLight('point')}>+ Point</button>
        <button onClick={() => editor.addLight('spot')}>+ Spot</button>
        {MODES.map(({ mode, label }) => <button key={mode} aria-pressed={snapshot.mode === mode} onClick={() => editor.setMode(mode)}>{label}</button>)}
        <label><input type="checkbox" checked={snap} onChange={({ currentTarget }) => editor.setSnap(currentTarget.checked)} /> Привязка 0,25 м / 15°</label>
        <label><input type="checkbox" checked={ceilingsVisible} onChange={({ currentTarget }) => editor.setCeilingsVisible(currentTarget.checked)} /> Потолки</label>
        <label><input type="checkbox" checked={wallsVisible} onChange={({ currentTarget }) => editor.setWallsVisible(currentTarget.checked)} /> Стены</label>
        <label><input type="checkbox" checked={topView} onChange={({ currentTarget }) => editor.setTopView(currentTarget.checked)} /> Вид сверху</label>
        <button onClick={() => editor.addRoom(false)}>+ Помещение</button>
        <button onClick={() => editor.addRoom(true)}>+ Коридор</button>
        <button disabled={canUndo === false} onClick={editor.undo}>Отменить</button>
        <button disabled={canRedo === false} onClick={editor.redo}>Повторить</button>
        <button disabled={object === undefined && room === undefined && light === undefined} onClick={editor.duplicate}>Дублировать</button>
        <button disabled={object === undefined && room === undefined && light === undefined} onClick={editor.remove}>Удалить</button>
        <label className="import-button">Импорт JSON<input type="file" accept=".json,application/json" onChange={async ({ currentTarget }) => {
          const file = currentTarget.files?.[0]
          const generation = ++importGeneration.current

          currentTarget.value = ''
          if (file !== undefined) {
            try {
              const text = await file.text()
              const data = parseMapDocument({ text, assetIds: new Set(manifest.map(({ assetId }) => assetId)) })

              if (generation === importGeneration.current && editor.getSnapshot().play === false) {
                editor.replace(data)
                setMessage('Карта импортирована. Исходный файл не изменён.')
              }
            } catch (cause) {
              if (generation === importGeneration.current) {
                setMessage(cause instanceof Error ? cause.message : String(cause))
              }
            }
          }
        }} /></label>
        <button onClick={exportMap}>Экспорт JSON</button>
      </span>
    </header>
    <aside inert={play} className="editor-tree" aria-label="Дерево и каталог">
      <h2>Объекты</h2>
      <details open><summary>Модели ({data.models?.length ?? 0})</summary>
        <ul>{data.models?.map(({ id, assetId }) => <li key={id}><button aria-pressed={id === selectedId} onClick={() => editor.select(id)} title={id}>{assetId} · {id.slice(-8)}</button></li>)}</ul>
      </details>
      <details open><summary>Препятствия ({data.obstacles.length})</summary>
        <ul>{data.obstacles.map(({ id }) => <li key={id}><button aria-pressed={id === selectedId} onClick={() => editor.select(id)}>{id}</button></li>)}</ul>
      </details>
      <details open><summary>Помещения ({data.rooms.length})</summary><ul>{data.rooms.map(({ id }) => <li key={id}><button aria-pressed={id === selectedId} onClick={() => editor.select(id)}>{id}</button></li>)}</ul></details>
      <details open><summary>Свет ({data.lights?.length ?? 0})</summary><ul>{data.lights?.map(({ id, type, enabled }) => <li key={id}><button aria-pressed={id === selectedId} onClick={() => editor.select(id)}>{type} · {id} {enabled ? '' : '· выкл.'}</button></li>)}</ul></details>
      <h2>Каталог ассетов</h2>
      <p className="editor-note">Нажатие добавляет модель у spawn. Каталог не загружает превью.</p>
      <ul>{manifest.map(({ assetId, category }) => <li key={assetId}><button onClick={() => editor.addModel(assetId)}>+ {assetId}<small>{category}</small></button></li>)}</ul>
    </aside>
    <section className="editor-viewport" aria-label="3D viewport">
      {children}
      <p className="help">{play ? 'Play · Щелчок — захват мыши · WASD · Shift — бег · E — действие · Tab — инвентарь · 1–8 / колесо — Hotbar · G — выбросить · ЛКМ — использовать · Esc — курсор · F8 — диагностика' : 'Edit · ЛКМ — выбор / вращение камеры · Колесо — приближение · ПКМ — панорама · F8 — диагностика'}</p>
    </section>
    <aside inert={play} className="editor-inspector" aria-label="Свойства объекта">
      <h2>Свойства</h2>
      {light !== undefined ? <LightInspector key={light.id} light={light} document={editor} /> : room !== undefined ? <RoomInspector key={room.id} room={room} document={editor} /> : object === undefined ? <p>Выберите свет, помещение, модель или препятствие.</p> : <TransformInspector key={object.id} object={object} document={editor} />}
      <DoorInspector document={editor} />
      <SpawnInspector document={editor} />
      {warnings.length > 0 && <details open><summary>Предупреждения ({warnings.length})</summary><p className="editor-note">Эвристика, без точного алгоритма проверки проходимости.</p><ul>{warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul></details>}
      {message.length > 0 && <p className="editor-message" role="status">{message}</p>}
    </aside>
  </div>
}
