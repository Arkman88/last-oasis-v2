export type ItemDefinition = {
  readonly itemId: string
  readonly name: string
  readonly description: string
  readonly category: string
  readonly assetId: string
  readonly iconId: string
  readonly maxStack: number
  readonly actions: readonly string[]
  readonly use: { readonly consumeCount: number }
}

export type ItemPlacement = { readonly itemId: string; readonly count: number }
export type ItemStack = { readonly stackId: string; readonly itemId: string; readonly count: number }
export type InventorySnapshot = {
  readonly slots: readonly (ItemStack | null)[]
  readonly hotbar: readonly (number | null)[]
  readonly selectedHotbar: number
}
export type WorldItemInstance = {
  readonly id: string
  readonly assetId: string
  readonly item: ItemPlacement
  readonly position: readonly number[]
  readonly rotation: readonly number[]
  readonly scale: readonly number[]
  readonly roomId?: string
}
