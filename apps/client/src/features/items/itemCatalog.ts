import items from './items.json'
import { type ItemDefinition } from './itemTypes'

export const ITEM_DEFINITIONS: readonly ItemDefinition[] = items
export const ITEM_CATALOG: ReadonlyMap<string, ItemDefinition> = new Map(ITEM_DEFINITIONS.map(item => [item.itemId, item]))
