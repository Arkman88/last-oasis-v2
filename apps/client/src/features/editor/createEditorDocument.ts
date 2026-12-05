import manifest from '../../../../../assets/manifest.json'
import { type AirlockDefinition, type DoorInstance } from '../doors/doorTypes'
import { ITEM_CATALOG } from '../items/itemCatalog'
import { type ItemPlacement } from '../items/itemTypes'
import { type InteractionDefinition } from '../interaction/interactionTypes'
import lightingConfig from '../lighting/lightingConfig.json'
import { type MapLight } from '../lighting/MapLight'
import { type MapDescription } from '../environment/MapDescription'
import { parseMapDocument } from './parseMapDocument'
import { getEditableObject } from './getEditableObject'
import { type EditorMode, type EditorSnapshot, type ObjectTransform, type RoomDescription } from './editorTypes'

export const createEditorDocument = (initialData: MapDescription) => {
  const previewListeners = new Set<(id: string) => void>()
  const listeners = new Set<() => void>()
  const undoStack: MapDescription[] = []
  const redoStack: MapDescription[] = []
  let snapshot: EditorSnapshot = {
    play: false, workLight: true,
    data: structuredClone(initialData), selectedId: null, mode: 'translate', snap: true,
    wallsVisible: true, topView: false, ceilingsVisible: false, canUndo: false, canRedo: false,
  }
  const publish = () => {
    snapshot = { ...snapshot, canUndo: undoStack.length > 0, canRedo: redoStack.length > 0 }
    for (const listener of listeners) {
      listener()
    }
  }
  const commit = (data: MapDescription, selectedId = snapshot.selectedId) => {
    parseMapDocument({ text: JSON.stringify(data), assetIds: new Set(manifest.map(({ assetId }) => assetId)) })
    if (snapshot.play === false && JSON.stringify(data) !== JSON.stringify(snapshot.data)) {
      undoStack.push(snapshot.data)
      if (undoStack.length > 100) {
        undoStack.shift()
      }
      redoStack.length = 0
      snapshot = { ...snapshot, data, selectedId }
      publish()
    }
  }
  const select = (selectedId: string | null) => {
    snapshot = { ...snapshot, selectedId }
    publish()
  }
  const uniqueId = () => {
    const ids = new Set([...snapshot.data.rooms, ...snapshot.data.obstacles, ...(snapshot.data.models ?? []), ...(snapshot.data.lights ?? [])].map(({ id }) => id))
    let id = crypto.randomUUID()

    while (ids.has(id)) {
      id = crypto.randomUUID()
    }
    return id
  }
  const setTransform = (id: string, transform: ObjectTransform) => {
    const { data } = snapshot
    const selected = getEditableObject({ data, id })
    const light = data.lights?.find(light => light.id === id)
    const values = [...transform.position, ...transform.rotation, ...transform.scale]

    if (light !== undefined && values.every(Number.isFinite)) {
      setLight({ ...light, position: transform.position, rotation: transform.rotation })
    }
    if (selected !== undefined && values.every(Number.isFinite) && transform.scale.every(value => Math.abs(value) > 0)) {
      commit({
        ...data,
        models: data.models?.map(object => object.id === id ? { ...object, ...transform } : object) ?? [],
        obstacles: data.obstacles.map(object => object.id === id ? { ...object, ...transform } : object),
      })
    }
  }
  const setItem = (id: string, item: ItemPlacement | undefined) => {
    const { data } = snapshot
    const definition = item === undefined ? undefined : ITEM_CATALOG.get(item.itemId)

    commit({
      ...data,
      models: (data.models ?? []).map(model => {
        if (model.id === id) {
          if (item !== undefined && definition !== undefined) {
            const { collider, ...placement } = model

            return { ...placement, assetId: definition.assetId, item }
          }
          return { ...model, item: undefined }
        }
        return model
      }),
    })
  }
  const setInteraction = (id: string, interaction: InteractionDefinition | undefined) => {
    const { data } = snapshot

    commit({
      ...data,
      models: (data.models ?? []).map(object => object.id === id ? { ...object, interaction } : object),
      obstacles: data.obstacles.map(object => object.id === id ? { ...object, interaction } : object),
    })
  }

  const addModel = (assetId: string) => {
    const { data, data: { spawn } } = snapshot
    const id = uniqueId()
    const object = { id, assetId, position: [spawn.x, spawn.y, spawn.z], rotation: [0, 0, 0], scale: [1, 1, 1] }

    commit({ ...data, models: [...(data.models ?? []), object] }, id)
  }
  const duplicate = () => {
    const { data, selectedId } = snapshot
    const selected = getEditableObject({ data, id: selectedId })
    const room = data.rooms.find(({ id }) => id === selectedId)
    const light = data.lights?.find(({ id }) => id === selectedId)

    if (light !== undefined) {
      const id = uniqueId()
      const [x = 0, y = 0, z = 0] = light.position

      commit({ ...data, lights: [...(data.lights ?? []), { ...structuredClone(light), id, position: [x + 0.25, y, z + 0.25] }] }, id)
    }
    if (room !== undefined) {
      const id = uniqueId()
      const [x = 0, z = 0] = room.position

      commit({ ...data, rooms: [...data.rooms, { ...structuredClone(room), id, position: [x + 0.25, z + 0.25] }] }, id)
    }
    if (selected !== undefined) {
      const id = uniqueId()
      const [x = 0, y = 0, z = 0] = selected.position
      const copy = { ...structuredClone(selected), id, position: [x + 0.25, y, z + 0.25] }

      if ('assetId' in copy) {
        commit({ ...data, models: [...(data.models ?? []), copy] }, id)
      } else {
        commit({ ...data, obstacles: [...data.obstacles, copy] }, id)
      }
    }
  }
  const remove = () => {
    const { data, selectedId } = snapshot
    const room = data.rooms.find(({ id }) => id === selectedId)
    const related = room === undefined ? [] : [...data.obstacles, ...(data.models ?? [])].filter(({ position }) =>
      Math.abs((position[0] ?? 0) - (room.position[0] ?? 0)) <= (room.size[0] ?? 0) / 2 &&
      Math.abs((position[2] ?? 0) - (room.position[1] ?? 0)) <= (room.size[1] ?? 0) / 2)
    const confirmed = room === undefined || window.confirm(`Удалить помещение? В его границах объектов: ${related.length}. Spawn и соседние соединения также могут зависеть от него. Объекты и spawn сохранятся.`)

    if (confirmed && (room !== undefined || getEditableObject({ data, id: selectedId }) !== undefined || data.lights?.some(({ id }) => id === selectedId))) {
      commit({
        ...data,
        lights: data.lights?.filter(({ id }) => id !== selectedId) ?? [],
        rooms: data.rooms.filter(({ id }) => id !== selectedId),
        models: data.models?.filter(({ id }) => id !== selectedId) ?? [],
        obstacles: data.obstacles.filter(({ id }) => id !== selectedId),
      }, null)
    }
  }
  const undo = () => {
    const data = undoStack.pop()

    if (data !== undefined) {
      redoStack.push(snapshot.data)
      snapshot = { ...snapshot, data, selectedId: null }
      publish()
    }
  }
  const redo = () => {
    const data = redoStack.pop()

    if (data !== undefined) {
      undoStack.push(snapshot.data)
      snapshot = { ...snapshot, data, selectedId: null }
      publish()
    }
  }
  const setMode = (mode: EditorMode) => {
    snapshot = { ...snapshot, mode }
    publish()
  }
  const setSnap = (snap: boolean) => {
    snapshot = { ...snapshot, snap }
    publish()
  }
  const setCeilingsVisible = (ceilingsVisible: boolean) => {
    snapshot = { ...snapshot, ceilingsVisible }
    publish()
  }
  const setWallsVisible = (wallsVisible: boolean) => {
    snapshot = { ...snapshot, wallsVisible }
    publish()
  }
  const setTopView = (topView: boolean) => {
    snapshot = { ...snapshot, topView }
    publish()
  }
  const setRoom = (room: RoomDescription) => {
    const { data } = snapshot

    commit({ ...data, rooms: data.rooms.map(current => current.id === room.id ? room : current) })
  }
  const addRoom = (corridor: boolean) => {
    const { data } = snapshot
    const id = uniqueId()
    const room: RoomDescription = {
      id, size: corridor ? [2, 6] : [6, 6], position: [data.spawn.x, data.spawn.z],
      walls: ['north', 'south', 'west', 'east'].map(side => ({ side, openings: [] })),
    }

    commit({ ...data, rooms: [...data.rooms, room] }, id)
  }
  const setLight = (light: MapLight) => {
    const { data } = snapshot

    commit({ ...data, lights: data.lights?.map(current => current.id === light.id ? light : current) ?? [] })
  }
  const addLight = (type: MapLight['type']) => {
    const { data, data: { spawn } } = snapshot
    const id = uniqueId()
    const common = {
      id, position: [spawn.x, data.ceilingHeightMeters - 0.2, spawn.z], rotation: [0, 0, 0],
      color: lightingConfig.defaultColor, intensity: lightingConfig.defaultIntensity,
      distance: lightingConfig.defaultDistance, enabled: true, castShadow: false,
    }
    const light: MapLight = type === 'spot'
      ? { ...common, type, angle: lightingConfig.defaultAngle, penumbra: lightingConfig.defaultPenumbra }
      : { ...common, type }

    commit({ ...data, lights: [...(data.lights ?? []), light] }, id)
  }
  const setPlay = (play: boolean) => {
    snapshot = { ...snapshot, play }
    publish()
  }
  const setWorkLight = (workLight: boolean) => {
    snapshot = { ...snapshot, workLight }
    publish()
  }
  const setSpawn = (spawn: MapDescription['spawn']) => {
    commit({ ...snapshot.data, spawn })
  }
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }
  const setDoor = (door: DoorInstance) => {
    const { data } = snapshot
    const others = (data.doors ?? []).filter(({ id }) => id !== door.id)

    commit({ ...data, doors: [...others, door] }, door.id)
  }
  const removeDoor = (id: string) => {
    const { data } = snapshot

    commit({ ...data, doors: (data.doors ?? []).filter(door => door.id !== id), airlocks: (data.airlocks ?? []).filter(({ doorIds }) => doorIds.includes(id) === false) }, null)
  }
  const setAirlock = (airlock: AirlockDefinition) => {
    const { data } = snapshot

    commit({ ...data, airlocks: [...(data.airlocks ?? []).filter(({ id }) => id !== airlock.id), airlock] })
  }
  const removeAirlock = (id: string) => commit({ ...snapshot.data, airlocks: (snapshot.data.airlocks ?? []).filter(airlock => airlock.id !== id) })
  const previewDoor = (id: string) => {
    if (snapshot.play === false) {
      for (const listener of previewListeners) {
        listener(id)
      }
    }
  }
  const subscribeDoorPreview = (listener: (id: string) => void) => {
    previewListeners.add(listener)
    return () => { previewListeners.delete(listener) }
  }
  const replace = (data: MapDescription) => commit(structuredClone(data), null)
  const getSnapshot = () => snapshot

  return { setDoor, removeDoor, setAirlock, removeAirlock, previewDoor, subscribeDoorPreview, setItem, setInteraction, setLight, addLight, setPlay, setWorkLight, subscribe, getSnapshot, select, setTransform, addModel, duplicate, remove, undo, redo, setMode, setSnap, setCeilingsVisible, setWallsVisible, setTopView, setRoom, addRoom, setSpawn, replace }
}

export type EditorDocument = ReturnType<typeof createEditorDocument>
