import { validateDoorContent } from '../doors/validateDoorContent'
import { ITEM_CATALOG } from '../items/itemCatalog'
import { validateInteractionDefinition } from './validateInteractionDefinition'
import { SURFACE_MATERIALS } from '../surfaces/surfaceMaterials'
import { type MapDescription } from '../environment/MapDescription'
import { isRecord } from './isRecord'

type Input = { text: string; assetIds: ReadonlySet<string> }

export const parseMapDocument = ({ text, assetIds }: Input): MapDescription => {
  const value: unknown = JSON.parse(text)
  const errors: string[] = []
  const ids = new Set<string>()
  const check = (valid: boolean, message: string) => {
    if (valid === false) {
      errors.push(message)
    }
  }
  const vector = (value: unknown, length: number, path: string, positive = false) => {
    check(Array.isArray(value) && value.length === length && value.every(item => typeof item === 'number' && Number.isFinite(item) && (positive === false || item > 0)), `${path}: ожидается ${length} конечных чисел${positive ? ' > 0' : ''}`)
  }
  const identify = ({ id }: Record<string, unknown>, path: string) => {
    if (typeof id === 'string' && id.trim().length > 0) {
      check(ids.has(id) === false, `${path}: повторный ID ${id}`)
      ids.add(id)
    } else {
      errors.push(`${path}: необходим непустой ID`)
    }
  }
  const positiveNumber = (value: unknown, path: string) => {
    check(typeof value === 'number' && Number.isFinite(value) && value > 0, `${path}: ожидается число > 0`)
  }
  const transform = (object: Record<string, unknown>, path: string, required: boolean) => {
    vector(object.position, 3, `${path}.position`)
    if (required || object.rotation !== undefined) {
      vector(object.rotation, 3, `${path}.rotation`)
    }
    if (required || object.scale !== undefined) {
      vector(object.scale, 3, `${path}.scale`)
      check(Array.isArray(object.scale) && object.scale.every(item => typeof item === 'number' && Math.abs(item) > 0), `${path}.scale: масштаб должен быть ненулевым`)
    }
  }

  if (isRecord(value)) {
    const roomIds = new Set(Array.isArray(value.rooms) ? value.rooms.filter(isRecord).map(({ id }) => id) : [])

    if (value.mapId !== undefined) {
      check(typeof value.mapId === 'string' && value.mapId.trim().length > 0, 'mapId: необходим непустой ID')
    }
    if (value.streaming !== undefined) {
      if (isRecord(value.streaming)) {
        for (const key of ['preloadRooms', 'maxConcurrentLoads', 'unloadDelaySeconds']) {
          const setting = value.streaming[key]

          if (setting !== undefined) {
            check(typeof setting === 'number' && Number.isFinite(setting) && setting >= (key === 'maxConcurrentLoads' ? 1 : 0)
              && (key === 'unloadDelaySeconds' || Number.isInteger(setting)), `streaming.${key}: некорректный бюджет`)
          }
        }
      } else {
        errors.push('streaming: ожидается объект')
      }
    }
    for (const collection of [value.models, value.obstacles, value.lights]) {
      if (Array.isArray(collection)) {
        for (const entity of collection) {
          if (isRecord(entity) && entity.roomId !== undefined) {
            check(typeof entity.roomId === 'string' && roomIds.has(entity.roomId), 'entity.roomId: неизвестное помещение')
          }
        }
      }
    }
    if (value.connections !== undefined) {
      if (Array.isArray(value.connections)) {
        for (const connection of value.connections) {
          if (isRecord(connection)) {
            const { fromRoomId, toRoomId, portal } = connection

            check(typeof fromRoomId === 'string' && typeof toRoomId === 'string' && roomIds.has(fromRoomId) && roomIds.has(toRoomId) && fromRoomId !== toRoomId, 'connection: неизвестные или одинаковые помещения')
            if (isRecord(portal)) {
              check(portal.axis === 'x' || portal.axis === 'z', 'portal.axis: ожидается x или z')
              check([portal.coordinate, portal.start, portal.end, portal.height].every(n => typeof n === 'number' && Number.isFinite(n)), 'portal: ожидаются конечные координаты')
              check(typeof portal.start === 'number' && typeof portal.end === 'number' && portal.end > portal.start, 'portal: end должен быть больше start')
              positiveNumber(portal.height, 'portal.height')
            } else {
              errors.push('connection.portal: ожидается объект')
            }
          } else {
            errors.push('connection: ожидается объект')
          }
        }
      } else {
        errors.push('connections: ожидается массив')
      }
    }
    positiveNumber(value.ceilingHeightMeters, 'ceilingHeightMeters')
    positiveNumber(value.wallThicknessMeters, 'wallThicknessMeters')
    positiveNumber(value.slabThicknessMeters, 'slabThicknessMeters')
    if (isRecord(value.spawn)) {
      vector([value.spawn.x, value.spawn.y, value.spawn.z], 3, 'spawn')
      if (value.spawn.headingRadians !== undefined) {
        check(typeof value.spawn.headingRadians === 'number' && Number.isFinite(value.spawn.headingRadians), 'spawn.headingRadians: ожидается конечное число')
      }
    } else {
      errors.push('spawn: ожидается объект x/y/z')
    }
    if (Array.isArray(value.rooms)) {
      for (const room of value.rooms) {
        if (isRecord(room)) {
          identify(room, 'room')
          for (const key of ['wallMaterialId', 'floorMaterialId', 'ceilingMaterialId']) {
            const materialId = room[key]

            if (materialId !== undefined) {
              check(typeof materialId === 'string' && Object.hasOwn(SURFACE_MATERIALS, materialId), `Неизвестный ${key}: ${String(materialId)}`)
            }
          }
          if (room.heightMeters !== undefined) {
            positiveNumber(room.heightMeters, 'room.heightMeters')
          }
          if (room.wallThicknessMeters !== undefined) {
            positiveNumber(room.wallThicknessMeters, 'room.wallThicknessMeters')
          }
          vector(room.size, 2, 'room.size', true)
          vector(room.position, 2, 'room.position')
          if (Array.isArray(room.walls)) {
            const sides = new Set<string>()

            for (const wall of room.walls) {
              if (isRecord(wall)) {
                const side = String(wall.side)
                const length: unknown = Array.isArray(room.size) ? room.size[side === 'north' || side === 'south' ? 0 : 1] : undefined
                let cursor = typeof length === 'number' ? -length / 2 : 0

                check(typeof wall.side === 'string' && ['north', 'south', 'west', 'east'].includes(side), 'wall.side: неизвестная сторона')
                check(sides.has(side) === false, 'wall.side: повторная сторона')
                sides.add(side)
                if (Array.isArray(wall.openings)) {
                  for (const opening of wall.openings) {
                    if (isRecord(opening)) {
                      positiveNumber(opening.width, 'opening.width')
                      positiveNumber(opening.height, 'opening.height')
                      check(typeof opening.offset === 'number' && Number.isFinite(opening.offset), 'opening.offset: ожидается число')
                      if (typeof opening.offset === 'number' && typeof opening.width === 'number' && typeof length === 'number') {
                        check(opening.offset - opening.width / 2 >= cursor && opening.offset + opening.width / 2 <= length / 2, 'Проёмы должны идти по порядку, внутри стены и без пересечений')
                        cursor = opening.offset + opening.width / 2
                      }
                      check(typeof opening.height === 'number' && typeof (room.heightMeters ?? value.ceilingHeightMeters) === 'number' && opening.height <= Number(room.heightMeters ?? value.ceilingHeightMeters), 'Проём выше потолка')
                    } else {
                      errors.push('opening: ожидается объект')
                    }
                  }
                } else {
                  errors.push('wall.openings: ожидается массив')
                }
              } else {
                errors.push('wall: ожидается объект')
              }
            }
          } else {
            errors.push('room.walls: ожидается массив')
          }
        } else {
          errors.push('room: ожидается объект')
        }
      }
    } else {
      errors.push('rooms: ожидается массив')
    }
    if (Array.isArray(value.obstacles)) {
      for (const obstacle of value.obstacles) {
        if (isRecord(obstacle)) {
          identify(obstacle, 'obstacle')
          if (obstacle.interaction !== undefined) {
            errors.push(...validateInteractionDefinition(obstacle.interaction))
          }
          transform(obstacle, 'obstacle', false)
          vector(obstacle.size, 3, 'obstacle.size', true)
        } else {
          errors.push('obstacle: ожидается объект')
        }
      }
    } else {
      errors.push('obstacles: ожидается массив')
    }
    if (value.lights !== undefined) {
      if (Array.isArray(value.lights)) {
        for (const light of value.lights) {
          if (isRecord(light)) {
            identify(light, 'light')
            vector(light.position, 3, 'light.position')
            vector(light.rotation, 3, 'light.rotation')
            check(light.type === 'point' || light.type === 'spot', 'light.type: ожидается point или spot')
            check(typeof light.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(light.color), 'light.color: ожидается #RRGGBB')
            check(typeof light.intensity === 'number' && Number.isFinite(light.intensity) && light.intensity >= 0, 'light.intensity: ожидается число ≥ 0')
            positiveNumber(light.distance, 'light.distance')
            check(typeof light.enabled === 'boolean', 'light.enabled: ожидается boolean')
            check(typeof light.castShadow === 'boolean', 'light.castShadow: ожидается boolean')
            if (light.type === 'spot') {
              check(typeof light.angle === 'number' && Number.isFinite(light.angle) && light.angle > 0 && light.angle < Math.PI / 2, 'light.angle: ожидается 0 < радианы < π/2')
              check(typeof light.penumbra === 'number' && Number.isFinite(light.penumbra) && light.penumbra >= 0 && light.penumbra <= 1, 'light.penumbra: ожидается 0…1')
            }
          } else {
            errors.push('light: ожидается объект')
          }
        }
      } else {
        errors.push('lights: ожидается массив')
      }
    }
    if (value.models !== undefined) {
      if (Array.isArray(value.models)) {
        for (const model of value.models) {
          if (isRecord(model)) {
            identify(model, 'model')
            if (model.item !== undefined) {
              if (isRecord(model.item)) {
                const { itemId, count } = model.item
                const definition = typeof itemId === 'string' ? ITEM_CATALOG.get(itemId) : undefined

                check(definition !== undefined && definition.assetId === model.assetId, 'item: неизвестный itemId или assetId не соответствует предмету')
                check(typeof count === 'number' && Number.isSafeInteger(count) && count > 0, 'item.count: ожидается положительное целое число')
              } else {
                errors.push('item: ожидается объект itemId/count')
              }
            }
            if (model.interaction !== undefined) {
              errors.push(...validateInteractionDefinition(model.interaction))
            }
            transform(model, 'model', true)
            check(typeof model.assetId === 'string' && assetIds.has(model.assetId), `Неизвестный assetId: ${String(model.assetId)}`)
            if (model.collider !== undefined) {
              if (isRecord(model.collider)) {
                vector(model.collider.center, 3, 'collider.center')
                vector(model.collider.size, 3, 'collider.size', true)
              } else {
                errors.push('collider: ожидается объект')
              }
            }
          } else {
            errors.push('model: ожидается объект')
          }
        }
      } else {
        errors.push('models: ожидается массив')
      }
    }
  } else {
    errors.push('Карта: ожидается JSON-объект')
  }
  if (errors.length === 0 && isRecord(value)) {
    errors.push(...validateDoorContent({ raw: value, data: value as MapDescription, assetIds, ids }))
  }
  if (errors.length === 0) {
    // Validated boundary: return the original object, preserving extension fields.
    return value as MapDescription
  }
  throw new Error(errors.slice(0, 8).join('\n'))
}
