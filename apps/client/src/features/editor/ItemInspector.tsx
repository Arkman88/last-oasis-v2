import { type EditorDocument } from './createEditorDocument'
import { type MapModel } from '../environment/MapModel'
import { ITEM_DEFINITIONS } from '../items/itemCatalog'

type Input = { object: MapModel; document: EditorDocument }

export const ItemInspector = ({ object: { id, item }, document }: Input) => <fieldset className="interaction-inspector">
  <legend>Предмет в мире</legend>
  <label>Определение предмета<select value={item?.itemId ?? ''} onChange={({ currentTarget }) => document.setItem(id,
    currentTarget.value === '' ? undefined : { itemId: currentTarget.value, count: item?.count ?? 1 })}>
    <option value="">Не является предметом</option>
    {ITEM_DEFINITIONS.map(({ itemId, name }) => <option key={itemId} value={itemId}>{name}</option>)}
  </select></label>
  {item !== undefined && <>
    <label>Количество<input key={`${id}-${item.count}`} type="number" min="1" step="1" defaultValue={item.count}
      onBlur={({ currentTarget }) => {
        const { valueAsNumber } = currentTarget

        if (Number.isSafeInteger(valueAsNumber) && valueAsNumber > 0) {
          document.setItem(id, { ...item, count: valueAsNumber })
        } else {
          currentTarget.value = String(item.count)
        }
      }} onKeyDown={({ key, currentTarget }) => {
        if (key === 'Enter') {
          currentTarget.blur()
        }
      }} /></label>
    <p className="editor-note">E — подобрать. Визуальная модель определяется предметом. Подбор имеет приоритет над осмотром.</p>
  </>}
</fieldset>
