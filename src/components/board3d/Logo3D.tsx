// The 8² logo as a live 3D object (design/8-squared-logo-3d.glb), coloured with the theme's accent
// as a softly metallic material. Press and drag on it to turn it on two axes (left/right, up/down);
// let go and it eases back to facing forwards.
import { Center, Environment, Lightformer, useGLTF } from '@react-three/drei'
import { Canvas, useFrame } from '@react-three/fiber'
import { Suspense, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import { lightMode } from '../../lib/crashGuard.ts'
import { MAX_DPR } from '../../lib/device.ts'
import { useTheme } from '../../themes/applyTheme.ts'
// The model is imported, so its built name has a fingerprint: no stale saved copy can be reused.
import LOGO_URL from '../../assets/models/logo.glb?url'

useGLTF.preload(LOGO_URL)

const TURN_PER_PIXEL = 0.012 // radians the logo turns per pixel dragged
const MAX_TURN = 1.2

type Logo3DProps = { paused?: boolean; className?: string; onReady?: () => void }

export default function Logo3D({ paused = false, className = '', onReady }: Logo3DProps) {
  // The turn the drag asks for; the logo eases towards it every frame.
  const target = useRef({ x: 0, y: 0 })
  const drag = useRef<{ x: number; y: number } | null>(null)

  return (
    <div
      data-logo3d
      className={`${className} cursor-grab touch-none active:cursor-grabbing`}
      aria-hidden
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId) // keep following even if the pointer leaves the logo
        drag.current = { x: e.clientX, y: e.clientY }
      }}
      onPointerMove={(e) => {
        if (!drag.current) return
        const clamp = (v: number) => THREE.MathUtils.clamp(v, -MAX_TURN, MAX_TURN)
        target.current = {
          y: clamp((e.clientX - drag.current.x) * TURN_PER_PIXEL),
          x: clamp((e.clientY - drag.current.y) * TURN_PER_PIXEL),
        }
      }}
      onPointerUp={() => {
        drag.current = null
        target.current = { x: 0, y: 0 } // ease back to facing forwards
      }}
      onPointerCancel={() => {
        drag.current = null
        target.current = { x: 0, y: 0 }
      }}
    >
      <Canvas
        frameloop={paused ? 'never' : 'always'}
        dpr={[1, lightMode ? 1 : MAX_DPR]}
        camera={{ fov: 30, position: [0, 0, 3.6] }}
        gl={{ alpha: true, antialias: true }}
      >
        <Suspense fallback={null}>
          <Logo target={target} onReady={onReady} />
        </Suspense>
      </Canvas>
    </div>
  )
}

function Logo({ target, onReady }: { target: RefObject<{ x: number; y: number }>; onReady?: () => void }) {
  const { nodes } = useGLTF(LOGO_URL)
  const theme = useTheme()
  const mesh = Object.values(nodes).find((n) => (n as THREE.Mesh).isMesh) as THREE.Mesh
  const material = useMemo(
    () => new THREE.MeshStandardMaterial({ color: theme.accent, metalness: 0.55, roughness: 0.3 }),
    [theme.accent],
  )
  // Use a copy of the whole node (not just its geometry): the compressed model relies on the
  // node's own position/scale to restore the shape's true size.
  const logo = useMemo(() => {
    const copy = mesh.clone()
    copy.material = material
    return copy
  }, [mesh, material])
  const group = useRef<THREE.Group>(null)
  const announced = useRef(false)

  useFrame((_, delta) => {
    const g = group.current
    if (!g) return
    if (!announced.current) {
      announced.current = true
      onReady?.() // drawn for the first time
    }
    const k = 1 - Math.exp(-delta * 8) // smooth, frame-rate independent easing
    g.rotation.y += (target.current.y - g.rotation.y) * k
    g.rotation.x += (target.current.x - g.rotation.x) * k
  })

  return (
    <>
      <ambientLight intensity={0.6} />
      <directionalLight position={[2, 3, 4]} intensity={2.2} />
      {/* Soft studio reflections for the metal, generated in code. */}
      <Environment resolution={64} frames={1}>
        <Lightformer intensity={2.5} position={[0, 2, 3]} scale={[4, 1.5, 1]} />
        <Lightformer intensity={1} position={[-3, 0, 1]} rotation-y={Math.PI / 2} scale={[3, 2, 1]} />
      </Environment>
      <group ref={group}>
        {/* Center: the model's origin is at its corner; this puts the logo's middle at (0, 0, 0). */}
        <Center>
          {/* Sized to fit the camera's view with room to turn (the logo is 0.96 tall; the view ~1.9).
              Sized on a wrapper: setting scale on the node itself would replace its own scale. */}
          <group scale={1.5}>
            <primitive object={logo} />
          </group>
        </Center>
      </group>
    </>
  )
}
