import { type Inventory } from './Inventory'
import config from './inventoryConfig.json'
import { ITEM_CATALOG } from '../items/itemCatalog'
import icons from '../items/icons.json'

type Input = { container: HTMLElement; canvas: HTMLCanvasElement; inventory: Inventory; canOpen: () => boolean; canSelect: () => boolean; onOpen: () => void }
type Drag = { index: number; stackId: string; count: number }

export const createInventoryUI = ({ container, canvas, inventory, canOpen, canSelect, onOpen }: Input) => {
  const root = document.createElement('div')
  const hotbar = document.createElement('div')
  const dialog = document.createElement('section')
  const heading = document.createElement('h2')
  const grid = document.createElement('div')
  const help = document.createElement('p')
  const selectedName = document.createElement('p')
  const iconUrls = new Map(Object.entries(icons))
  const inventoryButtons: HTMLButtonElement[] = []
  const hotbarButtons: HTMLButtonElement[] = []
  let open = false
  let playing = false
  let disposed = false
  let wasLocked = false
  let drag: Drag | undefined
  let nameSeconds = 0
  let previousSelection = ''
  const close = (restorePointer: boolean) => {
    open = false
    drag = undefined
    dialog.hidden = true
    dialog.removeAttribute('aria-modal')
    if (restorePointer && wasLocked && playing && canOpen() && document.hasFocus() && document.hidden === false) {
      canvas.focus({ preventScroll: true })
      void canvas.requestPointerLock().then(() => {
        if ((disposed || open || playing === false) && document.pointerLockElement === canvas) {
          document.exitPointerLock()
        }
      }).catch(() => {
        // Browsers can require a new canvas click after Escape.
      })
    }
    wasLocked = false
  }
  const toggle = () => {
    if (open) {
      close(true)
    } else if (canOpen()) {
      wasLocked = document.pointerLockElement === canvas
      open = true
      onOpen()
      dialog.hidden = false
      dialog.setAttribute('aria-modal', 'true')
      if (wasLocked) {
        document.exitPointerLock()
      }
      dialog.focus({ preventScroll: true })
    }
  }
  const keyDown = (event: KeyboardEvent) => {
    const { code, repeat, ctrlKey, altKey, metaKey, target } = event
    const editing = target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))

    if (playing && code === 'Tab' && editing === false && ctrlKey === false && altKey === false && metaKey === false && (open || canOpen())) {
      event.preventDefault()
    }
    if (playing && repeat === false && ctrlKey === false && altKey === false && metaKey === false && editing === false) {
      if (code === 'Tab' && (open || canOpen())) {
        event.preventDefault()
        event.stopPropagation()
        toggle()
      } else if (code === 'Escape' && open) {
        event.preventDefault()
        event.stopPropagation()
        close(true)
      } else if (/^Digit[1-8]$/.test(code) && open === false && canSelect()) {
        event.preventDefault()
        inventory.select(Number(code.slice(-1)) - 1)
      }
    }
  }
  const wheel = (event: WheelEvent) => {
    if (playing && open === false && canSelect() && event.deltaY !== 0) {
      const { selectedHotbar, hotbar } = inventory.getSnapshot()

      event.preventDefault()
      inventory.select((selectedHotbar + Math.sign(event.deltaY) + hotbar.length) % hotbar.length)
    }
  }
  const startDrag = (event: DragEvent, index: number | null) => {
    const stack = index === null ? null : inventory.getSnapshot().slots[index]

    if (open && index !== null && stack !== undefined && stack !== null && event.dataTransfer !== null) {
      drag = { index, stackId: stack.stackId, count: event.shiftKey ? Math.max(1, Math.floor(stack.count / 2)) : stack.count }
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData('text/plain', stack.itemId)
    } else {
      event.preventDefault()
    }
  }
  const drop = (event: DragEvent, index: number, destination: 'inventory' | 'hotbar') => {
    const source = drag === undefined ? undefined : inventory.getSnapshot().slots[drag.index]

    event.preventDefault()
    if (open && drag !== undefined && source !== undefined && source !== null && source.stackId === drag.stackId && source.count >= drag.count) {
      if (destination === 'inventory') {
        inventory.move(drag.index, index, drag.count)
      } else {
        inventory.assignHotbar(index, drag.index)
      }
    }
    drag = undefined
  }
  const renderSlot = (button: HTMLButtonElement, index: number | null, number?: number) => {
    const stack = index === null ? null : inventory.getSnapshot().slots[index]
    const definition = stack === undefined || stack === null ? undefined : ITEM_CATALOG.get(stack.itemId)
    const numberLabel = document.createElement('small')

    button.replaceChildren()
    button.draggable = stack !== undefined && stack !== null
    numberLabel.className = 'slot-number'
    numberLabel.textContent = number === undefined ? '' : String(number)
    button.append(numberLabel)
    button.title = definition === undefined || stack === undefined || stack === null ? 'Пустая ячейка' : `${definition.name}\n${definition.description}\nКоличество: ${stack.count} / ${definition.maxStack}`
    button.setAttribute('aria-label', button.title)
    if (definition !== undefined && stack !== undefined && stack !== null) {
      const iconUrl = iconUrls.get(definition.iconId)
      const count = document.createElement('span')

      if (iconUrl !== undefined) {
        const image = document.createElement('img')

        image.src = new URL(iconUrl, new URL(import.meta.env.BASE_URL, document.baseURI)).href
        image.alt = definition.name
        image.draggable = false
        button.append(image)
      }
      count.className = 'slot-count'
      count.textContent = String(stack.count)
      button.append(count)
    }
  }
  const render = () => {
    const { slots, hotbar, selectedHotbar } = inventory.getSnapshot()
    const index = hotbar[selectedHotbar]
    const stack = index === undefined || index === null ? null : slots[index]
    const definition = stack === undefined || stack === null ? undefined : ITEM_CATALOG.get(stack.itemId)
    const selection = `${selectedHotbar}:${definition?.itemId ?? ''}`

    for (const [index, button] of inventoryButtons.entries()) {
      renderSlot(button, index)
    }
    for (const [index, button] of hotbarButtons.entries()) {
      renderSlot(button, hotbar[index] ?? null, index + 1)
      button.classList.toggle('selected', index === selectedHotbar)
      button.setAttribute('aria-pressed', String(index === selectedHotbar))
    }
    if (selection !== previousSelection) {
      selectedName.textContent = definition?.name ?? ''
      nameSeconds = definition === undefined ? 0 : config.selectedNameSeconds
      previousSelection = selection
    }
  }
  const unsubscribe = inventory.subscribe(render)
  const setPlay = (next: boolean) => {
    playing = next
    root.hidden = next === false
    if (next === false) {
      close(false)
    }
  }
  const update = (deltaSeconds: number) => {
    nameSeconds = Math.max(0, nameSeconds - deltaSeconds)
    selectedName.hidden = nameSeconds === 0 || open
  }
  const dispose = () => {
    disposed = true
    close(false)
    unsubscribe()
    window.removeEventListener('keydown', keyDown, true)
    canvas.removeEventListener('wheel', wheel)
    root.remove()
  }

  root.className = 'inventory-ui'
  root.hidden = true
  hotbar.className = 'hotbar'
  hotbar.setAttribute('aria-label', 'Быстрый доступ')
  dialog.className = 'inventory-dialog'
  dialog.hidden = true
  dialog.tabIndex = -1
  dialog.setAttribute('role', 'dialog')
  dialog.setAttribute('aria-label', 'Инвентарь')
  heading.textContent = 'Инвентарь'
  grid.className = 'inventory-grid'
  grid.style.gridTemplateColumns = `repeat(${config.columns}, var(--slot-size))`
  help.textContent = 'Tab / Esc — закрыть · Перетащите предмет · Shift + перетаскивание — половина · ПКМ — разделить · Перетащите на Hotbar для назначения'
  help.className = 'inventory-help'
  selectedName.className = 'hotbar-name'
  for (let index = 0; index < inventory.getSnapshot().slots.length; index += 1) {
    const button = document.createElement('button')

    button.className = 'inventory-slot'
    button.addEventListener('dragstart', event => startDrag(event, index))
    button.addEventListener('dragover', event => event.preventDefault())
    button.addEventListener('drop', event => drop(event, index, 'inventory'))
    button.addEventListener('dragend', () => { drag = undefined })
    button.addEventListener('contextmenu', event => {
      const { slots } = inventory.getSnapshot()
      const stack = slots[index]
      const empty = slots.indexOf(null)

      event.preventDefault()
      if (open && stack !== undefined && stack !== null && stack.count > 1 && empty >= 0) {
        inventory.split(index, empty, Math.floor(stack.count / 2))
      }
    })
    inventoryButtons.push(button)
    grid.append(button)
  }
  for (let index = 0; index < inventory.getSnapshot().hotbar.length; index += 1) {
    const button = document.createElement('button')

    button.className = 'inventory-slot'
    button.addEventListener('click', () => inventory.select(index))
    button.addEventListener('dragstart', event => startDrag(event, inventory.getSnapshot().hotbar[index] ?? null))
    button.addEventListener('dragover', event => event.preventDefault())
    button.addEventListener('drop', event => drop(event, index, 'hotbar'))
    button.addEventListener('dragend', () => { drag = undefined })
    button.addEventListener('contextmenu', event => {
      event.preventDefault()
      if (open) {
        inventory.assignHotbar(index, null)
      }
    })
    hotbarButtons.push(button)
    hotbar.append(button)
  }
  dialog.append(heading, grid, help)
  root.append(hotbar, dialog, selectedName)
  container.append(root)
  window.addEventListener('keydown', keyDown, true)
  canvas.addEventListener('wheel', wheel, { passive: false })
  render()
  return { isOpen: () => open, setPlay, update, dispose }
}
