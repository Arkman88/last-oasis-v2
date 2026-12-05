import { type DoorState } from '../doors/doorTypes'
import { Inventory } from '../inventory/Inventory'
import inventoryConfig from '../inventory/inventoryConfig.json'
import { ITEM_CATALOG } from '../items/itemCatalog'
import { type ItemPlacement, type WorldItemInstance } from '../items/itemTypes'

// A map session owns this store; visual eviction never removes entity state.
export type EntityState = {
  item?: { itemId: string; count: number }
  interaction?: { inspectionCount: number }
  light?: { enabled: boolean; authoredEnabled: boolean }
  door?: DoorState
  container?: { items: readonly string[] }
  equipment?: { enabled: boolean }
}

export class WorldState {
  readonly inventory = new Inventory({ definitions: ITEM_CATALOG, slotCount: inventoryConfig.slotCount, hotbarCount: inventoryConfig.hotbarCount })
  private readonly droppedItems = new Map<string, WorldItemInstance>()
  itemRevision = 0
  private readonly entities = new Map<string, EntityState>()

  get(id: string): EntityState {
    const state = this.entities.get(id) ?? {}

    this.entities.set(id, state)
    return state
  }

  itemState(id: string, { itemId, count }: ItemPlacement) {
    const state = this.get(id)

    if (state.item === undefined || state.item.itemId !== itemId) {
      state.item = { itemId, count }
    }
    return state.item
  }

  pickup(id: string, placement: ItemPlacement) {
    const state = this.itemState(id, placement)
    const { itemId, count } = state
    let added = false

    if (count > 0 && this.inventory.canAdd(itemId, count)) {
      state.count = 0
      try {
        added = this.inventory.add(itemId, count)
      } finally {
        if (added === false) {
          state.count = count
        }
      }
      if (added) {
        if (this.droppedItems.has(id)) {
          this.droppedItems.delete(id)
          this.entities.delete(id)
        }
        this.itemRevision += 1
        return true
      }
    }
    return false
  }

  dropFromSlot(index: number, expectedStackId: string, position: readonly number[], roomId: string) {
    const stack = this.inventory.getSnapshot().slots[index]
    const definition = stack === undefined || stack === null ? undefined : ITEM_CATALOG.get(stack.itemId)
    const id = crypto.randomUUID()

    if (stack !== undefined && stack !== null && stack.stackId === expectedStackId && definition !== undefined) {
      const instance: WorldItemInstance = {
        id, assetId: definition.assetId, item: { itemId: stack.itemId, count: 1 },
        position: [...position], rotation: [0, 0, 0], scale: [1, 1, 1], roomId,
      }

      if (this.inventory.remove(index, 1, expectedStackId)) {
        this.droppedItems.set(id, instance)
        this.itemState(id, instance.item)
        this.itemRevision += 1
        return instance
      }
    }
    return undefined
  }

  getDroppedItems() {
    return [...this.droppedItems.values()]
  }

  getSnapshot() {
    return structuredClone({ inventory: this.inventory.getSnapshot(), entities: Object.fromEntries(this.entities), droppedItems: this.getDroppedItems() })
  }

  clear() {
    this.inventory.clear()
    this.droppedItems.clear()
    this.itemRevision += 1
    this.entities.clear()
  }
}
