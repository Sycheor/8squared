// Material counting for the rows beside the 2D board (copied onto the 3D board): the pieces each
// side has captured, plus the points lead.
import { Chess } from 'chess.js'

export type PieceType = 'q' | 'r' | 'b' | 'n' | 'p'
export const PIECE_VALUES: Record<PieceType, number> = { q: 9, r: 5, b: 3, n: 3, p: 1 }
const ORDER: PieceType[] = ['q', 'r', 'b', 'n', 'p']
const START: Record<PieceType, number> = { q: 1, r: 2, b: 2, n: 2, p: 8 }

function count(fen: string) {
  const counts = { w: { q: 0, r: 0, b: 0, n: 0, p: 0 }, b: { q: 0, r: 0, b: 0, n: 0, p: 0 } }
  for (const piece of new Chess(fen).board().flat()) {
    if (piece && piece.type !== 'k') counts[piece.color][piece.type as PieceType]++
  }
  return counts
}

/**
 * The material imbalance, Lichess-style: for each side, the opponent's piece types it is up on
 * (most valuable first), and its points lead (0 for the side that's behind or level).
 * Traded pieces cancel out, so this only shows what one side actually has extra.
 */
export function materialDiff(fen: string) {
  const c = count(fen)
  const up = { w: [] as PieceType[], b: [] as PieceType[] }
  let score = 0 // positive: White is ahead
  for (const type of ORDER) {
    const diff = c.w[type] - c.b[type]
    for (let i = 0; i < Math.abs(diff); i++) up[diff > 0 ? 'w' : 'b'].push(type)
    score += diff * PIECE_VALUES[type]
  }
  return { up, lead: { w: Math.max(0, score), b: Math.max(0, -score) } }
}

/** Every piece each side has lost so far, most valuable first (never negative, even after promotions). */
export function capturedPieces(fen: string) {
  const c = count(fen)
  const lost = { w: [] as PieceType[], b: [] as PieceType[] }
  for (const color of ['w', 'b'] as const) {
    for (const type of ORDER) for (let i = 0; i < START[type] - c[color][type]; i++) lost[color].push(type)
  }
  return lost
}
