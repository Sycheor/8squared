// A React hook: while the component using it is on screen, Stockfish analyses
// whatever position is currently shown and writes results into the engine store.
import { Chess } from 'chess.js'
import { useEffect, useRef } from 'react'
import { useEngineStore } from '../store/engineStore.ts'
import { selectFen, useGameStore } from '../store/gameStore.ts'
import { useSettingsStore } from '../store/settingsStore.ts'
import { StockfishEngine } from './stockfish.ts'

function analyzeOrStop(engine: StockfishEngine, fen: string) {
  useEngineStore.getState().clear()
  if (new Chess(fen).isGameOver()) engine.stop()
  else engine.analyze(fen)
}

/** `active`: analyse only while the 2D board is on screen (it pauses behind the 3D menu). */
export function useEngineAnalysis(active = true) {
  const fen = useGameStore(selectFen)
  const kind = useSettingsStore((s) => s.engine)
  const engineRef = useRef<StockfishEngine | null>(null)

  // Start the chosen engine (and restart it whenever the choice changes); stop it when the page closes.
  useEffect(() => {
    const engineStore = useEngineStore.getState()
    engineStore.setStatus('loading')
    const engine = new StockfishEngine(kind, {
      onLines: (lineFen, lines) => useEngineStore.getState().setLines(lineFen, lines),
      onReady: () => {
        useEngineStore.getState().setStatus('ready')
        if (kind === 'full') useSettingsStore.getState().markFullEngineLoaded()
      },
      onError: () => {
        if (kind !== 'full') return
        // The full engine couldn't load here (too big for the host, or not enough memory): fall back.
        useEngineStore
          .getState()
          .setNotice("Full-strength Stockfish couldn't load on this device, so the lite engine is back on.")
        useSettingsStore.getState().setEngine('lite')
      },
    })
    engineRef.current = engine
    return () => {
      engine.terminate()
      engineRef.current = null
    }
  }, [kind])

  // Re-analyse every time the position changes (or the page comes back into view).
  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    if (active) analyzeOrStop(engine, fen)
    else engine.stop() // behind the 3D menu: leave the processor to the 3D view
  }, [fen, active, kind])
}
