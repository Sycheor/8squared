// The 3D chess set: loads the model, places pieces for a position, and handles input:
//  - press your own piece and drag it to a square, or click it and then click a square
//  - press anywhere else and drag to rotate the camera around the board
import { useGLTF } from '@react-three/drei'
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { Chess, type Square } from 'chess.js'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react'
import * as THREE from 'three'
import { oneMoveApart } from '../../lib/chess.ts'
import { playSound } from '../../lib/sound.ts'
import BoardNotation from './BoardNotation.tsx'
import LastMoveHighlight from './LastMoveHighlight.tsx'
import BoardSurface from './BoardSurface.tsx'
import CheckGlow from './CheckGlow.tsx'
import EvalBar3D from './EvalBar3D.tsx'
import PromotionChoice3D from './PromotionChoice3D.tsx'
import { PIECE_MATERIALS, type Theme } from '../../themes/themes.ts'
import { useSettingsStore } from '../../store/settingsStore.ts'
// The model is imported, so its built name has a fingerprint: no stale saved copy can be reused.
import MODEL_URL from '../../assets/models/chess-set.glb?url'

useGLTF.preload(MODEL_URL)

/** The model is 20 x 20 units (2.5 per square). The scene scales it so one square = 1 unit. */
const SQUARE = 2.5
export const MODEL_SCALE = 0.4
const LIFT = 0.8 // how far a selected or dragged piece rises (model units)
const DRAG_THRESHOLD = 5 // px the pointer must move before a press counts as a drag
const ORBIT_SPEED = 0.006 // radians per px dragged
const ZOOM_RANGE = [0.62, 1.8] as const // camera distance, relative to the default view
const PIECE_NAMES = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' } as const

/** Centre of a square in model units: White's side is towards +z. */
function squareToModel(square: string): [number, number] {
  const file = square.charCodeAt(0) - 97
  const rank = Number(square[1]) - 1
  return [-8.75 + file * SQUARE, 8.75 - rank * SQUARE]
}

function modelToSquare(x: number, z: number): string | null {
  const file = Math.floor((x + 10) / SQUARE)
  const rank = Math.floor((10 - z) / SQUARE)
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null
  return String.fromCharCode(97 + file) + (rank + 1)
}

/** Values the scene animates every frame. Kept in refs, not React state, so they don't re-render React. */
export type SetAnimation = {
  flatten: number // 0 = full 3D pieces, 1 = squashed flat onto the board
  flat: number // 0 = normal lighting, 1 = flat colours with no shading (matches the 2D images)
  sideAngle: number // 0 = seen from White's side, PI = from Black's; eases between them when you switch
  shadowsDirty: boolean // something moved this frame, so shadows must be redrawn (see MenuScene)
}
/** The camera the player controls: angles by dragging (radians), zoom by scrolling or pinching. */
export type Orbit = { azimuth: number; elevation: number; zoom: number }

type PieceInfo = { square: string; model: string }
type Vec3 = [number, number, number]

type Props = {
  fen: string
  side: 'white' | 'black' // whose side the player sees the board from
  showEvalBar: boolean
  theme: Theme
  reflective: boolean // glossy board that faintly mirrors the pieces
  lastMove?: string // UCI, e.g. "e2e4": highlighted on the board
  interactive: boolean
  animation: RefObject<SetAnimation>
  orbit: RefObject<Orbit>
  onMove: (from: string, to: string, promotion?: string) => void
}

