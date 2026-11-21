// Sound effects. Files live in public/audio/ (from Kenney's "Interface Sounds" pack, CC0).
//
// Built for the lowest possible delay:
//  - all files are downloaded and decoded as soon as this module loads, not on the first move
//  - the audio engine is "unlocked" on the very first press anywhere on the page
//  - playSound() is synchronous: no waiting, the sound starts in the same instant it's called

const SOUNDS = {
  move: { file: 'audio/drop_003.wav', volume: 1 }, // this file is recorded quietly, so full volume
  capture: { file: 'audio/woodenCapture.wav', volume: 0.6 }, // loud recording, so a bit quieter
  checkmate: { file: 'audio/close_002.wav', volume: 0.8 }, // replaces the move/capture sound on mate
  illegal: { file: 'audio/error_001.wav', volume: 0.5 },
  edge: { file: 'audio/error_005.wav', volume: 0.45 }, // stepping past the start or end of the moves
  back: { file: 'audio/question_004.wav', volume: 0.45 }, // going back through the moves
  whoosh: { file: 'audio/whoosh.wav', volume: 0.5 }, // the camera flight between 3D and 2D
} satisfies Record<string, { file: string; volume: number }>

type SoundName = keyof typeof SOUNDS

// latencyHint 0 asks for the smallest audio buffer the device supports: the least output delay.
const ctx = new AudioContext({ latencyHint: 0 })
const buffers = new Map<SoundName, AudioBuffer>()

for (const name of Object.keys(SOUNDS) as SoundName[]) {
  fetch(`${import.meta.env.BASE_URL}${SOUNDS[name].file}`)
    .then((res) => res.arrayBuffer())
    .then((data) => ctx.decodeAudioData(data))
    .then((buffer) => buffers.set(name, buffer))
    .catch(() => {}) // a missing sound should never break the board
}

// Browsers keep audio paused until the user interacts, and each browser accepts different events
// as that interaction (Chrome: a press; Safari, iPhone and iPad: a click, release or finished touch).
// Listening for all of them wakes the audio on the first one the browser accepts.
// iPhone/iPad: treat this page's sounds like media playback, so the ring/silent switch doesn't mute
// them (Safari 17+; other browsers don't have this and skip it).
const audioSession = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
if (audioSession) audioSession.type = 'playback'

let warmedUp = false
const unlock = () => {
  if (ctx.state !== 'running') void ctx.resume().catch(() => {})
  // iOS only fully unlocks audio once a sound has started inside a tap: play one silent sample.
  if (!warmedUp) {
    warmedUp = true
    const silence = ctx.createBufferSource()
    silence.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
    silence.connect(ctx.destination)
    silence.start()
  }
}
for (const event of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchend', 'click', 'keydown'] as const) {
  window.addEventListener(event, unlock, { capture: true, passive: true })
}

export function playSound(name: SoundName) {
  // If the capture sound is missing, fall back to the normal move sound.
  const buffer = buffers.get(name) ?? (name === 'capture' ? buffers.get('move') : undefined)
  if (!buffer) return
  if (ctx.state === 'running') return start(name, buffer)
  // Audio is still waking up (or was paused by the system): play as soon as it's running,
  // rather than starting the sound into silence.
  ctx.resume().then(
    () => start(name, buffer),
    () => {},
  )
}

function start(name: SoundName, buffer: AudioBuffer) {
  const source = ctx.createBufferSource()
  source.buffer = buffer
  const gain = ctx.createGain()
  gain.gain.value = SOUNDS[name].volume
  source.connect(gain).connect(ctx.destination)
  source.start()
}
