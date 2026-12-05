import { createInventoryUI } from '../features/inventory/createInventoryUI'
import { createItemActions } from '../features/items/createItemActions'
import { createInteractionTargeting } from '../features/interaction/createInteractionTargeting'
import { createInteractionHud } from '../features/interaction/createInteractionHud'
import { AmbientLight, Color, PCFSoftShadowMap, Scene, WebGLRenderer } from 'three'

import { createThirdPersonCamera } from '../features/camera/createThirdPersonCamera'
import { createCameraInput } from '../features/camera/createCameraInput'
import { createCameraCollision } from '../features/camera/createCameraCollision'
import { selectedMap } from './selectedMap'
import manifest from '../../../../assets/manifest.json'
import { AssetManager } from '../features/assets/AssetManager'
import { createEditorControls } from '../features/editor/createEditorControls'
import { type EditorDocument } from '../features/editor/createEditorDocument'
import { parseMapDocument } from '../features/editor/parseMapDocument'
import { createRoomWorld } from '../features/rooms/createRoomWorld'
import survivorJake from '../features/characters/survivorJake.json'
import lightingConfig from '../features/lighting/lightingConfig.json'
import { createPlayerController } from '../features/player/createPlayerController'
import { FrameStutterDiagnostics } from '../features/diagnostics/FrameStutterDiagnostics'
import { createPerformancePanel } from '../features/diagnostics/createPerformancePanel'

type Input = { container: HTMLElement; onError: (message: string) => void; editor: EditorDocument | undefined }

