import { type InteractionTarget } from './interactionTypes'

export const createInteractionHud = (container: HTMLElement) => {
  const root = document.createElement('div')
  const crosshair = document.createElement('span')
  const prompt = document.createElement('div')
  const feedback = document.createElement('p')
  let previousTarget: InteractionTarget | undefined
  let messageSeconds = 0
  const update = (active: boolean, target: InteractionTarget | undefined, deltaSeconds: number) => {
    const changed = target?.instanceId !== previousTarget?.instanceId || target?.name !== previousTarget?.name
      || target?.actions.length !== previousTarget?.actions.length
      || target?.actions.some(({ id, label, available, reason }, index) => {
        const previous = previousTarget?.actions[index]

        return id !== previous?.id || label !== previous?.label || available !== previous?.available || reason !== previous?.reason
      }) === true

    root.hidden = active === false
    prompt.hidden = target === undefined
    if (changed) {
      prompt.textContent = target === undefined ? '' : [target.name, ...target.actions.map(({ label, available, reason }, index) =>
        `${index === 0 ? 'E — ' : ''}${label}${available ? '' : ` · ${reason}`}`)].join('\n')
      previousTarget = target
    }
    messageSeconds = active ? Math.max(0, messageSeconds - deltaSeconds) : 0
    feedback.hidden = messageSeconds === 0
  }
  const showMessage = (message: string) => {
    feedback.textContent = message
    messageSeconds = 3
  }
  const dispose = () => root.remove()

  root.className = 'interaction-hud'
  root.hidden = true
  crosshair.className = 'interaction-crosshair'
  crosshair.setAttribute('aria-hidden', 'true')
  prompt.className = 'interaction-prompt'
  feedback.className = 'interaction-feedback'
  feedback.setAttribute('role', 'status')
  root.append(crosshair, prompt, feedback)
  container.append(root)
  return { update, showMessage, dispose }
}
