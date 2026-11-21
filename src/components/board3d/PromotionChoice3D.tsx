// The 3D promotion menu: when a pawn reaches the last rank, four pieces of its colour (queen, rook,
// bishop, knight) float high above the board on a dark panel, turning slowly to face the player.
// The panel and pieces are always drawn in front of the board, so they never tangle with the pieces
// on it. Hovering one lifts it; clicking it promotes. (Cancelling, by clicking elsewhere or pressing
// Esc, is handled by ChessSet3D.)
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import type { SetAnimation } from './ChessSet3D.tsx'

const CHOICES = [
  { piece: 'q', name: 'queen' },
  { piece: 'r', name: 'rook' },
  { piece: 'b', name: 'bishop' },
  { piece: 'n', name: 'knight' },
] as const
const GAP = 2.7 // model units between the floating pieces (a square is 2.5)
const FLOAT = 5 // how high they float above the board (model units; a queen is ~5.2 tall)
// Draw order: after everything on the board. three.js draws see-through objects in a second pass,
// so the menu's parts are all marked see-through-capable (while staying fully opaque) to be drawn
// at the very end of that pass, after the notation, highlights and move dots too.
const ON_TOP = 20

type Props = {
  at: [number, number] // the promotion square's centre (model units)
  accent: string // the theme's accent colour, for the panel's rim
  color: 'white' | 'black'
  nodes: Record<string, THREE.Object3D>
  animation: RefObject<SetAnimation>
  onChoose: (piece: 'q' | 'r' | 'b' | 'n', e: ThreeEvent<PointerEvent>) => void
}

export default function PromotionChoice3D({ at, accent, color, nodes, animation, onChoose }: Props) {
  // Lay the row out across the player's view, nudged towards the middle so it stays over the board.
  const side = Math.cos(animation.current.sideAngle) >= 0 ? 1 : -1 // +1 from White's view, -1 from Black's
  const centreX = THREE.MathUtils.clamp(at[0], -10 + GAP * 1.5, 10 - GAP * 1.5)
  const towardsMiddle = at[1] > 0 ? -2.5 : 2.5
  const rowX = centreX
  const rowZ = at[1] + towardsMiddle
  return (
    <group>
      {/* Clears the depth buffer just before the menu is drawn, so the menu ignores everything already
          on the board but still shades correctly within itself. (Draws nothing itself.) */}
      <mesh renderOrder={ON_TOP} onBeforeRender={(renderer) => renderer.clearDepth()} position={[rowX, FLOAT, rowZ]}>
        <planeGeometry args={[0.001, 0.001]} />
        <meshBasicMaterial colorWrite={false} depthWrite={false} transparent />
      </mesh>
      {/* The panel the pieces stand on, with a thin accent-coloured rim. */}
      <mesh renderOrder={ON_TOP + 2} position={[rowX, FLOAT - 0.08, rowZ]}>
        <boxGeometry args={[GAP * 4 + 0.6, 0.12, 3.4]} />
        <meshBasicMaterial color="#121212" transparent opacity={0.78} />
      </mesh>
      <mesh renderOrder={ON_TOP + 1} position={[rowX, FLOAT - 0.1, rowZ]}>
        <boxGeometry args={[GAP * 4 + 0.9, 0.1, 3.7]} />
        <meshBasicMaterial color={accent} transparent opacity={0.6} />
      </mesh>
      {CHOICES.map(({ piece, name }, i) => (
        <Choice
          key={piece}
          object={nodes[`${color}_${name}`]}
          position={[rowX + side * (i - 1.5) * GAP, FLOAT, rowZ]}
          animation={animation}
          onChoose={(e) => onChoose(piece, e)}
        />
      ))}
    </group>
  )
}

type ChoiceProps = {
  object: THREE.Object3D
  position: [number, number, number]
  animation: RefObject<SetAnimation>
  onChoose: (e: ThreeEvent<PointerEvent>) => void
}

function Choice({ object, position, animation, onChoose }: ChoiceProps) {
  // A copy of the piece, drawn after the board (see ON_TOP) so it sits clearly in front of it.
  // Its materials are copied too, so the board's own pieces are left untouched.
  const clone = useMemo(() => {
    const copy = object.clone()
    copy.traverse((child) => {
      child.renderOrder = ON_TOP + 1
      const mesh = child as THREE.Mesh
      if (mesh.isMesh) {
        const material = (mesh.material as THREE.Material).clone()
        material.transparent = true // drawn in the late pass (still fully opaque)
        mesh.material = material
      }
    })
    return copy
  }, [object])
  const ref = useRef<THREE.Group>(null)
  const [hovered, setHovered] = useState(false)

  useFrame((state, delta) => {
    const g = ref.current
    if (!g) return
    const k = 1 - Math.exp(-delta * 10)
    const t = state.clock.elapsedTime
    // Face the player, with a gentle turn back and forth; hovered pieces lift and grow.
    g.rotation.y = animation.current.sideAngle + Math.sin(t * 1.5 + position[0]) * 0.35
    g.position.y += (position[1] + (hovered ? 0.8 : 0) + Math.sin(t * 2 + position[0]) * 0.15 - g.position.y) * k
    g.scale.setScalar(g.scale.x + ((hovered ? 1.15 : 0.95) - g.scale.x) * k)
  })

  return (
    <group
      ref={ref}
      position={position}
      onPointerDown={(e) => {
        e.stopPropagation()
        onChoose(e)
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHovered(true)
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        setHovered(false)
        document.body.style.cursor = ''
      }}
    >
      <primitive object={clone} />
    </group>
  )
}