export default function ChessSet3D(props: Props) {
  const { fen, side, showEvalBar, theme, reflective, lastMove, interactive, animation, orbit, onMove } = props
  const { nodes, materials } = useGLTF(MODEL_URL)
  const { camera, gl } = useThree()
  const [selected, setSelected] = useState<string | null>(null)
  const [dragging, setDragging] = useState<string | null>(null) // square of the piece being dragged
  const piecesRef = useRef<THREE.Group>(null)
  const dragPoint = useRef(new THREE.Vector3()) // where the dragged piece is, in model units
  const [dropSpawn, setDropSpawn] = useState<{ square: string; at: Vec3 } | null>(null)

  const chess = useMemo(() => new Chess(fen), [fen])
  const pieces = useMemo(() => piecesOf(chess), [chess])
  const dests = useMemo(
    () => (selected ? chess.moves({ square: selected as Square, verbose: true }).map((m) => m.to as string) : []),
    [chess, selected],
  )
  const allMaterials = useMemo(() => prepareModel(nodes, materials), [nodes, materials])
  // Colour the model with the theme (before the frame is drawn, so the old colours never flash).
  useLayoutEffect(() => applyTheme(theme, materials), [theme, materials])

  // When the position changes, work out where each moved piece should glide in from.
  const [shown, setShown] = useState({ fen, pieces, spawns: {} as Record<string, Vec3> })
  if (shown.fen !== fen) {
    // Glide only for a single move; a reset or a jump to another line simply appears.
    const spawns = oneMoveApart(shown.fen, fen) ? glideStarts(shown.pieces, pieces) : {}
    if (dropSpawn) spawns[dropSpawn.square] = dropSpawn.at // a dragged piece glides from where it was let go
    setShown({ fen, pieces, spawns })
    setDropSpawn(null)
  }

  useFrame(() => {
    const { flatten, flat } = animation.current
    // Squash pieces towards the board. 0.04 (not 0) keeps their top faces from overlapping.
    piecesRef.current?.scale.set(1, 1 - flatten * 0.96, 1)
    // Self-lit amount: a theme's neon parts always glow a little; everything is fully self-lit when flat.
    for (const m of allMaterials) m.emissiveIntensity = flat + (1 - flat) * (m.userData.glow ?? 0)
  })

  const warn = () => useSettingsStore.getState().soundOn && playSound('illegal')

  // A pawn reaching the last rank waits on this square while the player picks its new piece.
  const [promotion, setPromotion] = useState<{ from: string; to: string; color: 'white' | 'black' } | null>(null)
  const promotionPick = useRef<PointerEvent | null>(null) // the press that picked a piece (not a cancel)

  const move = (from: string, to: string, dropAt?: Vec3) => {
    const legal = chess.moves({ square: from as Square, verbose: true }).find((m) => m.to === to)
    if (!legal) return false
    setSelected(null)
    if (legal.promotion) {
      setPromotion({ from: legal.from, to: legal.to, color: chess.turn() === 'w' ? 'white' : 'black' })
      return true
    }
    setDropSpawn(dropAt ? { square: to, at: dropAt } : null)
    onMove(legal.from, legal.to)
    return true
  }

  const choosePromotion = (piece: 'q' | 'r' | 'b' | 'n', e: ThreeEvent<PointerEvent>) => {
    if (!promotion) return
    promotionPick.current = e.nativeEvent
    const [x, z] = squareToModel(promotion.to)
    setDropSpawn({ square: promotion.to, at: [x, 0, z] }) // the new piece appears where the pawn waited
    setPromotion(null)
    onMove(promotion.from, promotion.to, piece)
  }

  // Flying off to the 2D board cancels a promotion (the pawn steps back); so does Esc.
  if (promotion && !interactive) setPromotion(null)
  useEffect(() => {
    if (!promotion) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setPromotion(null)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [promotion])

  /** A click on a square (that didn't start on one of your own pieces). */
  const clickSquare = (square: string | null) => {
    if (!square) return setSelected(null)
    const piece = chess.get(square as Square)
    // Clicking the square under one of your pieces selects it, even if the click missed the piece
    // itself (front-row pieces can hide the ones behind them).
    if (piece?.color === chess.turn() && square !== selected) return setSelected(square)
    if (!selected) return
    if (move(selected, square)) return
    setSelected(null) // an empty square just deselects
    if (piece && piece.color !== chess.turn()) warn() // an enemy piece it can't take
  }

  // ---- Pointer handling -------------------------------------------------------------
  // Every press is decided in ONE place: a `window` listener, which runs after React Three
  // Fiber has finished with the event. A piece's own handler only notes which piece was hit.
  // (Deciding in two listeners caused bugs: React re-renders between them, so the second
  // one saw the first one's changes.)
  //  - press on a square with your piece -> pick it up (drag it, or release to select it)
  //  - any other press -> drag to rotate the camera, or release for a click on that square
  const press = useRef<{
    kind: 'piece' | 'background'
    square?: string // the piece picked up (kind 'piece'), or the square clicked (kind 'background')
    wasSelected?: boolean
    x: number
    y: number
    moved: boolean
  } | null>(null)
  const meshHit = useRef<{ event: PointerEvent; square: string } | null>(null)
  // Fingers currently on the screen, for pinch-to-zoom.
  const touches = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ distance: number; zoom: number } | null>(null)
  const fingerGap = () => {
    const [a, b] = [...touches.current.values()]
    return Math.hypot(a.x - b.x, a.y - b.y)
  }

  const onPieceDown = (e: ThreeEvent<PointerEvent>, square: string) => {
    meshHit.current = { event: e.nativeEvent, square }
  }

  /** Where the pointer meets the board's surface, in model units. */
  const raycaster = useMemo(() => new THREE.Raycaster(), [])
  const boardPlane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), [])
  const boardPoint = (e: PointerEvent) => {
    const rect = gl.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1,
    )
    raycaster.setFromCamera(ndc, camera)
    const hit = raycaster.ray.intersectPlane(boardPlane, new THREE.Vector3())
    return hit ? hit.divideScalar(MODEL_SCALE) : null
  }

  // Window-level listeners, so drags keep working when the pointer leaves the piece or canvas.
  // They read the latest state through this ref.
  const handlers = useRef({
    down: (_e: PointerEvent) => {},
    move: (_e: PointerEvent) => {},
    up: (_e: PointerEvent) => {},
    wheel: (_e: WheelEvent) => {},
  })
  useEffect(() => {
    handlers.current = {
      down: (e) => {
        const hit = meshHit.current?.event === e ? meshHit.current.square : null
        meshHit.current = null
        if (e.target !== gl.domElement) return
        // While the promotion menu is up, a press anywhere but one of its pieces cancels it.
        if (promotion) {
          if (promotionPick.current !== e) setPromotion(null)
          promotionPick.current = null
          press.current = null
          return
        }
        if (e.pointerType === 'touch') {
          touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
          if (touches.current.size === 2) {
            // A second finger: this is a pinch. Cancel whatever the first finger started.
            press.current = null
            setDragging(null)
            pinch.current = { distance: fingerGap(), zoom: orbit.current.zoom }
            return
          }
        }
        press.current = null
        if (!interactive || e.button !== 0 || pinch.current) return
        // Prefer the piece the pointer hit (right for tall pieces seen at an angle); otherwise
        // the square under the pointer. Seen from above, white pieces are hollow outlines, so
        // a press can go straight through one: the square underneath still picks it up.
        const point = boardPoint(e)
        const square = hit ?? (point && modelToSquare(point.x, point.z))
        const base = { x: e.clientX, y: e.clientY, moved: false }
        if (square && chess.get(square as Square)?.color === chess.turn()) {
          if (chess.inCheck() && chess.moves({ square: square as Square }).length === 0) {
            warn() // in check, and this piece can't help
            press.current = { kind: 'piece', ...base } // nothing to pick up
            return
          }
          press.current = { kind: 'piece', square, wasSelected: selected === square, ...base }
          setSelected(square)
          return
        }
        // Clicking a square the selected piece can move to: move on the press itself (like the 2D
        // board), not on release, so the move and its sound happen ~100 ms sooner.
        if (selected && square && dests.includes(square)) {
          move(selected, square)
          press.current = { kind: 'piece', ...base } // nothing more to do with this press
          return
        }
        press.current = { kind: 'background', square: square ?? undefined, ...base }
      },
      move: (e) => {
        if (touches.current.has(e.pointerId)) touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
        if (pinch.current && touches.current.size === 2) {
          // Fingers apart = closer (zoom in), together = further away.
          const zoom = (pinch.current.zoom * pinch.current.distance) / Math.max(1, fingerGap())
          orbit.current.zoom = THREE.MathUtils.clamp(zoom, ...ZOOM_RANGE)
          return
        }
        const p = press.current
        if (!p) return
        if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) < DRAG_THRESHOLD) return
        if (p.kind === 'background') {
          // Rotate the camera by however far the pointer moved since last time.
          orbit.current.azimuth -= (e.clientX - p.x) * ORBIT_SPEED
          orbit.current.elevation = THREE.MathUtils.clamp(
            orbit.current.elevation + (e.clientY - p.y) * ORBIT_SPEED,
            0.35,
            1.45,
          )
          p.x = e.clientX
          p.y = e.clientY
        } else if (p.square) {
          // Drag the piece: it follows the pointer across the board, raised a little.
          const point = boardPoint(e)
          if (point) dragPoint.current.set(point.x, LIFT, point.z)
          if (!p.moved) setDragging(p.square)
        }
        p.moved = true
      },
      up: (e) => {
        touches.current.delete(e.pointerId)
        if (pinch.current) {
          if (touches.current.size === 0) pinch.current = null // pinch over once all fingers lift
          return
        }
        const p = press.current
        press.current = null
        if (!p) return
        if (p.kind === 'background') {
          if (!p.moved) clickSquare(p.square ?? null) // a click (not a camera drag)
          return
        }
        if (!p.square) return
        if (!p.moved) {
          if (p.wasSelected) setSelected(null) // clicking a selected piece again deselects it
          return
        }
        // A dragged piece was dropped.
        setDragging(null)
        const point = boardPoint(e)
        const to = point && modelToSquare(point.x, point.z)
        if (!to || to === p.square) return // off the board, or back where it started: it glides home
        if (!move(p.square, to, [dragPoint.current.x, LIFT, dragPoint.current.z])) {
          setSelected(null)
          warn()
        }
      },
      wheel: (e) => {
        e.preventDefault()
        const zoom = orbit.current.zoom * Math.exp(e.deltaY * 0.001)
        orbit.current.zoom = THREE.MathUtils.clamp(zoom, ...ZOOM_RANGE)
      },
    }
  })

  useEffect(() => {
    const canvas = gl.domElement
    canvas.style.touchAction = 'none' // let touch drags rotate/move instead of scrolling the page
    const down = (e: PointerEvent) => handlers.current.down(e)
    const move = (e: PointerEvent) => handlers.current.move(e)
    const up = (e: PointerEvent) => handlers.current.up(e)
    window.addEventListener('pointerdown', down) // window: runs after React Three Fiber's handlers
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', up)
    // Scroll to zoom. Not "passive", so the page itself doesn't scroll too.
    const wheel = (e: WheelEvent) => handlers.current.wheel(e)
    canvas.addEventListener('wheel', wheel, { passive: false })
    return () => {
      canvas.removeEventListener('wheel', wheel)
      window.removeEventListener('pointerdown', down)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', up)
    }
  }, [gl])

  const setCursor = (pointer: boolean) => {
    gl.domElement.style.cursor = pointer && interactive ? 'pointer' : ''
  }

  return (
    <group scale={MODEL_SCALE}>
      <primitive object={nodes.board} />
      <BoardSurface theme={theme} reflective={reflective} animation={animation} />
      <BoardNotation theme={theme} animation={animation} />
      {showEvalBar && <EvalBar3D side={side} animation={animation} />}
      {/* The red glow under a king in check or checkmate, like the 2D board's. */}
      {chess.inCheck() && (
        <CheckGlow at={squareToModel(kingSquare(chess))} mate={chess.isCheckmate()} animation={animation} />
      )}
      {lastMove && (
        <LastMoveHighlight
          color={theme.highlight}
          key={`${fen}:${lastMove}`}
          from={squareToModel(lastMove.slice(0, 2))}
          to={squareToModel(lastMove.slice(2, 4))}
          animation={animation}
        />
      )}

      <group ref={piecesRef}>
        {shown.pieces.map(({ square, model }) => {
          const own = chess.get(square as Square)?.color === chess.turn()
          return (
            <Piece
              key={`${shown.fen}:${square}`}
              object={nodes[model]}
              // A promoting pawn waits on its last-rank square while the menu is up.
              home={squareToModel(promotion?.from === square ? promotion.to : square)}
              animation={animation}
              spawn={shown.spawns[square]}
              lifted={selected === square}
              dragPoint={dragging === square ? dragPoint : null}
              onDown={(e) => onPieceDown(e, square)}
              onHover={(over) => setCursor(over && (own || dests.includes(square)))}
            />
          )
        })}
      </group>

      {promotion && (
        <PromotionChoice3D
          accent={theme.accent}
          at={squareToModel(promotion.to)}
          color={promotion.color}
          nodes={nodes}
          animation={animation}
          onChoose={choosePromotion}
        />
      )}

      {/* Dots on the squares the selected piece can move to (rings around capturable pieces). */}
      {interactive &&
        dests.map((sq) => {
          const [x, z] = squareToModel(sq)
          const capture = !!chess.get(sq as Square)
          return (
            <mesh
              key={sq}
              position={[x, 0.03, z]}
              rotation-x={-Math.PI / 2}
              onPointerOver={() => setCursor(true)}
              onPointerOut={() => setCursor(false)}
            >
              {capture ? <ringGeometry args={[1.0, 1.2, 40]} /> : <circleGeometry args={[0.4, 32]} />}
              <meshBasicMaterial color="#141414" transparent opacity={0.4} depthWrite={false} />
            </mesh>
          )
        })}
    </group>
  )
}

