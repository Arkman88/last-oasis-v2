import { AmbientLight, BoxGeometry, Group, MeshStandardMaterial, PointLight, SpotLight } from 'three'

import { type FrameStutterDiagnostics } from '../diagnostics/FrameStutterDiagnostics'
import { WorldState } from '../rooms/WorldState'
import config from './lightingConfig.json'
import { applyLightDefinition } from './applyLightDefinition'
import { createLightFixture } from './createLightFixture'
import { createLightPool, type LightSelection, type LogicalLight } from './createLightPool'
import { releaseLightShadow } from './releaseLightShadow'
import { type MapLight } from './MapLight'

type Entry = LogicalLight & {
  placement: Group
  fixture: ReturnType<typeof createLightFixture>
  editLight: PointLight | SpotLight | undefined
}
export type ShadowBudget = { maxShadowLights: number; shadowMapSize: 512 | 1024; spotPoolSize: number; pointPoolSize: number }

export const createLighting = (worldState: WorldState, timeline: FrameStutterDiagnostics, {
  maxShadowLights = config.maxShadowLights,
  shadowMapSize = config.shadowMapSize === 1024 ? 1024 : 512,
  spotPoolSize = config.spotPoolSize,
  pointPoolSize = config.pointPoolSize,
}: Partial<ShadowBudget> = {}) => {
  const budget = { maxShadowLights: Math.max(0, Math.floor(maxShadowLights)), shadowMapSize, spotPoolSize: Math.max(0, Math.floor(spotPoolSize)), pointPoolSize: Math.max(0, Math.floor(pointPoolSize)) }
  const root = new Group()
  const entries = new Map<string, Entry>()
  const geometry = new BoxGeometry(1, 1, 1)
  const housingMaterial = new MeshStandardMaterial({ color: '#353b40', roughness: 0.85, metalness: 0.4 })
  const ambient = new AmbientLight(config.ambientColor, config.ambientIntensity)
  const pool = createLightPool(budget)
  let runtime = false
  let definitions: readonly MapLight[] = []
  let residentRoomIds: ReadonlySet<string> | undefined
  const recordState = () => {
    const lights = runtime ? pool.slots.map(({ light }) => light) : [...entries.values()].flatMap(({ editLight }) => editLight === undefined ? [] : [editLight])

    timeline.recordLightingState({
      pointLights: lights.filter(light => light instanceof PointLight).length,
      spotLights: lights.filter(light => light instanceof SpotLight).length,
      enabledPointLights: lights.filter(light => light instanceof PointLight && light.intensity > 0).length,
      enabledSpotLights: lights.filter(light => light instanceof SpotLight && light.intensity > 0).length,
      shadowLightIds: runtime ? pool.slots.filter(({ light }) => light.castShadow).map((_, index) => `pool-shadow-${index}`) : [...entries.values()].filter(({ editLight }) => editLight?.castShadow).map(({ definition: { id } }) => id).sort(),
    })
  }
  const syncEditor = () => {
    let shadows = 0

    for (const entry of entries.values()) {
      const { definition, enabled, placement } = entry

      if (runtime) {
        if (entry.editLight !== undefined) {
          entry.editLight.dispose()
          entry.editLight.removeFromParent()
          if (entry.editLight instanceof SpotLight) {
            entry.editLight.target.removeFromParent()
          }
          entry.editLight = undefined
        }
      } else {
        const light = entry.editLight ?? (definition.type === 'spot' ? new SpotLight() : new PointLight())
        const castShadow = enabled && definition.castShadow && shadows < budget.maxShadowLights

        if (light.castShadow && castShadow === false) {
          releaseLightShadow(light)
        }
        light.castShadow = castShadow
        shadows += Number(castShadow)
        applyLightDefinition({ light, definition, shadowMapSize })
        light.intensity = enabled ? definition.intensity : 0
        light.position.set(0, 0, 0)
        light.rotation.set(0, 0, 0)
        placement.add(light)
        if (light instanceof SpotLight) {
          light.target.position.set(0, -1, 0)
          placement.add(light.target)
        }
        entry.editLight = light
      }
    }
    pool.root.visible = runtime
    recordState()
  }
  const remove = (id: string) => {
    const entry = entries.get(id)

    if (entry !== undefined) {
      entry.enabled = false
      entry.editLight?.dispose()
      entry.editLight?.removeFromParent()
      if (entry.editLight instanceof SpotLight) {
        entry.editLight.target.removeFromParent()
      }
      entry.fixture.dispose()
      entry.placement.removeFromParent()
      entry.placement.clear()
      entries.delete(id)
    }
  }
  const update = (next: readonly MapLight[]) => {
    if (next !== definitions) {
      const lightingStarted = performance.now()
      const ids = new Set(next.map(({ id }) => id))

      definitions = next
      for (const id of entries.keys()) {
        if (ids.has(id) === false) {
          remove(id)
        }
      }
      for (const definition of definitions) {
        const { id, position, rotation, color, enabled } = definition
        const previous = entries.get(id)

        if (previous !== undefined && previous.definition.type !== definition.type) {
          remove(id)
        }
        {
          const cached = entries.get(id)
          const placement = cached?.placement ?? new Group()
          const fixture = cached?.fixture ?? createLightFixture({ geometry, housingMaterial })
          const state = worldState.get(id)
          const runtimeEnabled = runtime && state.light?.authoredEnabled === enabled ? state.light.enabled : enabled
          const [x = 0, y = 0, z = 0] = position
          const [rx = 0, ry = 0, rz = 0] = rotation
          const entry = cached ?? { definition, placement, fixture, enabled: runtimeEnabled, resident: true, editLight: undefined }

          if (runtime || state.light === undefined || state.light.authoredEnabled !== enabled) {
            state.light = { enabled: runtimeEnabled, authoredEnabled: enabled }
          }
          entry.definition = definition
          entry.enabled = runtimeEnabled
          entry.resident = definition.roomId === undefined || residentRoomIds === undefined || residentRoomIds.has(definition.roomId)
          placement.name = id
          placement.userData.instanceId = id
          placement.position.set(x, y, z)
          placement.rotation.set(rx, ry, rz)
          placement.visible = runtime === false || entry.resident
          fixture.setEnabled(runtimeEnabled, color)
          placement.add(fixture.root)
          root.add(placement)
          entries.set(id, entry)
        }
      }
      pool.configureShadows(definitions)
      pool.refresh()
      syncEditor()
      timeline.recordMeasure('lighting-update', lightingStarted, {})
    }
  }
  const setEnabled = (id: string, enabled: boolean): boolean => {
    const entry = entries.get(id)

    if (entry !== undefined) {
      worldState.get(id).light = { enabled, authoredEnabled: entry.definition.enabled }
      entry.enabled = enabled
      entry.fixture.setEnabled(enabled, entry.definition.color)
      if (runtime === false) {
        syncEditor()
      }
      return true
    }
    return false
  }
  const setResidentRooms = (ids: ReadonlySet<string>) => {
    residentRoomIds = ids
    for (const entry of entries.values()) {
      const { definition: { roomId }, placement } = entry

      entry.resident = roomId === undefined || ids.has(roomId)
      placement.visible = runtime === false || entry.resident
    }
  }
  const select = (selection: LightSelection) => {
    if (runtime) {
      pool.select(entries.values(), selection)
    }
  }
  const tick = (deltaSeconds: number) => {
    if (runtime) {
      pool.tick(deltaSeconds)
    }
  }
  const getDiagnostics = () => {
    const lights = runtime ? pool.slots.map(({ light }) => light) : [...entries.values()].flatMap(({ editLight }) => editLight === undefined ? [] : [editLight])
    let shadowMaps = 0
    let shadowMapBytes = 0

    for (const light of lights) {
      for (const target of [light.shadow.map, light.shadow.mapPass]) {
        if (target !== null) {
          shadowMaps += 1
          shadowMapBytes += target.width * target.height * (target.depthBuffer ? 8 : 4)
        }
      }
    }
    recordState()
    return {
      lightCount: entries.size, logicalLights: entries.size,
      enabledLights: [...entries.values()].filter(({ enabled }) => enabled).length,
      activeShadowLights: lights.filter(({ castShadow }) => castShadow).length,
      shadowMaps, shadowMapBytes, shadowBudget: { ...budget },
      mode: runtime ? 'pool' : 'editor', ...pool.getDiagnostics(),
    }
  }
  const setRuntime = (enabled: boolean) => {
    if (runtime !== enabled) {
      pool.reset()
    }
    runtime = enabled
    for (const entry of entries.values()) {
      const { definition: { id, enabled }, placement } = entry
      const state = worldState.get(id)

      entry.enabled = runtime ? state.light?.enabled ?? enabled : enabled
      entry.fixture.setEnabled(entry.enabled, entry.definition.color)
      placement.visible = runtime === false || entry.resident
    }
    syncEditor()
  }
  const dispose = () => {
    for (const id of entries.keys()) {
      remove(id)
    }
    pool.dispose()
    geometry.dispose()
    housingMaterial.dispose()
    root.removeFromParent()
    root.clear()
  }

  pool.root.visible = false
  root.add(ambient, pool.root)
  return { root, entries, update, setEnabled, setRuntime, setResidentRooms, select, tick, getDiagnostics, dispose }
}
