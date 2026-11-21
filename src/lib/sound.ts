// Sound effects. Files live in public/audio/ (from Kenney's "Interface Sounds" pack, CC0).
//
// Built for the lowest possible delay:
//  - all files are downloaded and decoded as soon as this module loads, not on the first move
//  - the audio engine is "unlocked" on the very first press anywhere on the page
//  - playSound() is synchronous: no waiting, the sound starts in the same instant it's called

const SOUNDS = {
  move: { file: 'audio/drop_003.wav', volume: 1 }, // this file is recorded quietly, so full volume
  capture: { file: 'audio/capture.wav', volume: 1 },
  illegal: { file: 'audio/error_001.wav', volume: 0.5 },
} satisfies Record<string, { file: string; volume: number }>

type SoundName = keyof typeof SOUNDS

// "interactive" asks the browser for its smallest audio buffer, i.e. the least output delay.
const ctx = new AudioContext({ latencyHint: 'interactive' })
const buffers = new Map<SoundName, AudioBuffer>()

for (const name of Object.keys(SOUNDS) as SoundName[]) {
  fetch(`${import.meta.env.BASE_URL}${SOUNDS[name].file}`)
    .then((res) => res.arrayBuffer())
    .then((data) => ctx.decodeAudioData(data))
    .then((buffer) => buffers.set(name, buffer))
    .catch(() => {}) // a missing sound should never break the board
}

// Browsers keep audio paused until the user interacts. Resume on the first press so that
// the first move's sound isn't delayed by the engine waking up.
const unlock = () => {
  if (ctx.state === 'suspended') void ctx.resume()
}
for (const event of ['pointerdown', 'keydown'] as const) {
  window.addEventListener(event, unlock, { capture: true, passive: true })
}

export function playSound(name: SoundName) {
  // If the capture sound is missing, fall back to the normal move sound.
  const buffer = buffers.get(name) ?? (name === 'capture' ? buffers.get('move') : undefined)
  if (!buffer) return
  unlock()
  const source = ctx.createBufferSource()
  source.buffer = buffer
  const gain = ctx.createGain()
  gain.gain.value = SOUNDS[name].volume
  source.connect(gain).connect(ctx.destination)
  source.start()
}