/** The square of the king whose side is to move. */
function kingSquare(chess: Chess): string {
  for (const piece of chess.board().flat()) if (piece?.type === 'k' && piece.color === chess.turn()) return piece.square
  return 'e1'
}

function piecesOf(chess: Chess): PieceInfo[] {
  return chess
    .board()
    .flat()
    .filter((p) => p !== null)
    .map((p) => ({ square: p.square, model: `${p.color === 'w' ? 'white' : 'black'}_${PIECE_NAMES[p.type]}` }))
}

/**
 * Compares two positions. Each piece that appeared glides in from where a matching piece
 * vanished. One rule covers normal moves, castling (king and rook both glide), en passant,
 * and promotion (the new queen glides from where the pawn was).
 */
function glideStarts(before: PieceInfo[], after: PieceInfo[]): Record<string, Vec3> {
  const same = (a: PieceInfo, b: PieceInfo) => a.square === b.square && a.model === b.model
  const appeared = after.filter((a) => !before.some((b) => same(a, b)))
  const vanished = before.filter((b) => !after.some((a) => same(a, b)))
  const spawns: Record<string, Vec3> = {}
  for (const piece of appeared) {
    const color = piece.model.split('_')[0]
    let index = vanished.findIndex((v) => v.model === piece.model)
    if (index === -1) index = vanished.findIndex((v) => v.model === `${color}_pawn`) // promotion
    if (index === -1) continue
    const [x, z] = squareToModel(vanished[index].square)
    spawns[piece.square] = [x, 0, z]
    vanished.splice(index, 1)
  }
  return spawns
}

