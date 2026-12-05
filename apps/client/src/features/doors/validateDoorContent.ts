import { type MapDescription } from '../environment/MapDescription'
import { buildRoomGraph, type RoomConnection } from '../rooms/buildRoomGraph'
import { isRecord } from '../editor/isRecord'
import config from './doorConfig.json'
import doorDefinitions from './doorDefinitions.json'

type Input = { raw: Record<string, unknown>; data: MapDescription; assetIds: ReadonlySet<string>; ids: Set<string> }

export const validateDoorContent = ({ raw, data, assetIds, ids }: Input) => {
  const errors: string[] = []
  const definitions = raw.doorDefinitions ?? doorDefinitions
  const definitionIds = new Set<string>()
  const identify = (id: unknown, collection: Set<string>) => {
    if (typeof id === 'string' && id.trim().length > 0 && collection.has(id) === false) {
      collection.add(id)
    } else {
      errors.push('Двери: пустой или повторный ID')
    }
  }
  const positive = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value > 0
  const vector = (value: unknown, size: number) => Array.isArray(value) && value.length === size && value.every(n => typeof n === 'number' && Number.isFinite(n))
  const box = (value: unknown) => isRecord(value) && vector(value.center, 3) && vector(value.size, 3) && Array.isArray(value.size) && value.size.every(positive)
  const check = (valid: boolean, message: string) => {
    if (valid === false) {
      errors.push(message)
    }
  }

  if (Array.isArray(definitions)) {
    for (const definition of definitions) {
      if (isRecord(definition)) {
        identify(definition.id, definitionIds)
        check(typeof definition.name === 'string' && definition.name.length > 0, 'Дверь: необходимо имя')
        check(typeof definition.assetId === 'string' && assetIds.has(definition.assetId), 'Дверь: неизвестный assetId')
        check([definition.openingWidthMeters, definition.openingHeightMeters, definition.openingSeconds, definition.closingSeconds].every(positive), 'Дверь: размеры и длительность должны быть > 0')
        check(typeof definition.requiresPower === 'boolean' && typeof definition.opaque === 'boolean', 'Дверь: requiresPower/opaque должны быть boolean')
        check(Array.isArray(definition.frame) && definition.frame.every(box), 'Дверь: некорректные коллайдеры рамы')
        if (Array.isArray(definition.leaves) && definition.leaves.length > 0) {
          const nodes = new Set<string>()

          for (const leaf of definition.leaves) {
            if (isRecord(leaf)) {
              identify(leaf.nodeName, nodes)
              check(leaf.motion === 'rotate' || leaf.motion === 'translate', 'Дверь: неизвестный тип движения')
              check(vector(leaf.axis, 3) && Array.isArray(leaf.axis) && leaf.axis.some(n => n !== 0), 'Дверь: необходима ненулевая ось')
              check(leaf.direction === 1 || leaf.direction === -1, 'Дверь: направление должно быть ±1')
              check(typeof leaf.jambClearanceMeters === 'number' && Number.isFinite(leaf.jambClearanceMeters) && leaf.jambClearanceMeters >= 0, 'Дверь: некорректный зазор петли')
              check(positive(leaf.travel) && vector(leaf.closedPosition, 3) && box(leaf.collider), 'Дверь: некорректный ход, pivot или коллайдер створки')
            } else {
              errors.push('Дверь: створка должна быть объектом')
            }
          }
        } else {
          errors.push('Дверь: необходимы подвижные узлы')
        }
      } else {
        errors.push('Дверь: определение должно быть объектом')
      }
    }
  } else {
    errors.push('doorDefinitions: ожидается массив')
  }
  for (const key of ['doors', 'airlocks']) {
    const collection = raw[key]

    if (collection !== undefined) {
      check(Array.isArray(collection), `${key}: ожидается массив`)
      if (Array.isArray(collection)) {
        for (const entity of collection) {
          if (isRecord(entity)) {
            identify(entity.id, ids)
            if (key === 'doors') {
              const { connection, initial } = entity

              check(typeof entity.definitionId === 'string' && definitionIds.has(entity.definitionId), 'Дверь: неизвестное определение')
              check((entity.side === 1 || entity.side === -1) && (entity.direction === 1 || entity.direction === -1), 'Дверь: side/direction должны быть ±1')
              if (isRecord(connection) && isRecord(connection.portal)) {
                const { fromRoomId, toRoomId, portal } = connection

                check(typeof fromRoomId === 'string' && typeof toRoomId === 'string' && fromRoomId !== toRoomId, 'Дверь: некорректные помещения')
                check((portal.axis === 'x' || portal.axis === 'z') && [portal.coordinate, portal.start, portal.end, portal.height].every(n => typeof n === 'number' && Number.isFinite(n)), 'Дверь: некорректный проём')
              } else {
                errors.push('Дверь: необходим существующий проём')
              }
              check(isRecord(initial) && ['open', 'locked', 'powered', 'fault'].every(key => typeof initial[key] === 'boolean'), 'Дверь: initial должен содержать open/locked/powered/fault')
            } else {
              check(Array.isArray(entity.doorIds) && entity.doorIds.length === 2 && entity.doorIds.every(id => typeof id === 'string') && entity.doorIds[0] !== entity.doorIds[1], 'Шлюз: необходимы две разные двери')
              check(typeof entity.chamberRoomId === 'string', 'Шлюз: необходимо промежуточное помещение')
              check(typeof entity.switchDelaySeconds === 'number' && Number.isFinite(entity.switchDelaySeconds) && entity.switchDelaySeconds >= 0, 'Шлюз: задержка должна быть ≥ 0')
            }
          } else {
            errors.push(`${key}: ожидается объект`)
          }
        }
      }
    }
  }
  if (errors.length === 0) {
    const graph = buildRoomGraph(data)
    const { connections, ...physicalData } = data
    const physical = buildRoomGraph(physicalData)
    const occupied = new Set<number>()
    const paired = new Set<string>()
    const matches = (a: RoomConnection, b: RoomConnection) => ((a.fromRoomId === b.fromRoomId && a.toRoomId === b.toRoomId)
      || (a.fromRoomId === b.toRoomId && a.toRoomId === b.fromRoomId)) && a.portal.axis === b.portal.axis
      && ['coordinate', 'start', 'end', 'height'].every(key => Math.abs(a.portal[key as 'coordinate'] - b.portal[key as 'coordinate']) < 0.001)

    for (const { definitionId, connection, id } of data.doors ?? []) {
      const definition = (data.doorDefinitions ?? doorDefinitions).find(({ id }) => id === definitionId)
      const index = graph.findIndex(candidate => matches(candidate, connection))

      check(index >= 0 && physical.some(candidate => matches(candidate, connection)), `${id}: проём между помещениями не найден`)
      check(occupied.has(index) === false, `${id}: в проёме уже есть дверь`)
      occupied.add(index)
      if (definition !== undefined) {
        check(Math.abs(connection.portal.end - connection.portal.start - definition.openingWidthMeters) <= config.openingToleranceMeters
          && Math.abs(connection.portal.height - definition.openingHeightMeters) <= config.openingToleranceMeters, `${id}: размеры проёма несовместимы с моделью; масштабирование запрещено`)
      }
    }
    for (const { doorIds, chamberRoomId, id } of data.airlocks ?? []) {
      const members = doorIds.map(id => data.doors?.find(door => door.id === id))

      check(data.rooms.some(({ id }) => id === chamberRoomId) && members.every(door => door !== undefined
        && (door.connection.fromRoomId === chamberRoomId || door.connection.toRoomId === chamberRoomId)), `${id}: обе двери должны вести в промежуточное помещение`)
      check(members.filter(door => door?.initial.open).length <= 1, `${id}: обе двери шлюза не могут быть изначально открыты`)
      for (const doorId of doorIds) {
        check(paired.has(doorId) === false, `${doorId}: дверь уже связана со шлюзом`)
        paired.add(doorId)
      }
    }
  }
  return errors
}
