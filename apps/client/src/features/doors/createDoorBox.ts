import { Box3, Vector3 } from 'three'

import { type DoorBox } from './doorTypes'

export const createDoorBox = ({ center, size }: DoorBox) => new Box3().setFromCenterAndSize(
  new Vector3(center[0], center[1], center[2]), new Vector3(size[0], size[1], size[2]),
)
