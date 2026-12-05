import { type WorldState } from '../rooms/WorldState'
import { type InteractionDefinition, type InteractiveObject } from './interactionTypes'

type Input = { instanceId: string; definition: InteractionDefinition; worldState: WorldState }

export const createInteractionObject = ({ instanceId, definition: { name, distanceMeters, actions }, worldState }: Input): InteractiveObject => ({
  instanceId,
  name,
  distanceMeters,
  actions: actions.map(({ id, label, enabled, unavailableReason, handler, message }) => ({
    id,
    label,
    availability: () => ({ available: enabled, reason: enabled ? '' : unavailableReason }),
    execute: () => {
      const state = worldState.get(instanceId)

      switch (handler) {
        case 'inspect':
          state.interaction = { inspectionCount: (state.interaction?.inspectionCount ?? 0) + 1 }
          return message
      }
    },
  })),
})
