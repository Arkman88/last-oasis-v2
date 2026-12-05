import { type DoorRuntime } from './doorTypes'

export const getDoorUnavailableReason = ({ definition, state }: DoorRuntime, opening: boolean) => state.fault ? 'Неисправность'
  : opening && state.locked ? 'Заперто'
    : definition.requiresPower && state.powered === false ? 'Нет питания' : ''
