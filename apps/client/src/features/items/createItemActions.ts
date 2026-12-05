import { type Vector3 } from 'three'

import { type AssetLease } from '../assets/assetTypes'
import { type AssetManager } from '../assets/AssetManager'
import { type createRoomWorld } from '../rooms/createRoomWorld'
import { ITEM_CATALOG } from './itemCatalog'
import { getItemDropPosition } from './getItemDropPosition'

type Input = {
  assets: AssetManager
  world: ReturnType<typeof createRoomWorld>
  canInteract: () => boolean
  onMessage: (message: string) => void
}
type DropInput = { position: Vector3; forward: Vector3 }

export const createItemActions = ({ assets, world, canInteract, onMessage }: Input) => {
  let pendingLease: AssetLease | undefined
  let pending = false
  let generation = 0
  let disposed = false
  const drop = async ({ position, forward }: DropInput) => {
    const index = world.worldState.inventory.selectedSlot()
    const stack = index === null ? null : world.worldState.inventory.getSnapshot().slots[index]
    const definition = stack === null || stack === undefined ? undefined : ITEM_CATALOG.get(stack.itemId)
    const dropPosition = getItemDropPosition({ position, forward, colliders: world.colliders })
    const roomId = dropPosition === undefined ? undefined : world.getRoomId({ x: dropPosition[0] ?? 0, y: dropPosition[1] ?? 0, z: dropPosition[2] ?? 0 })
    const currentGeneration = generation

    if (pending === false && disposed === false && canInteract() && index !== null && stack !== null && stack !== undefined && definition !== undefined) {
      if (dropPosition !== undefined && roomId !== undefined) {
        const lease = assets.acquire(definition.assetId)

        pendingLease = lease
        pending = true
        try {
          await lease.ready
          if (disposed === false && currentGeneration === generation && canInteract() && world.worldState.inventory.selectedSlot() === index) {
            const instance = world.worldState.dropFromSlot(index, stack.stackId, dropPosition, roomId)

            if (instance !== undefined) {
              world.refreshItems()
              // Hold the prepared lease until the normal map loader owns the instance.
              await world.ready([instance.id], [])
              if (disposed === false && currentGeneration === generation) {
                onMessage(`Выброшено: ${definition.name}`)
              }
            }
          }
        } catch (cause) {
          if (disposed === false && currentGeneration === generation) {
            onMessage(cause instanceof Error ? cause.message : String(cause))
          }
        } finally {
          lease.release()
          if (pendingLease === lease) {
            pendingLease = undefined
            pending = false
          }
        }
      } else {
        onMessage('Недостаточно места, чтобы выбросить предмет')
      }
    }
  }
  const use = () => {
    if (disposed === false && pending === false && canInteract()) {
      world.worldState.inventory.useSelected()
    }
  }
  const cancel = () => {
    generation += 1
    pendingLease?.release()
    pendingLease = undefined
    pending = false
  }
  const dispose = () => {
    disposed = true
    cancel()
  }

  return { drop, use, cancel, dispose }
}
