// The board's playing surface: the theme's painted board (squares plus wood grain, marble veins or
// a neon grid), laid on top of the model's board. Optionally glossy, faintly mirroring the pieces.
// It's the very same picture the 2D board uses as its background (src/themes/boardSurface.ts).
import { MeshReflectorMaterial } from '@react-three/drei'
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { BOARD_TEXTURE_SIZE } from '../../lib/device.ts'
import { boardSurface } from '../../themes/boardSurface.ts'
import type { Theme } from '../../themes/themes.ts'
import type { SetAnimation } from './ChessSet3D.tsx'

const REFLECTION = 0.55 // how strongly pieces are mirrored in the board

type Props = { theme: Theme; reflective: boolean; animation: RefObject<SetAnimation> }

export default function BoardSurface({ theme, reflective, animation }: Props) {
  const texture = useMemo(() => {
    const t = new THREE.CanvasTexture(boardSurface(theme, BOARD_TEXTURE_SIZE))
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    return t
  }, [theme])
  useEffect(() => () => texture.dispose(), [texture])

  const material = useRef<THREE.MeshStandardMaterial & { mixStrength?: number }>(null)
  useFrame(() => {
    const m = material.current
    if (!m) return
    const { flat } = animation.current
    // As the scene goes flat for the 2D board, the surface shows exactly its painted colours
    // (self-lit) and the reflection fades away.
    m.emissiveIntensity = flat
    if (reflective) m.mixStrength = REFLECTION * (1 - flat)
  })

  // Shared by both versions: the painted board, which also lights itself when the scene goes flat.
  const common = { map: texture, emissiveMap: texture, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.6 }

  // In model units: the board is 20 x 20 with its top at y = 0. Just above it, below the notation.
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.001, 0]} receiveShadow>
      <planeGeometry args={[20, 20]} />
      {reflective ? (
        <MeshReflectorMaterial
          key={`${theme.id}-reflective`}
          ref={material as never}
          {...common}
          resolution={512}
          blur={[300, 100]}
          mixBlur={0.8}
          mixStrength={REFLECTION}
          mirror={0}
          depthScale={0}
          metalness={0}
        />
      ) : (
        <meshStandardMaterial key={`${theme.id}-matte`} ref={material} {...common} />
      )}
    </mesh>
  )
}
