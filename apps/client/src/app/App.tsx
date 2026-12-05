import { useEffect, useRef, useState } from 'react'

import { selectedMap } from './selectedMap'
import manifest from '../../../../assets/manifest.json'
import { parseMapDocument } from '../features/editor/parseMapDocument'
import { createEditorDocument } from '../features/editor/createEditorDocument'
import { EditorUI } from '../features/editor/EditorUI'
import { createScene } from './createScene'

export const App = () => {
  const container = useRef<HTMLDivElement>(null)
  const [error, setError] = useState('')
  const [editor] = useState(() => new URLSearchParams(window.location.search).get('editor') === '1' ? createEditorDocument(parseMapDocument({ text: JSON.stringify(selectedMap), assetIds: new Set(manifest.map(({ assetId }) => assetId)) })) : undefined)

  useEffect(() => {
    const { current } = container

    if (current !== null) {
      try {
        const scene = createScene({ container: current, onError: setError, editor })

        return scene.dispose
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Не удалось создать WebGL-сцену')
      }
    }
  }, [editor])

  return <main>
    {editor === undefined ? <div className="viewport" ref={container} /> : <EditorUI editor={editor}><div className="viewport" ref={container} /></EditorUI>}
    {editor === undefined && <p className="help">Last Oasis V2 · Щелчок — захват мыши · WASD · Shift — бег · E — действие · Tab — инвентарь · 1–8 / колесо — Hotbar · G — выбросить · ЛКМ — использовать · Esc — курсор · F8 — диагностика</p>}
    {error.length > 0 && <p className="error" role="alert">{error}</p>}
  </main>
}
