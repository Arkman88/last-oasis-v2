export type CharacterState = 'idle' | 'walk' | 'run' | 'jump' | 'death'
export type CharacterAnimation = {
  clip: string
  playbackSpeed: number
  groundOffsetMeters: number
  referenceSpeedMetersPerSecond?: number
}
export type CharacterDefinition = {
  id: string
  assetId: string
  scale: number
  orientationRadians: { x: number; y: number; z: number }
  visualOffsetMeters: { x: number; y: number; z: number }
  animations: Record<CharacterState, CharacterAnimation>
  transitionSeconds: number
  rootMotion: { node: string; horizontalAxes: Readonly<Record<'x' | 'y' | 'z', boolean>> }
}
