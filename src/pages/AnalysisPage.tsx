// The analysis board screen: board + eval bar on one side, engine lines and moves on the other.
import { Chess } from 'chess.js'
import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import Board2D from '../components/board2d/Board2D.tsx'
import BranchPrompt from '../components/BranchPrompt.tsx'
import EnginePanel from '../components/EnginePanel.tsx'
import EvalBar from '../components/EvalBar.tsx'
import MoveList from '../components/MoveList.tsx'
import { useEngineAnalysis } from '../engine/useEngineAnalysis.ts'
import { gameResult } from '../lib/chess.ts'
import { playSound } from '../lib/sound.ts'
import { useEngineStore } from '../store/engineStore.ts'
import { selectCurrent, useGameStore } from '../store/gameStore.ts'
import { useSettingsStore } from '../store/settingsStore.ts'

export default function AnalysisPage() {
  useEngineAnalysis()
  useKeyboardShortcuts()
  useMoveSounds()

  const current = useGameStore(selectCurrent)
  const pending = useGameStore((s) => s.pending)
  const orientation = useGameStore((s) => s.orientation)
  const playMove = useGameStore((s) => s.playMove)
  const engine = useEngineStore()
  const { soundOn, toggleSound } = useSettingsStore()

  // While the branch prompt is open, show the new move on the board.
  const shown = pending ?? current
  const result = gameResult(new Chess(current.fen))
  const freshLine = engine.fen === current.fen ? engine.lines[0] : undefined

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-4 py-3">
        <Link to="/" className="text-lg font-bold tracking-tight hover:text-accent">
          8squared
        </Link>
        <button
          onClick={toggleSound}
          className="rounded px-2 py-1 text-lg hover:bg-panel"
          title={soundOn ? 'Mute move sounds' : 'Turn on move sounds'}
        >
          {soundOn ? '🔊' : '🔇'}
        </button>
      </header>

      <main className="flex flex-1 flex-col items-center gap-4 px-4 pb-4 lg:flex-row lg:items-start lg:justify-center">
        <div className="flex w-full max-w-[calc(100dvh-6rem)] gap-2 lg:w-[min(calc(100dvh-6rem),60vw)]">
          {/* The bar keeps showing the last eval while a new search starts, so it doesn't flicker. */}
          <EvalBar line={engine.lines[0]} result={result} orientation={orientation} />
          <div className="relative flex-1">
            <Board2D
              fen={shown.fen}
              orientation={orientation}
              lastMove={shown.uci || undefined}
              arrow={pending ? undefined : freshLine?.pv[0]}
              disabled={!!pending}
              onMove={playMove}
              onIllegalMove={() => useSettingsStore.getState().soundOn && playSound('illegal')}
            />
            <BranchPrompt />
          </div>
        </div>

        <aside className="flex w-full max-w-[calc(100dvh-6rem)] flex-col gap-3 lg:w-96">
          <EnginePanel />
          <MoveList />
        </aside>
      </main>
    </div>
  )
}

function useKeyboardShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Don't steal keys while typing (e.g. naming a branch).
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      const s = useGameStore.getState()
      if (s.pending) return
      if (e.key === 'ArrowLeft') s.goBack()
      else if (e.key === 'ArrowRight') s.goForward()
      else if (e.key === 'ArrowUp') s.goToStart()
      else if (e.key === 'ArrowDown') s.goToEnd()
      else if (e.key === 'f') s.flip()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

/** Plays a sound whenever the position on the board changes to a new move. */
function useMoveSounds() {
  useEffect(
    () =>
      useGameStore.subscribe((state, prev) => {
        if (state.currentId === prev.currentId) return
        const node = state.tree[state.currentId]
        if (node.san && useSettingsStore.getState().soundOn) playSound(node.san.includes('x') ? 'capture' : 'move')
      }),
    [],
  )
}
