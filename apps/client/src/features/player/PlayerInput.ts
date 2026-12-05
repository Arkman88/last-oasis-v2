export class PlayerInput {
  readonly keys = new Set<string>()
  private readonly movementKeys = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight'])
  private actionIndex: number | undefined
  private dropPressed = false
  private usePressed = false
  private readonly heldActions = new Set<string>()
  readonly reset = () => {
    this.keys.clear()
    this.heldActions.clear()
    this.actionIndex = undefined
    this.dropPressed = false
    this.usePressed = false
  }
  consumeInteraction() {
    const index = this.actionIndex

    this.actionIndex = undefined
    return index
  }
  consumeItemActions() {
    const drop = this.dropPressed
    const use = this.usePressed

    this.dropPressed = false
    this.usePressed = false
    return { drop, use }
  }
  private readonly pointerDown = ({ button }: PointerEvent) => {
    if (button === 0 && this.canInteract()) {
      this.usePressed = true
    }
  }
  private readonly focus = () => this.canvas.focus({ preventScroll: true })
  private readonly keyDown = ({ code, repeat, ctrlKey, altKey, metaKey }: KeyboardEvent) => {
    const index = code === 'KeyE' ? 0 : undefined

    if (index !== undefined && repeat === false && this.heldActions.has(code) === false && ctrlKey === false && altKey === false && metaKey === false) {
      this.heldActions.add(code)
      if (this.canInteract()) {
        this.actionIndex = index
      }
    }
    if (code === 'KeyG' && repeat === false && ctrlKey === false && altKey === false && metaKey === false && this.canInteract()) {
      this.dropPressed = true
    }
    if (this.movementKeys.has(code) && this.canInteract() && ctrlKey === false && altKey === false && metaKey === false) {
      this.keys.add(code)
    }
  }
  private readonly keyUp = ({ code }: KeyboardEvent) => {
    this.keys.delete(code)
    this.heldActions.delete(code)
  }
  constructor(private readonly canvas: HTMLCanvasElement, private readonly canInteract: () => boolean) {
    canvas.addEventListener('pointerdown', this.focus)
    canvas.addEventListener('pointerdown', this.pointerDown)
    canvas.addEventListener('keydown', this.keyDown)
    window.addEventListener('keyup', this.keyUp)
    window.addEventListener('blur', this.reset)
    canvas.addEventListener('blur', this.reset)
    document.addEventListener('visibilitychange', this.reset)
    document.addEventListener('pointerlockchange', this.reset)
  }
  dispose() {
    this.canvas.removeEventListener('pointerdown', this.focus)
    this.canvas.removeEventListener('pointerdown', this.pointerDown)
    this.canvas.removeEventListener('keydown', this.keyDown)
    window.removeEventListener('keyup', this.keyUp)
    window.removeEventListener('blur', this.reset)
    this.canvas.removeEventListener('blur', this.reset)
    document.removeEventListener('visibilitychange', this.reset)
    document.removeEventListener('pointerlockchange', this.reset)
    this.reset()
  }
}
