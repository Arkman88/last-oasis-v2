import { Mesh, MeshBasicMaterial, SphereGeometry, Raycaster, Vector2, Vector3, type Intersection, type PerspectiveCamera, type Scene } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { TransformControls } from 'three/addons/controls/TransformControls.js'

import { createLightSelection } from './createLightSelection'
import { type createMap } from '../environment/createMap'
import { type EditorDocument } from './createEditorDocument'

type Input = {
  canvas: HTMLCanvasElement
  camera: PerspectiveCamera
  scene: Scene
  document: EditorDocument
  getMap: () => ReturnType<typeof createMap> | undefined
}

export const createEditorControls = ({ canvas, camera, scene, document, getMap }: Input) => {
  const { data: { rooms, wallThicknessMeters } } = document.getSnapshot()
  const minX = Math.min(...rooms.map(({ position, size }) => (position[0] ?? 0) - (size[0] ?? 0) / 2 - wallThicknessMeters))
  const maxX = Math.max(...rooms.map(({ position, size }) => (position[0] ?? 0) + (size[0] ?? 0) / 2 + wallThicknessMeters))
  const minZ = Math.min(...rooms.map(({ position, size }) => (position[1] ?? 0) - (size[1] ?? 0) / 2 - wallThicknessMeters))
  const maxZ = Math.max(...rooms.map(({ position, size }) => (position[1] ?? 0) + (size[1] ?? 0) / 2 + wallThicknessMeters))
  const centerX = rooms.length > 0 ? (minX + maxX) / 2 : 0
  const centerZ = rooms.length > 0 ? (minZ + maxZ) / 2 : 0
  const span = rooms.length > 0 ? Math.max(maxX - minX, maxZ - minZ, 10) : 10
  const viewDistance = span / (2 * Math.tan(camera.fov * Math.PI / 360) * Math.min(camera.aspect, 1)) * 1.2
  const orbit = new OrbitControls(camera, canvas)
  const transform = new TransformControls(camera, canvas)
  const helper = transform.getHelper()
  const raycaster = new Raycaster()
  const pointer = new Vector2()
  const down = new Vector2()
  const spawnGeometry = new SphereGeometry(0.15, 12, 8)
  const spawnMaterial = new MeshBasicMaterial({ color: 0x75ff90, depthTest: false })
  const spawnMarker = new Mesh(spawnGeometry, spawnMaterial)
  const lightSelection = createLightSelection()
  const editPosition = camera.position.clone()
  const editQuaternion = camera.quaternion.clone()
  const editUp = camera.up.clone()
  const savedPosition = new Vector3()
  const savedTarget = new Vector3()
  let active = true
  let topViewActive = false
  let usedGizmo = false
  const sync = () => {
    const { data, selectedId, mode, snap, ceilingsVisible, wallsVisible, topView } = document.getSnapshot()
    const runtime = getMap()
    const light = data.lights?.find(({ id }) => id === selectedId)
    const isRoom = data.rooms.some(({ id }) => id === selectedId)
    const isDoor = data.doors?.some(({ id }) => id === selectedId) ?? false
    const object = selectedId === null || isRoom || isDoor ? undefined : runtime?.objects.get(selectedId)

    spawnMarker.position.set(data.spawn.x, data.spawn.y, data.spawn.z)
    if (topView !== topViewActive) {
      if (topView) {
        savedPosition.copy(camera.position)
        savedTarget.copy(orbit.target)
        camera.position.set(orbit.target.x, orbit.target.y + Math.max(camera.position.distanceTo(orbit.target), 10), orbit.target.z + 0.001)
      } else {
        camera.position.copy(savedPosition)
        orbit.target.copy(savedTarget)
      }
      topViewActive = topView
      orbit.enableRotate = topView === false
      orbit.update()
    }

    transform.setMode(light !== undefined && mode === 'scale' ? 'translate' : mode)
    transform.setTranslationSnap(snap ? 0.25 : null)
    transform.setRotationSnap(snap ? Math.PI / 12 : null)
    if (object !== undefined) {
      if (transform.object !== object) {
        transform.attach(object)
      }
    } else {
      transform.detach()
    }
    for (const wall of runtime?.walls ?? []) {
      wall.visible = wallsVisible
    }
    for (const ceiling of runtime?.ceilings ?? []) {
      ceiling.visible = ceilingsVisible
    }
  }
  const onDragging = () => {
    orbit.enabled = active && transform.dragging === false
    if (transform.dragging) {
      usedGizmo = true
    }
  }
  const onCommit = () => {
    const { object } = transform
    const { selectedId } = document.getSnapshot()

    if (active && object !== undefined && selectedId !== null) {
      document.setTransform(selectedId, {
        position: object.position.toArray(),
        rotation: [object.rotation.x, object.rotation.y, object.rotation.z],
        scale: object.scale.toArray().map(value => value === 0 ? 0.001 : value),
      })
    }
  }
  const onPointerDown = ({ clientX, clientY }: PointerEvent) => {
    down.set(clientX, clientY)
    usedGizmo = transform.dragging
  }
  const onPointerUp = ({ clientX, clientY, button }: PointerEvent) => {
    const runtime = getMap()
    const rect = canvas.getBoundingClientRect()
    const moved = Math.hypot(clientX - down.x, clientY - down.y)

    if (active && runtime !== undefined && button === 0 && moved < 4 && usedGizmo === false && transform.axis === null) {
      const hits: Intersection[] = []
      let selectedId: string | null = null

      pointer.set((clientX - rect.left) / rect.width * 2 - 1, -(clientY - rect.top) / rect.height * 2 + 1)
      raycaster.setFromCamera(pointer, camera)
      // Hidden ceilings must not intercept selection.
      runtime.root.updateMatrixWorld(true)
      raycaster.intersectObject(runtime.root, true, hits)
      for (const hit of hits) {
        let object = hit.object
        let visible = true
        let id: string | null = null

        while (object.parent !== null && object !== runtime.root) {
          const instanceId: unknown = object.userData.instanceId

          visible = visible && object.visible
          if (typeof instanceId === 'string' && runtime.objects.has(instanceId)) {
            id = instanceId
          }
          object = object.parent
        }
        if (visible) {
          selectedId = id
          break
        }
      }
      document.select(selectedId)
    }
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const { target, ctrlKey, metaKey, code, shiftKey, altKey } = event
    const editingText = target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

    if (active && editingText === false && transform.dragging === false && altKey === false) {
      if (ctrlKey || metaKey) {
        if (code === 'KeyZ') {
          event.preventDefault()
          if (shiftKey) {
            document.redo()
          } else {
            document.undo()
          }
        } else if (code === 'KeyY') {
          event.preventDefault()
          document.redo()
        } else if (code === 'KeyD') {
          event.preventDefault()
          document.duplicate()
        }
      } else if (code === 'Delete' || code === 'Backspace') {
        event.preventDefault()
        document.remove()
      } else if (code === 'KeyW') {
        document.setMode('translate')
      } else if (code === 'KeyE') {
        document.setMode('rotate')
      } else if (code === 'KeyR') {
        document.setMode('scale')
      }
    }
  }
  const update = () => {
    if (active) {
      const { data, selectedId } = document.getSnapshot()
      const definition = data.lights?.find(({ id }) => id === selectedId)
      const object = selectedId === null ? undefined : getMap()?.objects.get(selectedId)

      if (orbit.enabled) {
        orbit.update()
      }
      lightSelection.root.visible = false
      if (definition !== undefined && object !== undefined) {
        lightSelection.update({ definition, object })
      }
    }
  }
  const setActive = (next: boolean) => {
    if (active !== next) {
      active = next
      orbit.enabled = next
      transform.enabled = next
      if (next) {
        camera.position.copy(editPosition)
        camera.quaternion.copy(editQuaternion)
        camera.up.copy(editUp)
        orbit.connect(canvas)
        transform.connect(canvas)
        scene.add(helper, spawnMarker, lightSelection.root)
        sync()
        orbit.update()
      } else {
        editPosition.copy(camera.position)
        editQuaternion.copy(camera.quaternion)
        editUp.copy(camera.up)
        orbit.disconnect()
        transform.disconnect()
        helper.removeFromParent()
        spawnMarker.removeFromParent()
        lightSelection.root.removeFromParent()
      }
    }
  }
  const dispose = () => {
    canvas.removeEventListener('pointerdown', onPointerDown)
    canvas.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('keydown', onKeyDown)
    transform.removeEventListener('dragging-changed', onDragging)
    transform.removeEventListener('mouseUp', onCommit)
    transform.detach()
    lightSelection.dispose()
    spawnMarker.removeFromParent()
    spawnGeometry.dispose()
    spawnMaterial.dispose()
    helper.removeFromParent()
    transform.dispose()
    orbit.dispose()
  }

  camera.position.set(centerX, viewDistance, centerZ + viewDistance * 0.35)
  orbit.target.set(centerX, 0, centerZ)
  orbit.enableDamping = true
  orbit.minDistance = 0.5
  orbit.maxDistance = Math.max(80, viewDistance * 2)
  orbit.update()
  spawnMarker.renderOrder = 1
  scene.add(helper, spawnMarker, lightSelection.root)
  transform.addEventListener('dragging-changed', onDragging)
  transform.addEventListener('mouseUp', onCommit)
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointerup', onPointerUp)
  window.addEventListener('keydown', onKeyDown)
  sync()
  return { sync, update, setActive, dispose }
}
