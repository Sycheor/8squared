// Paints a theme's board (squares plus wood grain, marble veins or a neon grid) onto a canvas.
// The same picture is the 3D board's surface and the 2D board's background, so the two are
// pixel-identical when the camera lands overhead. A fixed random seed per theme makes the
// "random" grain and veins come out the same every time.
import { debugFlag, debugLog } from '../lib/debugOverlay.ts'
import type { Theme } from './themes.ts'

const cache = new Map<string, HTMLCanvasElement>()

/** The board as a square canvas `size` px across, from White's side (a8 top-left). Cached. */
export function boardSurface(theme: Theme, size = 2048): HTMLCanvasElement {
  const key = `${theme.id}:${size}`
  let canvas = cache.get(key)
  if (!canvas) {
    const t0 = performance.now()
    canvas = paint(theme, size)
    debugLog(`board pattern ${theme.id} ${size}px drawn in ${Math.round(performance.now() - t0)}ms`)
    cache.set(key, canvas)
  }
  return canvas
}

/** A smaller copy as an image URL, for the 2D board's CSS background. Cached.
 *
 *  Saved as WebP where the browser can. Safari can't, and its fallback, PNG, comes out over 1 MB for
 *  the textured boards (marble, walnut). On iPhones an image that size broke the page: its
 *  stylesheet stopped applying and other images failed (a white page). So Safari gets JPEG instead:
 *  about a tenth of the size, and the board has no transparency for JPEG to lose. It's then kept as
 *  a short "blob:" link to the image in memory, not the whole image written out as text. */
const urlCache = new Map<string, string>()
export function boardSurfaceUrl(theme: Theme): string {
  if (debugFlag('noimg')) {
    debugLog('noimg: skipping the 2D board image')
    return ''
  }
  let url = urlCache.get(theme.id)
  if (!url) {
    const t0 = performance.now()
    const canvas = boardSurface(theme, 1024)
    let dataUrl = canvas.toDataURL('image/webp', 0.92)
    if (!dataUrl.startsWith('data:image/webp')) dataUrl = canvas.toDataURL('image/jpeg', 0.9)
    debugLog(
      `board image saved as ${dataUrl.slice(5, 15)} (${Math.round(dataUrl.length / 1000)} KB text) in ${Math.round(performance.now() - t0)}ms`,
    )
    url = toObjectUrl(dataUrl)
    debugLog('board image link ready')
    urlCache.set(theme.id, url)
  }
  return url
}

/** Turns a "data:" URL into a "blob:" URL, straight away (no waiting, unlike canvas.toBlob), so a
 *  theme switch still applies in the same instant and the crossfade captures it. */
function toObjectUrl(dataUrl: string): string {
  const comma = dataUrl.indexOf(',')
  const type = dataUrl.slice(5, dataUrl.indexOf(';')) // "data:image/png;base64,..." → "image/png"
  const binary = atob(dataUrl.slice(comma + 1))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return URL.createObjectURL(new Blob([bytes], { type }))
}

function paint(theme: Theme, size: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')!
  const cell = size / 8
  const random = seeded(hash(theme.id))

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const light = (row + col) % 2 === 0 // a8 (top-left) is a light square
      const x = col * cell
      const y = row * cell
      ctx.save()
      ctx.beginPath()
      ctx.rect(x, y, cell, cell)
      ctx.clip()
      ctx.fillStyle = light ? theme.board.light : theme.board.dark
      ctx.fillRect(x, y, cell, cell)
      if (theme.board.style === 'wood') woodGrain(ctx, x, y, cell, light, (row + col) % 2 === 0, random)
      if (theme.board.style === 'marble') marbleVeins(ctx, x, y, cell, light, random)
      ctx.restore()
    }
  }
  if (theme.board.style === 'grid') neonGrid(ctx, size, theme.board.line ?? '#29f0ff')
  return canvas
}

