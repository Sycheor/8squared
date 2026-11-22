// The analysis board screen: board + eval bar on one side, engine lines and moves on the other.
import { Chess } from 'chess.js'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import logoUrl from '../assets/logo.webp'
import Board2D from '../components/board2d/Board2D.tsx'
import BranchPrompt from '../components/BranchPrompt.tsx'
import EnginePanel from '../components/EnginePanel.tsx'
import EvalBar from '../components/EvalBar.tsx'
import MaterialDiff from '../components/MaterialDiff.tsx'
import MoveList from '../components/MoveList.tsx'
import SettingsMenu from '../components/SettingsMenu.tsx'
import { useEngineAnalysis } from '../engine/useEngineAnalysis.ts'
import { gameResult } from '../lib/chess.ts'
import { playMoveSoundEarly, stepBack, stepForward } from '../lib/moveSounds.ts'
import { playSound } from '../lib/sound.ts'
import { useEngineStore } from '../store/engineStore.ts'
import { selectCurrent, useGameStore } from '../store/gameStore.ts'
import { useSettingsStore } from '../store/settingsStore.ts'

type Props = {
  active?: boolean // false while the 3D menu covers this page (keyboard shortcuts are switched off)
  onBack?: () => void // back to the 3D board, keeping the position
  onHome?: () => void // back to the 3D menu with a fresh board
  analyse?: boolean // run Stockfish even while hidden (the 3D board's eval bar uses it)
}

export default function AnalysisPage({ active = true, onBack, onHome, analyse = active }: Props) {
  useEngineAnalysis(analyse) // paused behind the 3D menu, unless its eval bar needs it
  useKeyboardShortcuts(active)

  const current = useGameStore(selectCurrent)
  const pending = useGameStore((s) => s.pending)
  const orientation = useGameStore((s) => s.orientation)
  const playMove = useGameStore((s) => s.playMove)
  const engine = useEngineStore()

  // While the branch prompt is open, show the new move on the board.
  const shown = pending ?? current
  const result = gameResult(new Chess(current.fen))
  const freshLine = engine.fen === current.fen ? engine.lines[0] : undefined

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-1">
          {onBack && (
            <button
              onClick={onBack}
              title="Back to the 3D board (keeps this position)"
              aria-label="Back to the 3D board"
              className="-ml-2 flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-panel-hover hover:text-text"
            >
              {/* A thin-line back arrow. */}
              <svg
                viewBox="0 0 16 16"
                className="h-5 w-5"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M13 8H3M7.5 3.5 3 8l4.5 4.5" />
              </svg>
            </button>
          )}
          {/* The title goes back to the menu with a fresh board (the arrow keeps the position). */}
          <Link
            to="/"
            onClick={(e) => {
              if (!onHome) return
              e.preventDefault() // take the smooth route back instead of jumping
              onHome()
            }}
            title="Back to the menu (new game)"
            className="rounded-md p-0.5 transition-opacity hover:opacity-80"
          >
            <HeaderLogo />
          </Link>
        </div>
        <SettingsMenu />
      </header>

      <main className="flex flex-1 flex-col items-center gap-4 px-4 pb-4 lg:flex-row lg:items-start lg:justify-center">
        {/* Board column: the opponent's material row, the board with its eval bar, then yours. */}
        <div className="flex w-full max-w-[calc(100dvh-9rem)] flex-col gap-1 lg:w-[min(calc(100dvh-9rem),60vw)]">
          <div className="pl-8 sm:pl-10">
            <MaterialDiff fen={shown.fen} side={orientation === 'white' ? 'black' : 'white'} />
          </div>
          <div className="flex gap-2">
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
                onMoveStart={playMoveSoundEarly}
              />
              <BranchPrompt />
            </div>
          </div>
          <div className="pl-8 sm:pl-10">
            <MaterialDiff fen={shown.fen} side={orientation} />
          </div>
        </div>

        <aside className="flex w-full max-w-[calc(100dvh-9rem)] flex-col gap-3 lg:w-96 lg:pt-7">
          <EnginePanel />
          <MoveList />
        </aside>
      </main>
    </div>
  )
}

function useKeyboardShortcuts(active: boolean) {
  useEffect(() => {
    if (!active) return
    const onKey = (e: KeyboardEvent) => {
      // Don't steal keys while typing (e.g. naming a branch).
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
      const s = useGameStore.getState()
      if (s.pending) return
      if (e.key === 'ArrowLeft') stepBack()
      else if (e.key === 'ArrowRight') stepForward()
      else if (e.key === 'ArrowUp') s.goToStart()
      else if (e.key === 'ArrowDown') s.goToEnd()
      else if (e.key === 'f') s.flip()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active])
}

/** The small logo in the header. If the image ever fails to load, it shows the name instead of the
 *  browser's broken-image "?". */
function HeaderLogo() {
  const [failed, setFailed] = useState(false)
  if (failed) return <span className="block px-1 text-lg leading-9 font-bold tracking-tight">8squared</span>
  return <img src={logoUrl} alt="8squared" className="h-9 w-9" onError={() => setFailed(true)} />
}
