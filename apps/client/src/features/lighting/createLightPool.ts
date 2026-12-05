import { Group, PointLight, SpotLight } from 'three'

import config from './lightingConfig.json'
import { applyLightDefinition } from './applyLightDefinition'
import { releaseLightShadow } from './releaseLightShadow'
import { type MapLight } from './MapLight'

export type LogicalLight = { definition: MapLight; enabled: boolean; resident: boolean }
export type LightSelection = {
  position: { x: number; y: number; z: number }
  currentRoomId: string | undefined
  neighborRoomIds: ReadonlySet<string>
  visibleRoomIds: ReadonlySet<string>
}
type Input = { spotPoolSize: number; pointPoolSize: number; maxShadowLights: number; shadowMapSize: number }
type Slot = {
  light: SpotLight | PointLight
  entry: LogicalLight | undefined
  requested: LogicalLight | undefined
  weight: number
  assignedAtSeconds: number
}

// Slots remain attached and visible even at zero intensity: shader light counts are invariant.
export const createLightPool = ({ spotPoolSize, pointPoolSize, maxShadowLights, shadowMapSize }: Input) => {
  const root = new Group()
  const slots: Slot[] = []
  const candidates: { entry: LogicalLight; score: number; held: boolean }[] = []
  const selected = new Set<LogicalLight>()
  let elapsedSeconds = 0
  let switches = 0
  const configureShadows = (definitions: readonly MapLight[]) => {
    const pointRequests = definitions.filter(({ type, castShadow }) => type === 'point' && castShadow).length
    const pointShadows = Math.min(pointPoolSize, pointRequests, maxShadowLights)
    const spotShadows = Math.min(spotPoolSize, maxShadowLights - pointShadows)
    let points = 0
    let spots = 0

    // Only authored document changes call this; movement and runtime toggles never change castShadow.
    for (const { light } of slots) {
      const castShadow = light instanceof SpotLight ? spots++ < spotShadows : points++ < pointShadows

      if (light.castShadow && castShadow === false) {
        releaseLightShadow(light)
      }
      light.castShadow = castShadow
    }
  }
  const select = (entries: Iterable<LogicalLight>, { position: { x, y, z }, currentRoomId, neighborRoomIds, visibleRoomIds }: LightSelection) => {
    candidates.length = 0
    selected.clear()
    for (const entry of entries) {
      const { definition: { position, roomId, distance }, enabled, resident } = entry
      const [lightX = 0, lightY = 0, lightZ = 0] = position
      const distanceSquared = (lightX - x) ** 2 + (lightY - y) ** 2 + (lightZ - z) ** 2
      const incumbent = slots.find(({ requested }) => requested === entry)
      const visible = roomId === undefined || visibleRoomIds.has(roomId)
      const neighbor = roomId !== undefined && neighborRoomIds.has(roomId)
      const current = roomId !== undefined && roomId === currentRoomId
      const priority = (current ? 3 : neighbor ? 2 : 1) * (visible ? 2 : 1)
      const score = priority / (1 + distanceSquared / Math.max(distance * distance, 1))

      if (enabled && resident && (visible || neighbor || current)) {
        candidates.push({ entry, score: score * (incumbent === undefined ? 1 : config.selectionHysteresisRatio), held: incumbent !== undefined && elapsedSeconds - incumbent.assignedAtSeconds < config.minimumHoldSeconds })
      }
    }
    candidates.sort((a, b) => Number(b.held) - Number(a.held) || b.score - a.score || a.entry.definition.id.localeCompare(b.entry.definition.id))
    // Reserve shadow slots first; ordinary slots may also illuminate authored shadow candidates.
    for (const shadow of [true, false]) {
      for (const type of ['spot', 'point']) {
        const group = slots.filter(({ light }) => light.castShadow === shadow && (light instanceof SpotLight ? 'spot' : 'point') === type)
        const chosen = candidates.filter(({ entry }) => entry.definition.type === type && (shadow === false || entry.definition.castShadow) && selected.has(entry) === false).slice(0, group.length).map(({ entry }) => entry)
        const remaining = new Set(chosen)

        for (const slot of group) {
          if (slot.requested !== undefined && remaining.has(slot.requested)) {
            remaining.delete(slot.requested)
            selected.add(slot.requested)
          } else {
            slot.requested = undefined
          }
        }
        for (const slot of group) {
          if (slot.requested === undefined) {
            const next = remaining.values().next().value

            slot.requested = next
            if (next !== undefined) {
              remaining.delete(next)
              selected.add(next)
            }
          }
        }
      }
    }
  }
  const refresh = () => {
    for (const { light, entry } of slots) {
      if (entry !== undefined) {
        applyLightDefinition({ light, definition: entry.definition, shadowMapSize })
      }
    }
  }
  const tick = (deltaSeconds: number) => {
    const step = deltaSeconds / config.transitionSeconds

    elapsedSeconds += deltaSeconds
    for (const slot of slots) {
      const { entry, requested, light } = slot
      const fadingIn = entry === requested && entry !== undefined && entry.enabled && entry.resident

      slot.weight = fadingIn ? Math.min(1, slot.weight + step) : Math.max(0, slot.weight - step)
      if (slot.weight === 0 && entry !== requested) {
        slot.entry = requested
        slot.assignedAtSeconds = elapsedSeconds
        switches += 1
        if (requested !== undefined) {
          applyLightDefinition({ light, definition: requested.definition, shadowMapSize })
        }
      }
      light.intensity = (slot.entry?.definition.intensity ?? 0) * slot.weight
    }
  }
  const getDiagnostics = () => ({
    poolSize: slots.length,
    spotPoolSize,
    pointPoolSize,
    usedSlots: slots.filter(({ light }) => light.intensity > 0).length,
    requestedSlots: slots.filter(({ requested }) => requested !== undefined).length,
    switches,
    slots: slots.map(({ light, entry, requested, weight }) => ({ type: light instanceof SpotLight ? 'spot' : 'point', lightId: entry?.definition.id ?? null, requestedId: requested?.definition.id ?? null, weight, castShadow: light.castShadow })),
  })
  const reset = () => {
    for (const slot of slots) {
      slot.entry = undefined
      slot.requested = undefined
      slot.weight = 0
      slot.light.intensity = 0
      slot.assignedAtSeconds = -Infinity
    }
  }
  const dispose = () => {
    for (const { light } of slots) {
      light.dispose()
    }
    root.removeFromParent()
    root.clear()
  }

  for (const type of ['spot', 'point']) {
    const count = type === 'spot' ? spotPoolSize : pointPoolSize

    for (let index = 0; index < count; index += 1) {
      const light = type === 'spot' ? new SpotLight() : new PointLight()

      light.intensity = 0
      light.shadow.mapSize.set(shadowMapSize, shadowMapSize)
      root.add(light)
      if (light instanceof SpotLight) {
        root.add(light.target)
      }
      slots.push({ light, entry: undefined, requested: undefined, weight: 0, assignedAtSeconds: -Infinity })
    }
  }
  return { root, slots, configureShadows, select, refresh, tick, getDiagnostics, reset, dispose }
}