/**
 * One-time setup of the loaded model. Returns its materials so the scene can animate them.
 *  - emissive = the material's own colour, so raising emissiveIntensity makes it "self-lit"
 *  - board squares are drawn slightly behind, so flattened pieces never flicker against them
 */
/** Sets the pieces' colours, roughness, metal and glow, and the board's edge colour, from a theme. */
function applyTheme(theme: Theme, materials: Record<string, THREE.Material>) {
  for (const [name, key] of Object.entries(PIECE_MATERIALS)) {
    const m = materials[name] as THREE.MeshStandardMaterial
    const spec = theme.pieces[key]
    m.color.set(spec.color)
    m.emissive.set(spec.color)
    m.roughness = spec.roughness
    m.metalness = spec.metalness ?? 0
    m.userData.glow = spec.glow ?? 0
  }
  // The board's squares are covered by the painted surface; this colours its sides.
  for (const name of ['Chess board Bright Square', 'Chess Board Dark Square']) {
    const m = materials[name] as THREE.MeshStandardMaterial
    m.color.set(theme.board.edge)
    m.emissive.set(theme.board.edge)
  }
}

function prepareModel(nodes: Record<string, THREE.Object3D>, materials: Record<string, THREE.Material>) {
  const list = Object.values(materials) as THREE.MeshStandardMaterial[]
  for (const m of list) {
    m.emissive.copy(m.color)
    m.emissiveIntensity = 0
    m.metalness = 0
  }
  for (const name of ['Chess board Bright Square', 'Chess Board Dark Square']) {
    const m = materials[name] as THREE.MeshStandardMaterial
    m.polygonOffset = true
    m.polygonOffsetFactor = 1
    m.polygonOffsetUnits = 4
  }
  nodes.board.traverse((child) => {
    child.receiveShadow = true
  })
  return list
}

