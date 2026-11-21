// Shows Stockfish's top lines for the current position.
import { Chess } from 'chess.js'
import { useEngineStore } from '../store/engineStore.ts'
import { selectFen, useGameStore } from '../store/gameStore.ts'
import { formatPv, formatScore, gameOverText } from '../lib/chess.ts'

export default function EnginePanel() {
  const fen = useGameStore(selectFen)
  const engine = useEngineStore()
  const lines = engine.fen === fen ? engine.lines : []
  const gameOver = gameOverText(new Chess(fen))

  return (
    <section className="rounded-lg bg-panel">
      <header className="flex items-center justify-between border-b border-line px-3 py-2 text-sm">
        <span className="font-semibold">Stockfish 19</span>
        <span className="text-muted">{lines[0] ? `depth ${lines[0].depth}` : gameOver ? '' : 'thinking…'}</span>
      </header>

      {gameOver ? (
        <p className="px-3 py-3 text-sm">{gameOver}</p>
      ) : (
        <ul className="divide-y divide-line text-sm">
          {[0, 1, 2].map((i) => {
            const line = lines[i]
            return (
              <li key={i} className="flex min-h-9 items-center gap-2 px-3 py-1.5">
                <span className="w-14 shrink-0 rounded bg-panel-hover px-1.5 py-0.5 text-center font-mono font-semibold">
                  {line ? formatScore(line.cp, line.mate) : '…'}
                </span>
                <span className="truncate text-muted">{line ? formatPv(fen, line.pv) : ''}</span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
