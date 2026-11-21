// Highlights the last move on the 3D board: both squares glow (the same green as the 2D board's
// last-move squares, so the two match when the camera lands overhead), and as the move lands a
// ring ripples out from the destination while a short burst of light flares over it.
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import type { SetAnimation } from './ChessSet3D.tsx'

const RESTING_OPACITY = 0.45 // same as the 2D board's highlight
const SQUARE = 2.5 // model units per square
const RIPPLE_SECONDS = 0.8
const FLASH_INTENSITY = 30

type Props = {
  color: string // the theme's highlight colour (the 2D board uses the same one)
  from: [number, number] // square centres in model units
  to: [number, number]
  animation: RefObject<SetAnimation>
}

/** Mount with a new `key` for each move, so its animation starts from the beginning. */
export default function LastMoveHighlight({ color, from, to, animation }: Props) {
  // Unlit materials: the scene's lights and shadows don't change their colour, so they read as a
  // glow in 3D and blend exactly like the 2D board's highlight at the end of the flight.
  const fromMat = useMemo(() => glowMaterial(color, RESTING_OPACITY), [color])
  const toMat = useMemo(() => glowMaterial(color, 0.9), [color])
  const rippleMat = useMemo(() => glowMaterial(color, 0), [color])
  const ripple = useRef<THREE.Mesh>(null)
  const flash = useRef<THREE.PointLight>(null)
  const age = useRef(0)

  useFrame((_, delta) => {
    age.current += delta
    const t = Math.min(1, age.current / RIPPLE_SECONDS) // 0 -> 1 over the landing animation
    const fade = 1 - t
    // The destination starts bright and settles to the resting highlight.
    toMat.opacity = RESTING_OPACITY + (0.9 - RESTING_OPACITY) * fade * fade
    // The ring grows from the square's centre to just past its edges, fading as it goes.
    ripple.current?.scale.setScalar(0.4 + 1.3 * (1 - fade * fade))
    rippleMat.opacity = 0.7 * fade
    // The light flares and dies away; it also fades out as the scene goes flat for the 2D board.
    if (flash.current) flash.current.intensity = FLASH_INTENSITY * fade ** 3 * (1 - animation.current.flat)
  })

  return (
    <group>
      <Square at={from} material={fromMat} />
      <Square at={to} material={toMat} />
      <mesh ref={ripple} position={[to[0], 0.02, to[1]]} rotation-x={-Math.PI / 2} material={rippleMat} renderOrder={3}>
        <ringGeometry args={[SQUARE * 0.42, SQUARE * 0.5, 48]} />
      </mesh>
      {/* Positioned just above the board; it lights up the sides of the nearby pieces. */}
      <pointLight ref={flash} position={[to[0], 2.5, to[1]]} color={color} intensity={0} distance={4} decay={2} />
    </group>
  )
}

function Square({ at, material }: { at: [number, number]; material: THREE.Material }) {
  // Sits just above the engraved notation layer (0.005), below pieces and move dots.
  return (
    <mesh position={[at[0], 0.01, at[1]]} rotation-x={-Math.PI / 2} material={material} renderOrder={2}>
      <planeGeometry args={[SQUARE, SQUARE]} />
    </mesh>
  )
}

function glowMaterial(color: string, opacity: number) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })
}