/** Wood: fine wavy grain lines; neighbouring squares run in different directions, like inlay. */
function woodGrain(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cell: number,
  light: boolean,
  across: boolean,
  random: () => number,
) {
  const lines = 28
  for (let i = 0; i < lines; i++) {
    const offset = (i + random() * 0.8) * (cell / lines)
    const wobble = cell * (0.01 + random() * 0.02)
    const phase = random() * Math.PI * 2
    ctx.beginPath()
    for (let t = 0; t <= 1.001; t += 0.05) {
      const along = t * cell
      const side = offset + Math.sin(phase + t * 6) * wobble
      const [px, py] = across ? [x + along, y + side] : [x + side, y + along]
      if (t === 0) ctx.moveTo(px, py)
      else ctx.lineTo(px, py)
    }
    const dark = random() < 0.7
    ctx.strokeStyle = dark
      ? `rgba(60, 30, 10, ${(light ? 0.08 : 0.18) + random() * 0.1})`
      : `rgba(255, 235, 200, ${0.05 + random() * 0.06})`
    ctx.lineWidth = cell * (0.004 + random() * 0.01)
    ctx.stroke()
  }
  // A soft sheen across each square.
  const sheen = across ? ctx.createLinearGradient(x, y, x, y + cell) : ctx.createLinearGradient(x, y, x + cell, y)
  sheen.addColorStop(0, 'rgba(255,255,255,0.05)')
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)')
  sheen.addColorStop(1, 'rgba(0,0,0,0.06)')
  ctx.fillStyle = sheen
  ctx.fillRect(x, y, cell, cell)
}

/** Marble: soft cloudy patches plus a few thin, branching veins. */
function marbleVeins(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cell: number,
  light: boolean,
  random: () => number,
) {
  for (let i = 0; i < 6; i++) {
    const cx = x + random() * cell
    const cy = y + random() * cell
    const r = cell * (0.2 + random() * 0.5)
    const cloud = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
    const tone = light ? '120, 135, 150' : '120, 170, 190'
    cloud.addColorStop(0, `rgba(${tone}, ${0.06 + random() * 0.06})`)
    cloud.addColorStop(1, `rgba(${tone}, 0)`)
    ctx.fillStyle = cloud
    ctx.fillRect(x, y, cell, cell)
  }
  const veins = 2 + Math.floor(random() * 3)
  for (let v = 0; v < veins; v++) {
    let px = x + random() * cell
    let py = y - cell * 0.1
    let angle = Math.PI / 2 + (random() - 0.5) * 1.6
    ctx.beginPath()
    ctx.moveTo(px, py)
    for (let s = 0; s < 40; s++) {
      angle += (random() - 0.5) * 0.5
      px += Math.cos(angle) * cell * 0.035
      py += Math.sin(angle) * cell * 0.035
      ctx.lineTo(px, py)
    }
    ctx.strokeStyle = light
      ? `rgba(95, 110, 125, ${0.25 + random() * 0.2})`
      : `rgba(210, 230, 240, ${0.18 + random() * 0.15})`
    ctx.lineWidth = cell * (0.004 + random() * 0.008)
    ctx.stroke()
  }
}

/** Synthwave: glowing lines along every square edge. */
function neonGrid(ctx: CanvasRenderingContext2D, size: number, color: string) {
  const cell = size / 8
  ctx.save()
  ctx.strokeStyle = color
  ctx.shadowColor = color
  ctx.lineWidth = size * 0.0025
  for (const blur of [size * 0.012, size * 0.004]) {
    ctx.shadowBlur = blur
    ctx.beginPath()
    for (let i = 0; i <= 8; i++) {
      const p = Math.min(size - ctx.lineWidth / 2, Math.max(ctx.lineWidth / 2, i * cell))
      ctx.moveTo(p, 0)
      ctx.lineTo(p, size)
      ctx.moveTo(0, p)
      ctx.lineTo(size, p)
    }
    ctx.stroke()
  }
  ctx.restore()
}

/** A small, fast seeded random number generator (mulberry32). Same seed, same sequence. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hash(text: string) {
  let h = 2166136261
  for (const ch of text) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  return h
}
