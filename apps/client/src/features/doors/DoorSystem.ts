import { AirlockController } from './AirlockController'
import { getDoorUnavailableReason } from './getDoorUnavailableReason'
import { type AirlockDefinition, type DoorRuntime } from './doorTypes'

type Input = {
  doors: ReadonlyMap<string, DoorRuntime>
  airlocks: readonly AirlockDefinition[]
  roomsReady: (door: DoorRuntime) => boolean
  advance: (door: DoorRuntime, progress: number) => boolean
}

// Map-session simulation. It has no dependency on rendering or the asset IDs.
export class DoorSystem {
  readonly airlocks: AirlockController[]
  private readonly doors: Input['doors']
  private readonly roomsReady: Input['roomsReady']
  private readonly advance: Input['advance']

  constructor({ doors, airlocks, roomsReady, advance }: Input) {
    this.doors = doors
    this.roomsReady = roomsReady
    this.advance = advance
    this.airlocks = airlocks.map(definition => new AirlockController(definition, doors))
  }

  reset() {
    for (const airlock of this.airlocks) {
      airlock.reset()
    }
  }

  availability(id: string) {
    const door = this.doors.get(id)

    if (door !== undefined) {
      const reason = getDoorUnavailableReason(door, door.state.requestedOpen === false)

      return { available: reason.length === 0, reason }
    }
    return { available: false, reason: 'Дверь отсутствует' }
  }

  request(id: string) {
    const door = this.doors.get(id)
    const airlock = this.airlocks.find(({ definition: { doorIds } }) => doorIds.includes(id))

    if (door !== undefined && this.availability(id).available) {
      if (airlock !== undefined) {
        airlock.request(id)
      } else {
        door.state.requestedOpen = door.state.requestedOpen === false
      }
      return 'Команда двери принята'
    }
    return this.availability(id).reason
  }

  indication(id: string) {
    const airlock = this.airlocks.find(({ definition: { doorIds } }) => doorIds.includes(id))

    return airlock?.indication ?? this.doors.get(id)?.state.indication ?? ''
  }

  update(deltaSeconds: number) {
    for (const airlock of this.airlocks) {
      airlock.update(deltaSeconds)
    }
    for (const door of this.doors.values()) {
      const { state, definition } = door
      const opening = state.requestedOpen
      const reason = getDoorUnavailableReason(door, opening)
      const target = opening ? 1 : 0

      if (reason.length === 0 && state.progress !== target) {
        if (opening === false || this.roomsReady(door)) {
          const duration = opening ? definition.openingSeconds : definition.closingSeconds
          const next = Math.max(0, Math.min(1, state.progress + (opening ? 1 : -1) * deltaSeconds / duration))

          state.phase = opening ? 'opening' : 'closing'
          if (this.advance(door, next)) {
            state.progress = next
            state.phase = next === 0 ? 'closed' : next === 1 ? 'open' : state.phase
            state.indication = { closed: 'Закрыта', opening: 'Открывается', open: 'Открыта', closing: 'Закрывается' }[state.phase]
          } else {
            state.indication = 'Препятствие · движение остановлено'
          }
        } else {
          state.indication = 'Ожидание помещения и коллизий'
        }
      } else if (reason.length > 0) {
        state.indication = reason
      }
    }
  }
}
