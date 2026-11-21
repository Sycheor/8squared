// A React hook: while the component using it is on screen, Stockfish analyses
// whatever position is currently shown and writes results into the engine store.
import { Chess } from 'chess.js'
import { useEffect, useRef } from 'react'
import { useEngineStore } from '../store/engineStore.ts'
import { selectFen, useGameStore } from '../store/gameStore.ts'
import { StockfishEngine } from './stockfish.ts'

export function useEngineAnalysis() {
  const fen = useGameStore(selectFen)
  const engineRef = useRef<StockfishEngine | null>(null)

  // Start the engine when the page opens, shut it down when the page closes.
  useEffect(() => {
    const engine = new StockfishEngine((lineFen, lines) =>
      useEngineStore.getState().setLines(lineFen, lines),
    )
    engineRef.current = engine
    return () => {
      engine.terminate()
      engineRef.current = null
    }
  }, [])

  // Re-analyse every time the position changes.
  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    useEngineStore.getState().clear()
    if (new Chess(fen).isGameOver()) engine.stop()
    else engine.analyze(fen)
  }, [fen])
}
