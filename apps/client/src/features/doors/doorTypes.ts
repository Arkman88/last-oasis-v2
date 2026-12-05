import { type RoomConnection } from '../rooms/buildRoomGraph'

export type DoorBox = { readonly center: readonly number[]; readonly size: readonly number[] }
export type DoorLeaf = {
  readonly nodeName: string
  readonly motion: string
  readonly axis: readonly number[]
  readonly direction: number
  readonly travel: number // radians for rotation, meters for translation
  readonly closedPosition: readonly number[] // node pivot in the asset root
  readonly jambClearanceMeters: number // hinge hardware may overlap its host jamb inside this radius
  readonly collider: DoorBox // node-local simplified leaf
}
export type DoorDefinition = {
  readonly id: string
  readonly name: string
  readonly assetId: string
  readonly openingWidthMeters: number
  readonly openingHeightMeters: number
  readonly openingSeconds: number
  readonly closingSeconds: number
  readonly requiresPower: boolean
  readonly opaque: boolean
  readonly leaves: readonly DoorLeaf[]
  readonly frame: readonly DoorBox[]
}
export type DoorState = {
  phase: 'closed' | 'opening' | 'open' | 'closing'
  progress: number
  locked: boolean
  powered: boolean
  fault: boolean
  requestedOpen: boolean
  indication: string
}
export type DoorInstance = {
  readonly id: string
  readonly definitionId: string
  readonly connection: RoomConnection
  readonly side: 1 | -1
  readonly direction: 1 | -1
  readonly initial: { readonly open: boolean; readonly locked: boolean; readonly powered: boolean; readonly fault: boolean }
}
export type AirlockDefinition = {
  readonly id: string
  readonly doorIds: readonly [string, string]
  readonly chamberRoomId: string
  readonly switchDelaySeconds: number
}
export type DoorRuntime = { instance: DoorInstance; definition: DoorDefinition; state: DoorState }
