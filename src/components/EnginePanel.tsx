// Shows Stockfish's top lines for the current position, with a switch between the lite and full engine.
import { Chess } from 'chess.js'
import { useState } from 'react'
import { formatScore, gameOverText, pvMoves } from '../lib/chess.ts'
import { useEngineStore } from '../store/engineStore.ts'
import { selectFen, useGameStore } from '../store/gameStore.ts'
import { useSettingsStore, type EngineKind } from '../store/settingsStore.ts'

const ENGINE_OPTIONS: { kind: EngineKind; label: string; title: string }[] = [
  { kind: 'lite', label: 'Lite', title: 'Small and quick to load. Still far stronger than any human.' },
  { kind: 'full', label: 'Full', title: 'Full-strength Stockfish. Stronger, but a ~95 MB download the first time.' },
]

export default function EnginePanel() {
  const fen = useGameStore(selectFen)
  const engine = useEngineStore()
  const { engine: kind, setEngine, fullEngineLoaded } = useSettingsStore()
  const liveLines = engine.fen === fen ? engine.lines : []
  // While the pointer is over the panel, the lines hold still, so the move you click is the move
  // you were looking at (Stockfish updates them up to 10 times a second).
  const [frozen, setFrozen] = useState<{ fen: string; lines: typeof liveLines } | null>(null)
  const lines = frozen?.fen === fen ? frozen.lines : liveLines
  const playLine = useGameStore((s) => s.playLine)
  const gameOver = gameOverText(new Chess(fen))

  const status = gameOver
    ? ''
    : engine.status === 'loading'
      ? kind === 'full'
        ? 'loading full engine…'
        : 'loading…'
      : lines[0]
        ? `depth ${lines[0].depth}`
        : 'thinking…'

  const choose = (next: EngineKind) => {
    useEngineStore.getState().setNotice(null)
    setEngine(next)
  }

  return (
    <section
      className="rounded-lg bg-panel"
      onPointerEnter={(e) => e.pointerType === 'mouse' && setFrozen({ fen, lines: liveLines })}
      onPointerLeave={() => setFrozen(null)}
    >
      <header className="flex items-center justify-between gap-2 border-b border-line px-3 py-2 text-sm">
        <div className="flex items-center gap-2">
          <span className="font-semibold">Stockfish 19</span>
          <div role="radiogroup" aria-label="Engine strength" className="flex rounded-md bg-panel-hover p-0.5 text-xs">
            {ENGINE_OPTIONS.map((option) => (
              <button
                key={option.kind}
                role="radio"
                aria-checked={kind === option.kind}
                title={option.title}
                onClick={() => choose(option.kind)}
                className={`rounded px-2 py-0.5 font-medium ${kind === option.kind ? 'bg-bg text-text' : 'text-muted hover:text-text'}`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>
        <span className="text-muted">{status}</span>
      </header>

      {engine.notice && <p className="border-b border-line px-3 py-2 text-xs text-amber-300">{engine.notice}</p>}
      {kind === 'full' && engine.status === 'loading' && !fullEngineLoaded && (
        <p className="border-b border-line px-3 py-2 text-xs text-muted">
          Downloading full-strength Stockfish (~95 MB). This only happens the first time.
        </p>
      )}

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
                {/* Each move is clickable: it plays the line up to that move. */}
                <span className="truncate text-muted">
                  {line &&
                    pvMoves(fen, line.pv).map((move) => (
                      <button
                        key={move.uci.length}
                        onClick={() => playLine(move.uci)}
                        title="Play the line up to this move"
                        className="mr-1 rounded px-0.5 hover:bg-panel-hover hover:text-text"
                      >
                        {move.label}
                      </button>
                    ))}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
