// Small helpers that translate between chess.js (rules) and chessground (board UI).
import { Chess } from 'chess.js'
import type { Color, Dests, Key } from 'chessground/types'

/** All legal moves in the position, in the shape chessground wants: from-square -> to-squares. */
export function getDests(chess: Chess): Dests {
  const dests: Dests = new Map()
  for (const move of chess.moves({ verbose: true })) {
    const from = move.from as Key
    const targets = dests.get(from) ?? []
    targets.push(move.to as Key)
    dests.set(from, targets)
  }
  return dests
}

export function turnColor(chess: Chess): Color {
  return chess.turn() === 'w' ? 'white' : 'black'
}

/** True if moving from -> to is a pawn reaching the last rank (so we must ask which piece). */
export function isPromotion(fen: string, from: string, to: string): boolean {
  const piece = new Chess(fen).get(from as never)
  return piece?.type === 'p' && (to[1] === '8' || to[1] === '1')
}

/** Splits a UCI move like "e7e8q" into chessground squares. */
export function uciToSquares(uci: string): [Key, Key] {
  return [uci.slice(0, 2) as Key, uci.slice(2, 4) as Key]
}

/**
 * Turns an engine line (UCI moves) into readable moves with move numbers, one entry per move,
 * e.g. ["12. Nf3", "Nc6", "13. Bb5"] or ["12... Nc6", "13. Bb5"]. Each entry's `uci` is the line
 * up to and including that move, ready to be played.
 */
export function pvMoves(fen: string, pv: string[], maxMoves = 10): { label: string; uci: string[] }[] {
  const chess = new Chess(fen)
  const moves: { label: string; uci: string[] }[] = []
  for (const [i, uci] of pv.slice(0, maxMoves).entries()) {
    const moveNumber = chess.moveNumber()
    const whiteToMove = chess.turn() === 'w'
    let san: string
    try {
      san = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }).san
    } catch {
      break
    }
    const label = whiteToMove ? `${moveNumber}. ${san}` : i === 0 ? `${moveNumber}... ${san}` : san
    moves.push({ label, uci: pv.slice(0, i + 1) })
  }
  return moves
}

/** The same line as one string, e.g. "12. Nf3 Nc6 13. Bb5". */
export function formatPv(fen: string, pv: string[], maxMoves = 10): string {
  return pvMoves(fen, pv, maxMoves)
    .map((m) => m.label)
    .join(' ')
}

/** "+1.25", "-0.40", "#3", "#-2" — always from White's point of view. */
export function formatScore(cp: number | null, mate: number | null): string {
  if (mate !== null) return `#${mate}`
  if (cp === null) return '…'
  const pawns = cp / 100
  return `${pawns > 0 ? '+' : ''}${pawns.toFixed(2)}`
}

/** Describes why the game is over, or null if it isn't. */
export function gameOverText(chess: Chess): string | null {
  if (chess.isCheckmate()) return `Checkmate — ${chess.turn() === 'w' ? 'Black' : 'White'} wins`
  if (chess.isStalemate()) return 'Stalemate — draw'
  if (chess.isInsufficientMaterial()) return 'Insufficient material — draw'
  if (chess.isThreefoldRepetition()) return 'Threefold repetition — draw'
  if (chess.isDraw()) return '50-move rule — draw'
  return null
}

/** "1-0", "0-1" or "½-½" if the game is over, otherwise null. */
export function gameResult(chess: Chess): '1-0' | '0-1' | '½-½' | null {
  if (chess.isCheckmate()) return chess.turn() === 'w' ? '0-1' : '1-0'
  if (chess.isGameOver()) return '½-½'
  return null
}

/** True if one legal move turns position `a` into `b`, or `b` into `a`. */
export function oneMoveApart(a: string, b: string): boolean {
  const board = (fen: string) => fen.split(' ')[0]
  const reaches = (from: string, to: string) => {
    const chess = new Chess(from)
    return chess.moves({ verbose: true }).some((m) => board(m.after) === board(to))
  }
  return reaches(a, b) || reaches(b, a)
}
