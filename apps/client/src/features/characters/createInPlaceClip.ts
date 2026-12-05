import { type AnimationClip, type Object3D } from 'three'

import { type CharacterDefinition } from './CharacterDefinition'

type Input = { clip: AnimationClip; object: Object3D; rootMotion: CharacterDefinition['rootMotion'] }

export const createInPlaceClip = ({ clip, object, rootMotion: { node, horizontalAxes } }: Input) => {
  const result = clip.clone()
  const root = object.getObjectByName(node)
  const axes = ['x', 'y', 'z'] as const

  if (root !== undefined) {
    for (const track of result.tracks) {
      if (track.name === `${root.name}.position` || track.name === `${root.uuid}.position`) {
        for (let index = 0; index < track.values.length; index += 3) {
          for (const [component, axis] of axes.entries()) {
            if (horizontalAxes[axis]) {
              track.values[index + component] = root.position[axis]
            }
          }
        }
      }
    }
  }
  return result
}
