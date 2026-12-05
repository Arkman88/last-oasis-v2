import { type WorldState } from '../rooms/WorldState'
import { type InteractiveObject } from '../interaction/interactionTypes'
import { ITEM_CATALOG } from './itemCatalog'
import inventoryConfig from '../inventory/inventoryConfig.json'
import { type ItemPlacement } from './itemTypes'

type Input = { instanceId: string; item: ItemPlacement; worldState: WorldState; onItemsChanged: () => void }

export const createPickupInteraction = ({ instanceId, item, worldState, onItemsChanged }: Input): InteractiveObject => {
  const definition = ITEM_CATALOG.get(item.itemId)

  return {
    instanceId,
    name: definition?.name ?? item.itemId,
    distanceMeters: inventoryConfig.pickupDistanceMeters,
    actions: [{
      id: 'pickup', label: 'Подобрать',
      availability: () => {
        const { itemId, count } = worldState.itemState(instanceId, item)
        const available = count > 0 && worldState.inventory.canAdd(itemId, count)

        return { available, reason: count === 0 ? 'Уже подобрано' : available ? '' : 'Инвентарь заполнен' }
      },
      execute: () => {
        if (worldState.pickup(instanceId, item)) {
          onItemsChanged()
          return `Подобрано: ${definition?.name ?? item.itemId}`
        }
        return 'Инвентарь заполнен'
      },
    }],
  }
}
