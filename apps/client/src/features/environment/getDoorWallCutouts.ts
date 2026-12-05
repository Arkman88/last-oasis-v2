import { Box3, Matrix4, Quaternion, Vector3 } from 'three'

import definitions from '../doors/doorDefinitions.json'
import { type MapDescription } from './MapDescription'

type Input = Pick<MapDescription, 'doors' | 'doorDefinitions'> & { roomId: string }

export const getDoorWallCutouts = ({ roomId, doors, doorDefinitions = definitions }: Input) => {
  const cutouts: Box3[] = []

  for (const { definitionId, connection: { fromRoomId, toRoomId, portal }, side } of doors ?? []) {
    const definition = doorDefinitions.find(({ id }) => id === definitionId)

    if (definition !== undefined && (roomId === fromRoomId || roomId === toRoomId)) {
      const bounds = new Box3()
      const position = new Vector3(portal.axis === 'x' ? portal.coordinate : (portal.start + portal.end) / 2, 0,
        portal.axis === 'z' ? portal.coordinate : (portal.start + portal.end) / 2)
      const rotation = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0),
        (portal.axis === 'x' ? Math.PI / 2 : 0) + (side === -1 ? Math.PI : 0))
      const matrix = new Matrix4().compose(position, rotation, new Vector3(1, 1, 1))

      for (const { center, size } of definition.frame) {
        bounds.union(new Box3().setFromCenterAndSize(new Vector3().fromArray(center), new Vector3().fromArray(size)))
      }
      // A complete metal module replaces concrete across its entire fixed housing.
      if (bounds.isEmpty() === false) {
        cutouts.push(bounds.applyMatrix4(matrix))
      }
    }
  }
  return cutouts
}