type PieceProps = {
  object: THREE.Object3D
  home: [number, number]
  animation: RefObject<SetAnimation> // its sideAngle turns the piece to face the player
  spawn?: Vec3
  lifted: boolean
  dragPoint: RefObject<THREE.Vector3> | null
  onDown: (e: ThreeEvent<PointerEvent>) => void
  onHover: (over: boolean) => void
}

/**
 * One piece. It glides to its square (raised when selected), or follows the pointer while dragged.
 * It also turns to face the player: seen from above, the pieces then read as upright icons,
 * matching the 2D board's images from either side.
 */
function Piece({ object, home, animation, spawn, lifted, dragPoint, onDown, onHover }: PieceProps) {
  // Each piece gets its own copy of the model node (the geometry itself is shared, not copied).
  const clone = useMemo(() => {
    const copy = object.clone()
    copy.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) child.castShadow = child.receiveShadow = true
    })
    return copy
  }, [object])
  const ref = useRef<THREE.Group>(null)

  const before = useMemo(() => new THREE.Vector3(Infinity, 0, 0), [])

  useFrame((_, delta) => {
    const group = ref.current
    if (!group) return
    group.rotation.y = animation.current.sideAngle // turns in step with the camera
    if (dragPoint) {
      group.position.copy(dragPoint.current)
    } else {
      const k = 1 - Math.exp(-delta * 16) // smooth, frame-rate independent easing
      group.position.x += (home[0] - group.position.x) * k
      group.position.z += (home[1] - group.position.z) * k
      group.position.y += ((lifted ? LIFT : 0) - group.position.y) * k
    }
    // Shadows are only redrawn when something moves: tell the scene if this piece did.
    if (group.position.distanceToSquared(before) > 1e-8) {
      animation.current.shadowsDirty = true
      before.copy(group.position)
    }
  })

  return (
    <group
      ref={ref}
      position={spawn ?? [home[0], 0, home[1]]}
      rotation-y={animation.current.sideAngle}
      onPointerDown={onDown}
      onPointerOver={() => onHover(true)}
      onPointerOut={() => onHover(false)}
    >
      <primitive object={clone} />
    </group>
  )
}
