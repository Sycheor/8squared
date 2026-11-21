// The evaluation bar on the 3D board: a slab lying beside the board, whose top face is a live copy
// of the 2D board's eval bar (always loaded underneath this view). Each frame it reads the 2D bar's
// position, fill, label, colours and font from the page and paints them on, so when the camera lands
// overhead it covers the 2D bar exactly and the switch can't be seen.
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type RefObject } from 'react'
import * as THREE from 'three'
import type { SetAnimation } from './ChessSet3D.tsx'
import { board2DRect, pageToBoard } from './pageToBoard.ts'

const THICKNESS = 0.262 // same as the board, so the bar sits level with it (model units)
const RESOLUTION = 3 // canvas pixels per screen pixel of the 2D bar: crisp even close up

type Props = { side: 'white' | 'black'; animation: RefObject<SetAnimation> }

export default function EvalBar3D({ side, animation }: Props) {
  const canvas = useMemo(() => document.createElement('canvas'), [])
  const texture = useMemo(() => {
    const t = new THREE.CanvasTexture(canvas)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    t.center.set(0.5, 0.5)
    return t
  }, [canvas])
  const top = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: texture,
        emissiveMap: texture,
        emissive: '#ffffff',
        emissiveIntensity: 0,
        roughness: 0.5,
      }),
    [texture],
  )
  const sides = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.6, emissiveIntensity: 0 }), [])
  // BoxGeometry's faces, in order: +x, -x, +y (top), -y, +z, -z.
  const materials = useMemo(() => [sides, sides, top, sides, sides, sides], [top, sides])
  useEffect(
    () => () => {
      texture.dispose()
      top.dispose()
      sides.dispose()
    },
    [texture, top, sides],
  )

  const mesh = useRef<THREE.Mesh>(null)
  const last = useRef('')

  useFrame(() => {
    const m = mesh.current
    const bar = document.querySelector<HTMLElement>('[data-evalbar]')
    const board = board2DRect()
    if (!m || !bar || !board) return
    const r = bar.getBoundingClientRect()

    // Place the slab where the 2D bar sits relative to the 2D board.
    const map = pageToBoard(board, side)
    const [x0, x1] = [map.x(r.left), map.x(r.right)]
    const [z0, z1] = [map.z(r.top), map.z(r.bottom)]
    m.position.set((x0 + x1) / 2, -THICKNESS / 2, (z0 + z1) / 2)
    m.scale.set(Math.abs(x1 - x0), THICKNESS, Math.abs(z1 - z0))
    texture.rotation = side === 'white' ? 0 : Math.PI // the drawing is in screen orientation

    // Repaint the top face only when the 2D bar looks different.
    const fill = bar.querySelector<HTMLElement>('[data-evalbar-fill]')!
    const label = bar.querySelector<HTMLElement>('[data-evalbar-label]')!
    const f = fill.getBoundingClientRect()
    const l = label.getBoundingClientRect()
    const key = [r.width, r.height, f.top, f.height, l.top, label.textContent, side].join()
    if (key !== last.current) {
      last.current = key
      const [w, h] = [canvas.width, canvas.height]
      paint(canvas, bar, fill, label, r, f, l)
      // A texture's size is fixed once it's on the graphics card; if the drawing changed size,
      // release it so three.js recreates it at the new size (otherwise the bar draws blank).
      if (canvas.width !== w || canvas.height !== h) texture.dispose()
      texture.needsUpdate = true
      sides.color.set(toRgb(getComputedStyle(bar).backgroundColor))
      sides.emissive.copy(sides.color)
    }

    // Lit like the rest of the set in 3D; exactly its painted colours when the scene goes flat.
    top.emissiveIntensity = sides.emissiveIntensity = animation.current.flat
  })

  return (
    <mesh ref={mesh} material={materials} receiveShadow>
      <boxGeometry args={[1, 1, 1]} />
    </mesh>
  )
}

/** Draws the 2D bar (background, White's fill, score label) onto the canvas, in screen orientation. */
function paint(
  canvas: HTMLCanvasElement,
  bar: HTMLElement,
  fill: HTMLElement,
  label: HTMLElement,
  r: DOMRect,
  f: DOMRect,
  l: DOMRect,
) {
  canvas.width = Math.max(1, Math.round(r.width * RESOLUTION))
  canvas.height = Math.max(1, Math.round(r.height * RESOLUTION))
  const ctx = canvas.getContext('2d')!
  ctx.scale(RESOLUTION, RESOLUTION)
  ctx.fillStyle = getComputedStyle(bar).backgroundColor
  ctx.fillRect(0, 0, r.width, r.height)
  ctx.fillStyle = getComputedStyle(fill).backgroundColor
  ctx.fillRect(0, f.top - r.top, r.width, f.height)
  const style = getComputedStyle(label)
  ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`
  ctx.fillStyle = style.color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(label.textContent ?? '', r.width / 2, l.top - r.top + l.height / 2)
}

/**
 * Browsers may report CSS colours in formats three.js can't read (e.g. "oklch(...)"). Painting one
 * pixel in that colour and reading it back always gives plain sRGB.
 */
const pixel = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
function toRgb(cssColor: string): string {
  pixel.clearRect(0, 0, 1, 1)
  pixel.fillStyle = cssColor
  pixel.fillRect(0, 0, 1, 1)
  const [r, g, b] = pixel.getImageData(0, 0, 1, 1).data
  return `rgb(${r}, ${g}, ${b})`
}
