import { type EditorDocument } from './createEditorDocument'

type Input = { document: EditorDocument }

export const SpawnInspector = ({ document }: Input) => {
  const { data: { spawn } } = document.getSnapshot()

  return <fieldset><legend>Spawn · метры</legend>
    {(['x', 'y', 'z'] as const).map(axis => <label className="room-field" key={`${axis}-${spawn[axis]}`}>
      {axis.toUpperCase()}<input type="number" step="0.25" defaultValue={spawn[axis]} onBlur={({ currentTarget }) => {
        const number = currentTarget.valueAsNumber

        if (Number.isFinite(number)) {
          document.setSpawn({ ...spawn, [axis]: number })
        } else {
          currentTarget.value = String(spawn[axis])
        }
      }} onKeyDown={({ key, currentTarget }) => {
        if (key === 'Enter') {
          currentTarget.blur()
        }
      }} />
    </label>)}
  </fieldset>
}
