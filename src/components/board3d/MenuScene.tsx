// The 3D scene behind the menu: the chess set at an angle, gently swaying, and the camera
// flight to an overhead view that lines up exactly with the 2D board underneath.
import { Environment, Lightformer, PerformanceMonitor } from '@react-three/drei'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import type { BloomEffect } from 'postprocessing'
import { Suspense, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { lightMode } from '../../lib/crashGuard.ts'
import { GLOW_SMOOTHING, MAX_DPR, SHADOW_MAP_SIZE } from '../../lib/device.ts'
import { playSound } from '../../lib/sound.ts'
import { useSettingsStore } from '../../store/settingsStore.ts'
import { useTheme } from '../../themes/applyTheme.ts'
import ChessSet3D, { type Orbit, type SetAnimation } from './ChessSet3D.tsx'

const FOV = 35 // vertical field of view, degrees
const FLIGHT_SECONDS = 1.6
const SIDE_SWITCH_SECONDS = 1.4
// The whoosh peaks 0.13 s into the sound. It's timed so the peak lands with the camera's fastest
// movement (the flight eases in and out, so that's around the middle), not the arrival.
const WHOOSH_PEAK_SECONDS = 0.13
const WHOOSH_PEAK_AT = 0.45 // fraction of the flight
const RETURN_HOLD_SECONDS = 0.4 // when going back to 3D: hold overhead while the 3D view fades in
const ELEVATION = THREE.MathUtils.degToRad(50) // starting camera height angle (the player can drag to change it)
const KEY_LIGHT = 2.6
const FILL_LIGHT = 1.1

/** Screen space (in px) covered by the menu panel, so the board can be centred in what's left. */
export type Insets = { left: number; bottom: number }

type Props = {
  fen: string
  lastMove?: string
  orientation: 'white' | 'black'
  flying: boolean // fly from the menu view down onto the 2D board
  returning: boolean // the reverse: start lined up with the 2D board and lift back to the menu view
  insets: Insets
  onMove: (from: string, to: string, promotion?: string) => void
  onArrived: () => void
  onReturned: () => void
  onHalfway: () => void // the reverse flight is halfway: time to bring the menu panel in
  paused: boolean // hidden behind the 2D board: stop rendering entirely (costs nothing)
  readyRequest: number // bumped when the page wants to know the next frame has been drawn
  onReady: () => void // the first frame has been drawn
}

export default function MenuScene(props: Props) {
  return (
    // `flat` turns off tone mapping, so colours come out exactly as written (matching the 2D board).
    // dpr caps the resolution on high-density screens (lower on phones); auto quality can lower it further.
    <Canvas
      frameloop={props.paused ? 'never' : 'always'}
      flat
      shadows="percentage"
      dpr={[1, lightMode ? 1 : MAX_DPR]}
      camera={{ fov: FOV, near: 0.1, far: 200, position: [0, 8, 10] }}
    >
      <Suspense fallback={null}>
        <Scene {...props} />
      </Suspense>
    </Canvas>
  )
}

type Flight = {
  t: number
  fromPos: THREE.Vector3
  fromQuat: THREE.Quaternion
  toPos: THREE.Vector3
  toQuat: THREE.Quaternion
  whooshed?: boolean
  done: boolean
}

function Scene(props: Props) {
  const { fen, lastMove, orientation, flying, returning, insets, onMove, onArrived, onReturned, onHalfway, onReady } =
    props
  const { camera, size } = useThree()
  const sideOf = (o: 'white' | 'black') => (o === 'white' ? 0 : Math.PI)
  const animation = useRef<SetAnimation>({ flatten: 0, flat: 0, sideAngle: sideOf(orientation), shadowsDirty: true })
  // Switching sides: one eased timeline turns the camera, the pieces and the engraving together.
  const sideSwitch = useRef({ from: sideOf(orientation), to: sideOf(orientation), t: 1 })
  const orbit = useRef<Orbit>({ azimuth: 0, elevation: ELEVATION, zoom: 1 }) // changed by dragging / scrolling
  const flight = useRef<Flight | null>(null)
  // The page asks "tell me when you've drawn a frame" by bumping readyRequest (e.g. when coming back
  // from the 2D board); the next frame answers it. A numbered request can't be used up by a stray
  // frame drawn just as the view paused, which a simple on/off flag could.
  const answered = useRef(-1)
  const homecoming = useRef<{
    t: number
    pos: THREE.Vector3
    quat: THREE.Quaternion
    halfway: boolean
    whooshed?: boolean
    done: boolean
  } | null>(null)
  // Started from the animation's own progress (not a timer), so it stays in sync even if frames are slow.
  const whoosh = () => useSettingsStore.getState().soundOn && playSound('whoosh')
  const whooshPoint = WHOOSH_PEAK_AT - WHOOSH_PEAK_SECONDS / FLIGHT_SECONDS
  const keyLight = useRef<THREE.DirectionalLight>(null)
  const fillLight = useRef<THREE.HemisphereLight>(null)
  const shownZoom = useRef(1) // eases towards orbit.zoom, so scrolling zooms smoothly
  const shownInsets = useRef({ ...insets }) // eases towards insets, so the board glides when a panel moves
  const rimLight = useRef<THREE.DirectionalLight>(null)
  const bloom = useRef<BloomEffect>(null)
  const reducedMotion = useRef(window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const theme = useTheme()
  const settings = useSettingsStore()
  const { gl, setDpr } = useThree()

  // Auto quality. The settings say which effects you want; this steps down from there if the frame
  // rate drops, and stays there:
  //   0 = everything on · 1 = no reflections · 2 = no glow either · 3 = also lower resolution
  // A device whose last visit crashed starts at the lightest level (see crashGuard.ts).
  const [level, setLevel] = useState(lightMode ? 3 : 0)
  const reflections = settings.reflections && level < 1
  const bloomOn = settings.bloom && level < 2
  useEffect(() => setDpr(level >= 3 ? 1 : Math.min(window.devicePixelRatio, MAX_DPR)), [level, setDpr])

  // Shadows are redrawn only when something moves (not every frame): see shadowsDirty.
  useEffect(() => {
    gl.shadowMap.autoUpdate = false
    gl.shadowMap.needsUpdate = true
  }, [gl])
  const lastShape = useRef({ flatten: -1, sideAngle: -1 })

  useFrame((state, rawDelta) => {
    const cam = camera as THREE.PerspectiveCamera
    // A slow frame (e.g. the first after resuming) moves animations at most 1/30 s, so the camera
    // slows down for a moment instead of jumping ahead.
    const delta = Math.min(rawDelta, 1 / 20)

    const sw = sideSwitch.current
    if (sw.to !== sideOf(orientation))
      Object.assign(sw, { from: animation.current.sideAngle, to: sideOf(orientation), t: 0 })
    sw.t = Math.min(1, sw.t + delta / SIDE_SWITCH_SECONDS)
    animation.current.sideAngle = sw.from + (sw.to - sw.from) * easeInOutCubic(sw.t)

    if (returning) {
      flight.current = null // forget the last flight down (the scene was paused the moment it landed)
      // Start exactly where the forward flight ends (overhead, flat, lined up with the 2D board),
      // hold there while this view fades in over the 2D board, then lift back to the menu view.
      homecoming.current ??= (() => {
        const overhead = planFlight(cam, size, orientation)
        return {
          t: -RETURN_HOLD_SECONDS / FLIGHT_SECONDS,
          pos: overhead.toPos,
          quat: overhead.toQuat,
          halfway: false,
          done: false,
        }
      })()
      const h = homecoming.current
      h.t = Math.min(1, h.t + delta / FLIGHT_SECONDS)
      const t = Math.max(0, h.t)
      const e = easeInOutCubic(t)
      const { azimuth, elevation, zoom } = orbit.current
      const pose = restingPose(size, insets, animation.current.sideAngle + azimuth, elevation, zoom)
      const poseQuat = new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().lookAt(pose.position, pose.target, new THREE.Vector3(0, 1, 0)),
      )
      cam.position.lerpVectors(h.pos, pose.position, e)
      cam.quaternion.slerpQuaternions(h.quat, poseQuat, e)
      animation.current.flatten = 1 - smoothstep(0.15, 0.7, t) // pieces grow back to full height
      animation.current.flat = 1 - smoothstep(0, 0.5, t) // lighting and effects come back
      if (h.t >= whooshPoint && !h.whooshed) {
        h.whooshed = true
        whoosh() // peaks as the camera lifts away fastest
      }
      if (h.t >= 0.5 && !h.halfway) {
        h.halfway = true
        onHalfway()
      }
      if (h.t >= 1 && !h.done) {
        h.done = true
        onReturned()
      }
    } else if (flying) {
      homecoming.current = null // e.g. flying down again while the camera was still settling
      flight.current ??= planFlight(cam, size, orientation)
      const f = flight.current
      f.t = Math.min(1, f.t + delta / FLIGHT_SECONDS)
      const e = easeInOutCubic(f.t)
      cam.position.lerpVectors(f.fromPos, f.toPos, e)
      cam.quaternion.slerpQuaternions(f.fromQuat, f.toQuat, e)
      animation.current.flatten = smoothstep(0.3, 0.85, f.t)
      animation.current.flat = smoothstep(0.5, 1, f.t)
      if (f.t >= whooshPoint && !f.whooshed) {
        f.whooshed = true
        whoosh() // peaks as the camera swoops down fastest
      }
      if (f.t >= 1 && !f.done) {
        f.done = true
        onArrived()
      }
    } else {
      homecoming.current = null
      flight.current = null
      animation.current.flatten = 0
      animation.current.flat = 0
      const sway = reducedMotion.current ? 0 : Math.sin(state.clock.elapsedTime * 0.25) * 0.08
      const { azimuth, elevation, zoom } = orbit.current
      shownZoom.current += (zoom - shownZoom.current) * (1 - Math.exp(-delta * 12))
      const ease = 1 - Math.exp(-delta * 6)
      shownInsets.current.left += (insets.left - shownInsets.current.left) * ease
      shownInsets.current.bottom += (insets.bottom - shownInsets.current.bottom) * ease
      const pose = restingPose(
        size,
        shownInsets.current,
        animation.current.sideAngle + azimuth + sway,
        elevation,
        shownZoom.current,
      )
      cam.position.copy(pose.position)
      cam.up.set(0, 1, 0) // always aim with the sky as "up" (never inherit a stale value)
      cam.lookAt(pose.target)
    }

    // Fade the lighting out as the colours go flat, so the last frame matches the 2D board.
    const lit = 1 - animation.current.flat
    if (keyLight.current) keyLight.current.intensity = KEY_LIGHT * lit
    if (fillLight.current) fillLight.current.intensity = FILL_LIGHT * lit
    state.scene.environmentIntensity = lit

    // Redraw shadows only on frames where a piece moved or the set changed shape or turned.
    // (Moving the camera doesn't change shadows, so the idle sway costs nothing here.)
    const a = animation.current
    if (a.flatten !== lastShape.current.flatten || a.sideAngle !== lastShape.current.sideAngle) {
      a.shadowsDirty = true
      lastShape.current = { flatten: a.flatten, sideAngle: a.sideAngle }
    }
    if (a.shadowsDirty) {
      state.gl.shadowMap.needsUpdate = true
      a.shadowsDirty = false
    }

    if (answered.current !== props.readyRequest) {
      answered.current = props.readyRequest
      onReady() // this frame (already posed correctly) will be on screen: the view can fade in
    }
    // The rim light sits behind the board, opposite the player, so it outlines the pieces' edges.
    if (rimLight.current) {
      const a = animation.current.sideAngle
      rimLight.current.position.set(-Math.sin(a) * 8, 4, -Math.cos(a) * 8)
      rimLight.current.intensity = theme.rim.intensity * lit
    }
    if (bloom.current) bloom.current.intensity = theme.bloom * lit // glow fades out for the 2D board too
  })

  return (
    <>
      {/* Steps quality down when the frame rate drops, instantly (a crossfade would freeze the picture
          mid-drag) and only ever down (stepping back up and down again rebuilds the effects each
          time, which causes stutters). */}
      <PerformanceMonitor onDecline={() => setLevel((l) => Math.min(3, l + 1))} />
      <hemisphereLight ref={fillLight} args={['#ffffff', '#3a3a3a', FILL_LIGHT]} />
      <directionalLight
        ref={keyLight}
        position={[5, 12, 7]}
        intensity={KEY_LIGHT}
        castShadow
        shadow-mapSize={[SHADOW_MAP_SIZE, SHADOW_MAP_SIZE]}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={6}
        shadow-camera-bottom={-6}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
      />
      {/* Soft studio reflections, generated in code (nothing downloaded). */}
      <Environment resolution={128} frames={1}>
        <Lightformer intensity={2} position={[0, 6, -6]} scale={[12, 4, 1]} />
        <Lightformer intensity={1.2} position={[-7, 3, 3]} rotation-y={Math.PI / 2} scale={[8, 3, 1]} />
      </Environment>
      <directionalLight ref={rimLight} color={theme.rim.color} intensity={theme.rim.intensity} />
      <ChessSet3D
        fen={fen}
        side={orientation}
        showEvalBar={settings.evalBar3d}
        theme={theme}
        reflective={reflections}
        lastMove={lastMove}
        interactive={!flying && !returning}
        animation={animation}
        orbit={orbit}
        onMove={onMove}
      />
      {bloomOn && (
        // Bloom: bright things (highlights, neon, sunlit edges) softly glow. Only the brightest parts
        // glow (threshold), so the board itself stays crisp.
        <EffectComposer multisampling={level === 0 ? GLOW_SMOOTHING : 0}>
          <Bloom ref={bloom} intensity={theme.bloom} luminanceThreshold={0.92} luminanceSmoothing={0.08} mipmapBlur />
        </EffectComposer>
      )}
    </>
  )
}

/** The angled menu view, with the board centred in the part of the screen the panel doesn't cover. */
function restingPose(
  size: { width: number; height: number },
  insets: Insets,
  azimuth: number, // 0 = from White's side, PI = from Black's side
  elevation: number,
  zoom: number,
) {
  const fov = THREE.MathUtils.degToRad(FOV)
  const freeWidth = size.width - insets.left
  const freeHeight = size.height - insets.bottom
  // Fit a circle around the board (radius in squares) into the free space. A circle looks the same
  // size from every angle, so rotating the camera never makes the board zoom in and out.
  const RADIUS = 4.9
  const pixelsPerUnit = Math.min(freeWidth, freeHeight * 1.05) / (2 * RADIUS)
  const distance = (size.height / (2 * Math.tan(fov / 2) * pixelsPerUnit)) * zoom

  const target = new THREE.Vector3(0, 0, 0)
  const direction = new THREE.Vector3(
    Math.sin(azimuth) * Math.cos(elevation),
    Math.sin(elevation),
    Math.cos(azimuth) * Math.cos(elevation),
  )
  const position = target.clone().addScaledVector(direction, distance)

  // Slide the camera sideways/down so the board appears in the middle of the free space.
  const unitsPerPixel = (2 * distance * Math.tan(fov / 2)) / size.height
  const forward = direction.clone().negate()
  const right = new THREE.Vector3().crossVectors(forward, new THREE.Vector3(0, 1, 0)).normalize()
  const up = new THREE.Vector3().crossVectors(right, forward).normalize()
  const shift = right
    .multiplyScalar((-insets.left / 2) * unitsPerPixel)
    .addScaledVector(up, (-insets.bottom / 2) * unitsPerPixel)
  return { position: position.add(shift), target: target.add(shift) }
}

/**
 * Where the camera must end up so the 3D board covers exactly the 2D board's rectangle.
 * Looking straight down, the board's on-screen size depends only on height:
 *   height = boardSize * screenHeight / (2 * boardPixels * tan(fov / 2))
 * and moving the camera sideways moves the board around the screen.
 */
function planFlight(
  cam: THREE.PerspectiveCamera,
  size: { width: number; height: number },
  orientation: 'white' | 'black',
): Flight {
  const fov = THREE.MathUtils.degToRad(cam.fov)
  // Measure chessground's drawn board, not its container: chessground rounds the board down to
  // whole pixels per square (e.g. a 326 px container draws a 320 px board in its top-left).
  const rect = document.querySelector('[data-board2d] cg-board')?.getBoundingClientRect()
  const boardPixels = rect ? rect.height : size.height * 0.8
  const centerX = rect ? rect.left + rect.width / 2 : size.width / 2
  const centerY = rect ? rect.top + rect.height / 2 : size.height / 2

  const pixelsPerUnit = boardPixels / 8
  const height = size.height / (2 * Math.tan(fov / 2) * pixelsPerUnit)
  const side = orientation === 'white' ? 1 : -1
  const toPos = new THREE.Vector3(
    ((size.width / 2 - centerX) / pixelsPerUnit) * side,
    height,
    ((size.height / 2 - centerY) / pixelsPerUnit) * side,
  )
  // Look straight down, with White's side at the bottom of the screen (or Black's, if flipped).
  const look = new THREE.Matrix4().lookAt(toPos, new THREE.Vector3(toPos.x, 0, toPos.z), new THREE.Vector3(0, 0, -side))
  const toQuat = new THREE.Quaternion().setFromRotationMatrix(look)

  return { t: 0, fromPos: cam.position.clone(), fromQuat: cam.quaternion.clone(), toPos, toQuat, done: false }
}

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
const smoothstep = (a: number, b: number, t: number) => {
  const x = Math.min(1, Math.max(0, (t - a) / (b - a)))
  return x * x * (3 - 2 * x)
}
