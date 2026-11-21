// One player's row above or below the 2D board, Chess.com-style: every piece they've captured,
// grouped by type (overlapping slightly within a group), and their points lead if they're ahead.
import { capturedPieces, materialDiff, type PieceType } from '../lib/material.ts'
import { pieceImage, useTheme } from '../themes/applyTheme.ts'

export default function MaterialDiff({ fen, side }: { fen: string; side: 'white' | 'black' }) {
  const theme = useTheme()
  const me = side === 'white' ? 'w' : 'b'
  const opponent = side === 'white' ? 'b' : 'w'
  const lead = materialDiff(fen).lead[me]
  const taken = capturedPieces(fen)[opponent] // the opponent's pieces this player has captured

  // Group the same piece types together: [[q], [r, r], [p, p, p]].
  const groups: PieceType[][] = []
  for (const type of taken) {
    if (groups.at(-1)?.[0] === type) groups.at(-1)!.push(type)
    else groups.push([type])
  }

  return (
    <div className="flex h-7 items-center gap-2" aria-label={`${side} material`}>
      {groups.map((group) => (
        <div key={group[0]} className="flex">
          {group.map((type, i) => (
            <img
              key={i}
              src={pieceImage(theme, opponent + type.toUpperCase())}
              alt=""
              // A thin light outline keeps dark pieces readable against the dark page.
              className={`h-5 w-5 drop-shadow-[0_0_1px_rgba(255,255,255,0.65)] ${i > 0 ? '-ml-2.5' : ''}`}
            />
          ))}
        </div>
      ))}
      {lead > 0 && <span className="text-sm font-semibold text-muted">+{lead}</span>}
    </div>
  )
}
