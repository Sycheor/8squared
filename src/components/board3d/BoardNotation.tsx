// Engraved coordinates on the 3D board, as seen by the player: rank numbers in the top-left corner
// of their left-hand column, file letters in the bottom-right corner of their bottom row. The layout
// matches the 2D board's coordinates (src/styles/board-theme.css), so the two line up when the camera
// lands overhead. Playing Black, the labels are reversed and the whole layer is turned 180 degrees.
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, type RefObject } from 'react'
import * as THREE from 'three'
import type { SetAnimation } from './ChessSet3D.tsx'
import { BOARD_TEXTURE_SIZE } from '../../lib/device.ts'
import type { Theme } from '../../themes/themes.ts'

const TEXTURE = BOARD_TEXTURE_SIZE // px across the whole board
const CELL = TEXTURE / 8
// These fractions of the board's width match the 2D board's CSS (cqw units).
const NOTATION = {
  fontSize: 0.026,
  inset: 0.006, // gap from the square's edge
}

/** Draws the coordinates onto a canvas. Text uses the opposite square's colour, like the 2D board. */
function drawNotation(side: 'white' | 'black', theme: Theme): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = TEXTURE
  const ctx = canvas.getContext('2d')!
  const size = Math.round(NOTATION.fontSize * TEXTURE)
  const inset = NOTATION.inset * TEXTURE
  ctx.font = `600 ${size}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`

  const engrave = (
    text: string,
    x: number,
    y: number,
    align: CanvasTextAlign,
    baseline: CanvasTextBaseline,
    onDark: boolean,
  ) => {
    ctx.textAlign = align
    ctx.textBaseline = baseline
    const d = Math.max(1, size * 0.06) // depth of the cut
    // A cut-in letter catches shadow on its top-left inner edge and light on its bottom-right.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)'
    ctx.fillText(text, x - d, y - d)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)'
    ctx.fillText(text, x + d, y + d)
    ctx.fillStyle = onDark ? theme.coords.onDark : theme.coords.onLight
    ctx.fillText(text, x, y)
  }

  // Labels as the player sees them: left column top to bottom, bottom row left to right.
  const ranks = side === 'white' ? '87654321' : '12345678'
  const files = side === 'white' ? 'ABCDEFGH' : 'HGFEDCBA'
  for (let i = 0; i < 8; i++) {
    // The bottom-left square is dark from either side (a1 for White, h8 for Black),
    // so a square at (row, column) is dark when row + column is odd.
    engrave(ranks[i], inset, i * CELL + inset, 'left', 'top', i % 2 === 1)
    engrave(files[i], (i + 1) * CELL - inset, TEXTURE - inset, 'right', 'bottom', (7 + i) % 2 === 1)
  }
  return canvas
}

/** A thin transparent layer lying on the board's surface, carrying the engraved coordinates. */
/** One engraved layer for one side. Its opacity is driven every frame. */
function useNotationMaterial(side: 'white' | 'black', theme: Theme) {
  const mat = useMemo(() => {
    const texture = new THREE.CanvasTexture(drawNotation(side, theme))
    texture.colorSpace = THREE.SRGBColorSpace
    texture.anisotropy = 8 // stays sharp when seen at a low angle
    return new THREE.MeshStandardMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      roughness: 0.55,
      emissive: new THREE.Color('#ffffff'),
      emissiveMap: texture, // when the scene goes "flat", the letters show their exact colours
      emissiveIntensity: 0,
    })
  }, [side, theme])
  useEffect(
    () => () => {
      mat.map?.dispose()
      mat.dispose()
    },
    [mat],
  )
  return mat
}

/**
 * Thin transparent layers lying on the board's surface, carrying the engraved coordinates.
 * There is one for each side; while the camera swings round, White's fades out over the first
 * half and Black's fades in over the second, so the labels never pop.
 */
export default function BoardNotation({ theme, animation }: { theme: Theme; animation: RefObject<SetAnimation> }) {
  const whiteMat = useNotationMaterial('white', theme)
  const blackMat = useNotationMaterial('black', theme)

  useFrame(() => {
    const { flat, sideAngle } = animation.current
    const towardsBlack = sideAngle / Math.PI // 0 = White's view, 1 = Black's
    whiteMat.opacity = Math.max(0, 1 - 2 * towardsBlack)
    blackMat.opacity = Math.max(0, 2 * towardsBlack - 1)
    whiteMat.emissiveIntensity = blackMat.emissiveIntensity = flat // follow the set from lit to flat
  })

  // In model units: the board is 20 x 20 and its top surface is at y = 0. Black's layer is turned
  // 180 degrees, so its labels read the right way up from Black's side.
  return (
    <>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]} material={whiteMat} receiveShadow renderOrder={1}>
        <planeGeometry args={[20, 20]} />
      </mesh>
      <mesh
        rotation={[-Math.PI / 2, 0, Math.PI]}
        position={[0, 0.005, 0]}
        material={blackMat}
        receiveShadow
        renderOrder={1}
      >
        <planeGeometry args={[20, 20]} />
      </mesh>
    </>
  )
}
