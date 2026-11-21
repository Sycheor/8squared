// The vertical bar next to the board: more white = White is better.
// The number sits at the end of whichever side is winning, like on most chess sites.
// (The 3D board's bar copies this one's position, colours and font: data-evalbar marks its parts.)
import type { EngineLine } from '../engine/stockfish.ts'
import { shortScore, whiteAhead, whiteShare, type GameResult } from '../lib/evalBar.ts'

type Props = {
  line?: EngineLine
  result?: GameResult
  orientation: 'white' | 'black'
}

export default function EvalBar({ line, result, orientation }: Props) {
  const share = whiteShare(line, result)
  const whiteAtBottom = orientation === 'white'
  const ahead = whiteAhead(share, result)
  const labelAtBottom = ahead === whiteAtBottom

  return (
    <div data-evalbar className="relative w-6 shrink-0 overflow-hidden rounded-sm bg-neutral-700 sm:w-8">
      <div
        data-evalbar-fill
        className={`absolute inset-x-0 bg-neutral-100 transition-[height] duration-500 ${whiteAtBottom ? 'bottom-0' : 'top-0'}`}
        style={{ height: `${share}%` }}
      />
      <span
        data-evalbar-label
        className={`absolute inset-x-0 text-center font-mono text-[10px] font-bold sm:text-xs ${
          labelAtBottom ? 'bottom-1' : 'top-1'
        } ${ahead ? 'text-neutral-800' : 'text-neutral-100'}`}
      >
        {shortScore(line, result)}
      </span>
    </div>
  )
}
