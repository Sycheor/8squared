// The evaluation bar's maths, shared by the 2D bar and the 3D bar so they always agree.
import type { EngineLine } from '../engine/stockfish.ts'

export type GameResult = '1-0' | '0-1' | '½-½' | null | undefined

/** White's share of the bar (0–100). Same curve Lichess uses to turn centipawns into winning chances. */
export function whiteShare(line?: EngineLine, result?: GameResult): number {
  if (result) return result === '1-0' ? 100 : result === '0-1' ? 0 : 50
  if (!line) return 50
  if (line.mate !== null) return line.mate > 0 ? 100 : 0
  const winningChances = 2 / (1 + Math.exp(-0.00368208 * (line.cp ?? 0))) - 1
  return 50 + winningChances * 50
}

/** Short label that fits a narrow bar: "0.3", "2.1", "M4". Which side is ahead is shown by position. */
export function shortScore(line?: EngineLine, result?: GameResult): string {
  if (result) return result === '½-½' ? '½' : result
  if (!line) return ''
  if (line.mate !== null) return `M${Math.abs(line.mate)}`
  return Math.abs((line.cp ?? 0) / 100).toFixed(1)
}

/** Is White ahead (or level)? Decides which end the label sits at and its colour. */
export function whiteAhead(share: number, result?: GameResult) {
  return result ? result !== '0-1' : share >= 50
}
