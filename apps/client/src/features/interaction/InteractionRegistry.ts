import { type InteractiveObject, type InteractionTarget } from './interactionTypes'

// Session-owned simulation contract; registrations never contain visual objects.
export class InteractionRegistry {
  private readonly objects = new Map<string, InteractiveObject>()

  register(object: InteractiveObject) {
    const { instanceId } = object

    if (this.objects.has(instanceId)) {
      throw new Error(`Duplicate interaction instanceId: ${instanceId}`)
    }
    this.objects.set(instanceId, object)
    return () => {
      if (this.objects.get(instanceId) === object) {
        this.objects.delete(instanceId)
      }
    }
  }

  describe(instanceId: string, distanceMeters: number): InteractionTarget | undefined {
    const object = this.objects.get(instanceId)

    if (object !== undefined && distanceMeters <= object.distanceMeters) {
      const { name, actions } = object

      return { instanceId, name, actions: actions.map(({ id, label, availability }) => ({ id, label, ...availability() })) }
    }
    return undefined
  }

  execute(instanceId: string, actionId: string, distanceMeters: number) {
    const object = this.objects.get(instanceId)
    const action = object?.actions.find(({ id }) => id === actionId)

    if (object !== undefined && distanceMeters <= object.distanceMeters && action !== undefined && action.availability().available) {
      return action.execute()
    }
    return undefined
  }

  clear() {
    this.objects.clear()
  }
}
