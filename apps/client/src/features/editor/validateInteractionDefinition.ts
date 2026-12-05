import { isRecord } from './isRecord'

// JSON boundary shared by map imports and editor commits.
export const validateInteractionDefinition = (value: unknown): string[] => {
  const errors: string[] = []
  const ids = new Set<string>()

  if (isRecord(value)) {
    const { name, distanceMeters, actions } = value

    if (typeof name === 'string' && name.trim().length > 0 && typeof distanceMeters === 'number' && Number.isFinite(distanceMeters) && distanceMeters > 0) {
      if (Array.isArray(actions) && actions.length > 0 && actions.length <= 9) {
        for (const action of actions) {
          if (isRecord(action)) {
            const { id, label, handler, enabled, unavailableReason, message } = action
            const valid = typeof id === 'string' && id.trim().length > 0 && ids.has(id) === false
              && typeof label === 'string' && label.trim().length > 0 && handler === 'inspect'
              && typeof enabled === 'boolean' && typeof unavailableReason === 'string' && unavailableReason.trim().length > 0
              && typeof message === 'string' && message.trim().length > 0

            if (valid && typeof id === 'string') {
              ids.add(id)
            } else {
              errors.push('interaction.actions: нужны уникальный id, label, handler=inspect, enabled, unavailableReason и message')
            }
          } else {
            errors.push('interaction.actions: ожидается объект действия')
          }
        }
      } else {
        errors.push('interaction.actions: ожидается от 1 до 9 действий')
      }
    } else {
      errors.push('interaction: нужны непустое name и конечное distanceMeters > 0')
    }
  } else {
    errors.push('interaction: ожидается объект')
  }
  return errors
}
