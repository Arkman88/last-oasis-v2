import { type AirlockDefinition, type DoorRuntime } from './doorTypes'

// Owns interlock intent and the delay. A request never directly bypasses the interlock.
export class AirlockController {
  private targetId: string | undefined
  private elapsedSeconds = 0
  indication = 'Шлюз готов'

  constructor(readonly definition: AirlockDefinition, private readonly doors: ReadonlyMap<string, DoorRuntime>) {}

  reset() {
    this.targetId = undefined
    this.elapsedSeconds = 0
    this.indication = 'Шлюз готов'
  }

  request(id: string) {
    const target = this.doors.get(id)

    if (target !== undefined) {
      if (this.targetId === id || target.state.requestedOpen) {
        this.targetId = undefined
      } else {
        this.targetId = id
      }
      this.elapsedSeconds = 0
      for (const doorId of this.definition.doorIds) {
        const door = this.doors.get(doorId)

        if (door !== undefined) {
          door.state.requestedOpen = false
        }
      }
    }
  }

  update(deltaSeconds: number) {
    const target = this.targetId === undefined ? undefined : this.doors.get(this.targetId)
    const otherId = this.definition.doorIds.find(id => id !== this.targetId)
    const other = otherId === undefined ? undefined : this.doors.get(otherId)

    if (target !== undefined && other !== undefined) {
      other.state.requestedOpen = false
      if (other.state.progress === 0 && other.state.phase === 'closed') {
        this.elapsedSeconds += deltaSeconds
        if (this.elapsedSeconds >= this.definition.switchDelaySeconds) {
          target.state.requestedOpen = true
          this.indication = `Шлюз: ${target.definition.name} · ${target.state.indication}`
        } else {
          this.indication = `Шлюз: задержка ${(this.definition.switchDelaySeconds - this.elapsedSeconds).toFixed(1)} с`
        }
      } else {
        this.elapsedSeconds = 0
        target.state.requestedOpen = false
        this.indication = `Шлюз: закрытие второй двери · ${other.state.indication}`
      }
    } else {
      const first = this.doors.get(this.definition.doorIds[0])
      const second = this.doors.get(this.definition.doorIds[1])

      this.indication = `Шлюз: ${first?.state.indication ?? 'нет двери'} / ${second?.state.indication ?? 'нет двери'}`
    }
  }
}
