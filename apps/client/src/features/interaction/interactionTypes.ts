export type InteractionActionDefinition = {
  readonly id: string
  readonly label: string
  readonly handler: 'inspect'
  readonly enabled: boolean
  readonly unavailableReason: string
  readonly message: string
}

export type InteractionDefinition = {
  readonly name: string
  readonly distanceMeters: number
  readonly actions: readonly InteractionActionDefinition[]
}

export type InteractionAvailability = { available: boolean; reason: string }
export type InteractionAction = {
  readonly id: string
  readonly label: string
  readonly availability: () => InteractionAvailability
  readonly execute: () => string
}
export type InteractiveObject = {
  readonly instanceId: string
  readonly name: string
  readonly distanceMeters: number
  readonly actions: readonly InteractionAction[]
}
export type InteractionTarget = {
  instanceId: string
  name: string
  actions: readonly { id: string; label: string; available: boolean; reason: string }[]
}
