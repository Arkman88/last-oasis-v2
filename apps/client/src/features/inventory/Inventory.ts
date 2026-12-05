import { type InventorySnapshot, type ItemDefinition } from '../items/itemTypes'

type Input = { definitions: ReadonlyMap<string, ItemDefinition>; slotCount: number; hotbarCount: number }

// Owns all slot mutations. Snapshots are immutable; failed operations never commit.
export class Inventory {
  private readonly definitions: ReadonlyMap<string, ItemDefinition>
  private readonly listeners = new Set<() => void>()
  private state: InventorySnapshot
  private notificationPending = false

  constructor({ definitions, slotCount, hotbarCount }: Input) {
    this.definitions = definitions
    this.state = { slots: Array.from({ length: slotCount }, () => null), hotbar: Array.from({ length: hotbarCount }, (_, index) => index < slotCount ? index : null), selectedHotbar: 0 }
    this.publish(this.state)
  }

  readonly getSnapshot = () => this.state
  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => { this.listeners.delete(listener) }
  }

  private publish({ slots, hotbar, selectedHotbar }: InventorySnapshot) {
    this.state = Object.freeze({
      slots: Object.freeze(slots.map(stack => stack === null ? null : Object.freeze({ ...stack }))),
      hotbar: Object.freeze([...hotbar]), selectedHotbar,
    })
    // Defer observers until the coupled world transfer has committed as well.
    // Multiple operations in one event produce a single UI refresh.
    if (this.notificationPending === false) {
      this.notificationPending = true
      queueMicrotask(() => {
        this.notificationPending = false
        for (const listener of this.listeners) {
          listener()
        }
      })
    }
  }

  private validSlot(index: number) {
    return Number.isInteger(index) && index >= 0 && index < this.state.slots.length
  }

  capacity(itemId: string) {
    const definition = this.definitions.get(itemId)

    return definition === undefined ? 0 : this.state.slots.reduce((sum, stack) =>
      sum + (stack === null ? definition.maxStack : stack.itemId === itemId ? definition.maxStack - stack.count : 0), 0)
  }

  canAdd(itemId: string, count: number) {
    return Number.isSafeInteger(count) && count > 0 && this.capacity(itemId) >= count
  }

  add(itemId: string, count: number) {
    const definition = this.definitions.get(itemId)
    const slots = [...this.state.slots]
    let remaining = count

    if (definition !== undefined && this.canAdd(itemId, count)) {
      for (let index = 0; index < slots.length && remaining > 0; index += 1) {
        const stack = slots[index]

        if (stack !== undefined && stack !== null && stack.itemId === itemId) {
          const added = Math.min(remaining, definition.maxStack - stack.count)

          slots[index] = { ...stack, count: stack.count + added }
          remaining -= added
        }
      }
      for (let index = 0; index < slots.length && remaining > 0; index += 1) {
        if (slots[index] === null) {
          const added = Math.min(remaining, definition.maxStack)

          slots[index] = { stackId: crypto.randomUUID(), itemId, count: added }
          remaining -= added
        }
      }
      this.publish({ ...this.state, slots })
      return true
    }
    return false
  }

  remove(index: number, count: number, expectedStackId?: string) {
    const stack = this.state.slots[index]
    const slots = [...this.state.slots]

    if (this.validSlot(index) && stack !== undefined && stack !== null && Number.isSafeInteger(count) && count > 0 && count <= stack.count
      && (expectedStackId === undefined || expectedStackId === stack.stackId)) {
      slots[index] = count === stack.count ? null : { ...stack, count: stack.count - count }
      this.publish({ ...this.state, slots })
      return true
    }
    return false
  }

  move(from: number, to: number, count?: number) {
    const source = this.state.slots[from]
    const target = this.state.slots[to]
    const amount = count ?? source?.count ?? 0
    const definition = source === undefined || source === null ? undefined : this.definitions.get(source.itemId)
    const slots = [...this.state.slots]

    if (this.validSlot(from) && this.validSlot(to) && from !== to && source !== undefined && source !== null && target !== undefined
      && definition !== undefined && Number.isSafeInteger(amount) && amount > 0 && amount <= source.count) {
      if (target === null) {
        slots[to] = amount === source.count ? source : { ...source, stackId: crypto.randomUUID(), count: amount }
        slots[from] = amount === source.count ? null : { ...source, count: source.count - amount }
        this.publish({ ...this.state, slots })
        return true
      }
      if (target.itemId === source.itemId && target.count < definition.maxStack) {
        const moved = Math.min(amount, definition.maxStack - target.count)

        slots[to] = { ...target, count: target.count + moved }
        slots[from] = moved === source.count ? null : { ...source, count: source.count - moved }
        this.publish({ ...this.state, slots })
        return true
      }
      if (amount === source.count) {
        slots[from] = target
        slots[to] = source
        this.publish({ ...this.state, slots })
        return true
      }
    }
    return false
  }

  split(from: number, to: number, count: number) {
    const source = this.state.slots[from]

    if (source !== undefined && source !== null && count < source.count && this.state.slots[to] === null) {
      return this.move(from, to, count)
    }
    return false
  }

  assignHotbar(hotbarIndex: number, inventoryIndex: number | null) {
    const hotbar = [...this.state.hotbar]

    if (Number.isInteger(hotbarIndex) && hotbarIndex >= 0 && hotbarIndex < hotbar.length && (inventoryIndex === null || this.validSlot(inventoryIndex))) {
      const previous = hotbar[hotbarIndex] ?? null
      const duplicate = inventoryIndex === null ? -1 : hotbar.indexOf(inventoryIndex)

      if (duplicate >= 0) {
        hotbar[duplicate] = previous
      }
      hotbar[hotbarIndex] = inventoryIndex
      this.publish({ ...this.state, hotbar })
      return true
    }
    return false
  }

  select(index: number) {
    if (Number.isInteger(index) && index >= 0 && index < this.state.hotbar.length && index !== this.state.selectedHotbar) {
      this.publish({ ...this.state, selectedHotbar: index })
    }
  }

  selectedSlot() {
    const { hotbar, selectedHotbar } = this.state

    return hotbar[selectedHotbar] ?? null
  }

  useSelected() {
    const index = this.selectedSlot()
    const stack = index === null ? null : this.state.slots[index]
    const definition = stack === null || stack === undefined ? undefined : this.definitions.get(stack.itemId)

    if (index !== null && stack !== undefined && stack !== null && definition !== undefined && definition.actions.includes('consume')) {
      return this.remove(index, definition.use.consumeCount, stack.stackId)
    }
    return false
  }

  clear() {
    this.publish({ slots: this.state.slots.map(() => null), hotbar: this.state.hotbar.map((_, index) => index < this.state.slots.length ? index : null), selectedHotbar: 0 })
  }
}
