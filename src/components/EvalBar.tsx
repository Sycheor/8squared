// The vertical bar next to the board: more white = White is better.
// The number sits at the end of whichever side is winning, like on most chess sites.
import type { EngineLine } from '../engine/stockfish.ts'

type Props = {
  line?: EngineLine
  result?: '1-0' | '0-1' | '½-½' | null
  orientation: 'white' | 'black'
}

/** White's share of the bar (0–100). Same curve Lichess uses to turn centipawns into winning chances. */
function whiteShare(line?: EngineLine, result?: Props['result']): number {
  if (result) return result === '1-0' ? 100 : result === '0-1' ? 0 : 50
  if (!line) return 50
  if (line.mate !== null) return line.mate > 0 ? 100 : 0
  const winningChances = 2 / (1 + Math.exp(-0.00368208 * (line.cp ?? 0))) - 1
  return 50 + winningChances * 50
}

/** Short label that fits a narrow bar: "0.3", "2.1", "M4". Which side is ahead is shown by position. */
function shortScore(line?: EngineLine, result?: Props['result']): string {
  if (result) return result === '½-½' ? '½' : result
  if (!line) return ''
  if (line.mate !== null) return `M${Math.abs(line.mate)}`
  return Math.abs((line.cp ?? 0) / 100).toFixed(1)
}

export default function EvalBar({ line, result, orientation }: Props) {
  const share = whiteShare(line, result)
  const whiteAtBottom = orientation === 'white'
  const whiteAhead = result ? result !== '0-1' : share >= 50
  const labelAtBottom = whiteAhead === whiteAtBottom

  return (
    <div className="relative w-6 shrink-0 overflow-hidden rounded-sm bg-neutral-700 sm:w-8">
      <div
        className={`absolute inset-x-0 bg-neutral-100 transition-[height] duration-500 ${whiteAtBottom ? 'bottom-0' : 'top-0'}`}
        style={{ height: `${share}%` }}
      />
      <span
        className={`absolute inset-x-0 text-center font-mono text-[10px] font-bold sm:text-xs ${
          labelAtBottom ? 'bottom-1' : 'top-1'
        } ${whiteAhead ? 'text-neutral-800' : 'text-neutral-100'}`}
      >
        {shortScore(line, result)}
      </span>
    </div>
  )
}
