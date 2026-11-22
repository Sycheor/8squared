// Sound effects. Files live in src/assets/audio/ (from Kenney's "Interface Sounds" pack, CC0).
//
// Built for the lowest possible delay:
//  - all files are downloaded and decoded as soon as this module loads, not on the first move
//  - the audio engine is "unlocked" on the very first press anywhere on the page, and repaired on
//    any later press if the system paused or broke it
//  - playSound() is synchronous: no waiting, the sound starts in the same instant it's called

import { onPageLeave } from './pageLifecycle.ts'
// Imported, so each built file's name has a fingerprint: a browser can never reuse a stale copy.
import drop003Url from '../assets/audio/drop_003.wav?url'
import woodenCaptureUrl from '../assets/audio/woodenCapture.wav?url'
import close002Url from '../assets/audio/close_002.wav?url'
import error001Url from '../assets/audio/error_001.wav?url'
import error005Url from '../assets/audio/error_005.wav?url'
import question004Url from '../assets/audio/question_004.wav?url'
import whooshUrl from '../assets/audio/whoosh.wav?url'

const SOUNDS = {
  move: { file: drop003Url, volume: 1 }, // this file is recorded quietly, so full volume
  capture: { file: woodenCaptureUrl, volume: 0.6 }, // loud recording, so a bit quieter
  checkmate: { file: close002Url, volume: 0.8 }, // replaces the move/capture sound on mate
  illegal: { file: error001Url, volume: 0.5 },
  edge: { file: error005Url, volume: 0.45 }, // stepping past the start or end of the moves
  back: { file: question004Url, volume: 0.45 }, // going back through the moves
  whoosh: { file: whooshUrl, volume: 0.5 }, // the camera flight between 3D and 2D
} satisfies Record<string, { file: string; volume: number }>

type SoundName = keyof typeof SOUNDS

// latencyHint 0 asks for the smallest audio buffer the device supports: the least output delay.
function makeContext() {
  const context = new AudioContext({ latencyHint: 0 })
  // Pausing and resuming legitimately stops the clock, so start the stuck-clock check afresh.
  context.onstatechange = () => (lastClock = { audio: -1, wall: 0 })
  return context
}
// A running context's clock always moves forward; if it hasn't moved in half a second, it's stuck.
let lastClock = { audio: -1, wall: 0 }
let ctx = makeContext()
// Leaving the page: release the audio hardware (the page reloads if it's brought back).
onPageLeave(() => void ctx.close().catch(() => {}))
const buffers = new Map<SoundName, AudioBuffer>()

// Download and decode every sound. Run again later for any that failed (e.g. a dropped connection),
// so a missing sound comes back without a reload. Decoded sounds work in any audio context.
const loading = new Set<SoundName>()
function loadMissing() {
  for (const name of Object.keys(SOUNDS) as SoundName[]) {
    if (buffers.has(name) || loading.has(name)) continue
    loading.add(name)
    fetch(SOUNDS[name].file)
      .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(res.statusText))))
      .then((data) => ctx.decodeAudioData(data))
      .then((buffer) => buffers.set(name, buffer))
      .catch(() => {}) // a missing sound should never break the board
      .finally(() => loading.delete(name))
  }
}
loadMissing()

// iPhone/iPad: treat this page's sounds like media playback, so the ring/silent switch doesn't mute
// them (Safari 17+; other browsers don't have this and skip it).
const audioSession = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
if (audioSession) audioSession.type = 'playback'

// Audio can stop working while the page is open: the browser pauses it when the tab is hidden, the
// phone is locked or the laptop sleeps, and Safari and phones sometimes leave it stuck afterwards
// ("interrupted", or "running" with a clock that no longer moves). Changing headphones or speakers
// can do the same. A stuck audio context never recovers, so we replace it with a fresh one.
let warmedUp = false
let outputChanged = false
let lastGestureAt = -Infinity
navigator.mediaDevices?.addEventListener?.('devicechange', () => (outputChanged = true))

function replaceContext() {
  void ctx.close().catch(() => {})
  ctx = makeContext()
  warmedUp = false
  outputChanged = false
}

function clockStuck() {
  const now = performance.now()
  const stuck = ctx.currentTime === lastClock.audio && now - lastClock.wall > 500
  if (ctx.currentTime !== lastClock.audio) lastClock = { audio: ctx.currentTime, wall: now }
  return stuck
}

/** Browsers keep audio paused until the user interacts. Called on every press, tap and key, so the
 *  audio wakes on the first one (and wakes again after the system pauses it). */
function unlock() {
  lastGestureAt = performance.now()
  loadMissing()
  if (outputChanged || ctx.state === 'closed' || (ctx.state === 'running' && clockStuck())) replaceContext()
  if (ctx.state !== 'running') {
    warmedUp = false
    void wake()
  }
  // iOS only unlocks audio once a sound has started inside a tap: play one silent sample.
  if (!warmedUp) {
    warmedUp = true
    const silence = ctx.createBufferSource()
    silence.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
    silence.connect(ctx.destination)
    silence.start()
  }
}
// Each browser accepts different events as "the user interacted" (Chrome: a press; Safari, iPhone
// and iPad: a click, release or finished touch), so listen for all of them.
for (const event of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchend', 'click', 'keydown'] as const) {
  window.addEventListener(event, unlock, { capture: true, passive: true })
}

/** Gets the audio running. If it doesn't resume quickly (a stuck context), starts a fresh one. */
let waking: Promise<boolean> | null = null
function wake(): Promise<boolean> {
  if (ctx.state === 'running') return Promise.resolve(true)
  if (waking) return waking
  const attempt = ctx
  const timeout = new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 300))
  const resumed = attempt.resume().then(
    () => true,
    () => false,
  )
  waking = Promise.race([resumed, timeout]).then((ok) => {
    waking = null
    if (ok && attempt.state === 'running') return true
    if (attempt !== ctx) return ctx.state === 'running'
    // Before the first tap the browser blocks audio on purpose: wait for one rather than replacing.
    if (performance.now() - lastGestureAt > 1000) return false
    // Stuck. We're still within the user's tap, so a fresh context is allowed to start straight away.
    replaceContext()
    return ctx.resume().then(
      () => ctx.state === 'running',
      () => false,
    )
  })
  return waking
}

export function playSound(name: SoundName) {
  // If the capture sound is missing, fall back to the normal move sound.
  const buffer = buffers.get(name) ?? (name === 'capture' ? buffers.get('move') : undefined)
  if (!buffer) return void loadMissing()
  if (ctx.state === 'running' && !clockStuck()) return start(name, buffer)
  // Audio is still waking up (or was paused by the system): play as soon as it's running,
  // rather than starting the sound into silence.
  void wake().then((ok) => ok && start(name, buffer))
}

function start(name: SoundName, buffer: AudioBuffer) {
  const source = ctx.createBufferSource()
  source.buffer = buffer
  const gain = ctx.createGain()
  gain.gain.value = SOUNDS[name].volume
  source.connect(gain).connect(ctx.destination)
  source.start()
}
