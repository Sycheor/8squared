// The red glow under a king in check (and checkmate), like the 2D board's. The glow is drawn with
// the same radial gradient as the 2D board's CSS, so the two match when the camera lands overhead;
// in 3D a soft red light also tints the pieces around the king.
import { useFrame } from '@react-three/fiber'
import { useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import type { SetAnimation } from './ChessSet3D.tsx'

const SQUARE = 2.5 // model units per square

/** The 2D board's check (or checkmate) gradient (src/styles/board-theme.css), painted onto a canvas. */
function glowTexture(mate: boolean) {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  // CSS "radial-gradient(circle ...)" on a square reaches its corners: radius = half-diagonal.
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, (size / 2) * Math.SQRT2)
  const stops: [number, string][] = mate
    ? [
        [0, 'rgba(255, 45, 45, 0.95)'],
        [0.55, 'rgba(170, 0, 0, 0.92)'],
        [1, 'rgba(95, 0, 0, 0.9)'],
      ] // solid crimson square
    : [
        [0, 'rgba(255, 0, 0, 1)'],
        [0.25, 'rgba(231, 0, 0, 1)'],
        [0.89, 'rgba(169, 0, 0, 0)'],
      ] // soft glow
  for (const [at, color] of stops) g.addColorStop(at, color)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

type Props = {
  at: [number, number] // the king's square centre (model units)
  mate: boolean // checkmate: a solid, steady crimson square instead of check's soft pulse
  animation: RefObject<SetAnimation>
}

export default function CheckGlow({ at, mate, animation }: Props) {
  const material = useMemo(
    () => new THREE.MeshBasicMaterial({ map: glowTexture(mate), transparent: true, depthWrite: false }),
    [mate],
  )
  const light = useRef<THREE.PointLight>(null)

  useFrame((state) => {
    // A slow pulse in 3D; it settles to the steady 2D look as the scene goes flat for the hand-off.
    const flat = animation.current.flat
    const pulse = mate ? 1 : 0.75 + 0.25 * Math.sin(state.clock.elapsedTime * 3)
    material.opacity = flat + (1 - flat) * pulse
    if (light.current) light.current.intensity = (mate ? 20 : 12) * pulse * (1 - flat)
  })

  return (
    <group>
      <mesh position={[at[0], 0.012, at[1]]} rotation-x={-Math.PI / 2} material={material} renderOrder={2}>
        <planeGeometry args={[SQUARE, SQUARE]} />
      </mesh>
      <pointLight
        ref={light}
        position={[at[0], 2, at[1]]}
        color={mate ? '#c80000' : '#ff2a2a'}
        distance={5}
        decay={2}
      />
    </group>
  )
}