export const createScene = ({ container, onError, editor }: Input) => {
  const timeline = new FrameStutterDiagnostics()
  const canvas = document.createElement('canvas')
  const renderer = new WebGLRenderer({ canvas, antialias: true })
  const scene = new Scene()
  const camera = createThirdPersonCamera()
  const workLight = new AmbientLight('#ffffff', lightingConfig.workLightIntensity)
  const interactionHud = createInteractionHud(container)
  let inventoryUI: ReturnType<typeof createInventoryUI> | undefined
  let itemActions: ReturnType<typeof createItemActions> | undefined
  let targeting: ReturnType<typeof createInteractionTargeting> | undefined
  let assets: AssetManager | undefined
  let room: ReturnType<typeof createRoomWorld> | undefined
  let player: ReturnType<typeof createPlayerController> | undefined
  let cameraInput: ReturnType<typeof createCameraInput> | undefined
  let diagnostics: ReturnType<typeof createPerformancePanel> | undefined
  let editorControls: ReturnType<typeof createEditorControls> | undefined
  let unsubscribeDoorPreview: (() => void) | undefined
  let unsubscribeEditor: (() => void) | undefined
  let play = false
  let disposed = false
  let contextLost = false
  let previousTimeMilliseconds: number | null = null
  const canInteract = () => play && inventoryUI?.isOpen() === false && room?.canMove() === true && document.pointerLockElement === canvas
    && document.activeElement === canvas && document.hasFocus() && document.hidden === false && diagnostics?.isOpen() === false
    && document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]') === null
  const resetClock = () => {
    previousTimeMilliseconds = null
    timeline.resetFrameClock()
  }
  const resize = () => {
    const { width, height } = container.getBoundingClientRect()

    if (width > 0 && height > 0) {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      renderer.setSize(width, height, false)
      camera.resize(width, height)
    }
    resetClock()
  }
  const observer = new ResizeObserver(resize)
  const onContextLost = (event: Event) => {
    event.preventDefault()
    contextLost = true
    renderer.setAnimationLoop(null)
    onError('Графический контекст потерян. Перезагрузите страницу.')
  }
  const setPlay = (next: boolean) => {
    if (play !== next && room !== undefined && assets !== undefined) {
      room.setPlay(next)
      if (next) {
        editorControls?.setActive(false)
        try {
          player = createPlayerController({ assets, character: survivorJake, canvas, canInteract, colliders: room.colliders, spawn: room.spawn })
          cameraInput = createCameraInput({ canvas, camera, isEnabled: () => inventoryUI?.isOpen() === false })
          scene.add(player.mesh)
          player.update(0, camera.movementForward())
          camera.setCollision(createCameraCollision(room.colliders))
          camera.snap(player.position, room.spawn.headingRadians)
          play = true
        } catch (cause) {
          cameraInput?.dispose()
          cameraInput = undefined
          player?.mesh.removeFromParent()
          player?.dispose()
          player = undefined
          room.setPlay(false)
          editorControls?.setActive(true)
          throw cause
        }
      } else {
        cameraInput?.dispose()
        cameraInput = undefined
        player?.mesh.removeFromParent()
        player?.dispose()
        player = undefined
        play = false
        editorControls?.setActive(true)
      }
      itemActions?.cancel()
      targeting?.clear()
      interactionHud.update(false, undefined, 0)
      resetClock()
    }
    inventoryUI?.setPlay(play)
    workLight.visible = play === false && (editor?.getSnapshot().workLight ?? false)
    for (const wall of room?.walls ?? []) {
      wall.visible = play || (editor?.getSnapshot().wallsVisible ?? true)
    }
    for (const ceiling of room?.ceilings ?? []) {
      ceiling.visible = play || (editor?.getSnapshot().ceilingsVisible ?? true)
    }
    canvas.setAttribute('aria-label', play ? 'Play. WASD — движение, Shift — бег, мышь — камера, Escape — курсор.' : 'Edit. Мышь — камера и выбор; W/E/R — трансформация.')
  }
  const dispose = () => {
    if (disposed === false) {
      disposed = true
      renderer.setAnimationLoop(null)
      observer.disconnect()
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', resetClock)
      canvas.removeEventListener('webglcontextlost', onContextLost)
      unsubscribeEditor?.()
      unsubscribeDoorPreview?.()
      editorControls?.dispose()
      cameraInput?.dispose()
      diagnostics?.dispose()
      targeting?.clear()
      interactionHud.dispose()
      inventoryUI?.dispose()
      itemActions?.dispose()
      player?.mesh.removeFromParent()
      player?.dispose()
      room?.dispose()
      assets?.dispose()
      scene.clear()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    }
  }

  try {
    const initialData = editor?.getSnapshot().data ?? parseMapDocument({ text: JSON.stringify(selectedMap), assetIds: new Set(manifest.map(({ assetId }) => assetId)) })

    assets = new AssetManager({ renderer, manifest })
    room = createRoomWorld(initialData, { assets, onError, timeline, initialPlay: editor === undefined, onChange: () => {
      if (disposed === false && play === false) {
        editorControls?.sync()
      }
    } })
    inventoryUI = createInventoryUI({
      container, canvas, inventory: room.worldState.inventory,
      canOpen: () => play && diagnostics?.isOpen() === false && document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]') === null,
      canSelect: canInteract, onOpen: () => itemActions?.cancel(),
    })
    itemActions = createItemActions({ assets, world: room, canInteract, onMessage: interactionHud.showMessage })
    targeting = createInteractionTargeting({ root: room.root, bindings: room.interactionBindings, registry: room.interactions })
    diagnostics = createPerformancePanel({
      container, scene, renderer, assets, timeline, getCharacterDiagnostics: () => player?.getDiagnostics(),
      getLightingDiagnostics: () => room?.lighting.getDiagnostics(), getRoomDiagnostics: includeResourceAudit => room?.getRoomDiagnostics(includeResourceAudit), getMode: () => play ? 'Play' : 'Edit',
    })
    canvas.tabIndex = 0
    scene.background = new Color(0x131a20)
    workLight.visible = false
    scene.add(room.root, workLight)
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = PCFSoftShadowMap
    if (editor !== undefined) {
      let currentData = initialData
      const rebuild = () => {
        const { data, play } = editor.getSnapshot()

        try {
          if (data !== currentData && assets !== undefined) {
            room?.update(data)
            currentData = data
          }
          setPlay(play)
          if (play === false) {
            editorControls?.sync()
          }
        } catch (cause) {
          onError(cause instanceof Error ? cause.message : String(cause))
          if (play) {
            editor.setPlay(false)
          }
        }
      }

      editorControls = createEditorControls({ canvas, camera: camera.camera, scene, document: editor, getMap: () => room })
      unsubscribeDoorPreview = editor.subscribeDoorPreview(id => { room?.previewDoor(id) })
      unsubscribeEditor = editor.subscribe(rebuild)
      rebuild()
    } else {
      setPlay(true)
    }
    container.append(canvas)
    observer.observe(container)
    window.addEventListener('resize', resize)
    document.addEventListener('visibilitychange', resetClock)
    canvas.addEventListener('webglcontextlost', onContextLost)
    resize()
    renderer.setAnimationLoop(timeMilliseconds => {
      if (disposed === false && contextLost === false && document.hidden === false) {
        let subsystemStarted = 0
        const deltaSeconds = previousTimeMilliseconds === null ? 0
          : Math.min(Math.max((timeMilliseconds - previousTimeMilliseconds) / 1000, 0), 0.05)

        previousTimeMilliseconds = timeMilliseconds
        if (play && player !== undefined) {
          room?.tick(player.position, deltaSeconds, camera.camera.position)
          subsystemStarted = performance.now()
          player.update(canInteract() ? deltaSeconds : 0, camera.movementForward())
          timeline.recordCpuTiming('player-update', subsystemStarted)
          subsystemStarted = performance.now()
          if (inventoryUI?.isOpen() === false) {
            camera.follow(player.position, deltaSeconds)
          }
          player.mesh.visible = camera.playerVisible()
          timeline.recordCpuTiming('camera-update', subsystemStarted)
          {
            const actionIndex = player.consumeInteraction()
            const { drop, use } = player.consumeItemActions()
            const active = canInteract()
            const target = active ? targeting?.update({ camera: camera.camera, position: player.position }) : undefined
            const action = actionIndex === undefined ? undefined : target?.actions[actionIndex]

            if (active === false) {
              targeting?.clear()
            }
            if (active && drop) {
              void itemActions?.drop({ position: player.position, forward: camera.movementForward() }).catch(cause => onError(cause instanceof Error ? cause.message : String(cause)))
            }
            if (active && use) {
              itemActions?.use()
            }
            if (active && action !== undefined) {
              const message = targeting?.execute(action.id)

              if (message !== undefined) {
                interactionHud.showMessage(message)
              }
            }
            interactionHud.update(active, target, deltaSeconds)
          }
        } else {
          room?.tick(room.spawn, deltaSeconds)
          editorControls?.update()
          interactionHud.update(false, undefined, deltaSeconds)
        }
        inventoryUI?.update(deltaSeconds)
        subsystemStarted = performance.now()
        renderer.render(scene, camera.camera)
        timeline.recordCpuTiming('renderer-render-cpu', subsystemStarted)
        timeline.recordRendererState(renderer.info.programs?.length ?? null, renderer.info.memory.textures, renderer.info.memory.geometries)
        diagnostics?.update(timeMilliseconds)
      }
    })
    return { dispose }
  } catch (cause) {
    dispose()
    throw cause
  }
}
