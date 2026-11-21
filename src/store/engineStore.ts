// Holds the latest Stockfish output so any component can display it.
import { create } from 'zustand'
import type { EngineLine } from '../engine/stockfish.ts'

type EngineState = {
  /** The position these lines belong to. */
  fen: string | null
  /** Lines for `fen`, or for the previous position while a new search starts. */
  lines: EngineLine[]
  setLines: (fen: string, lines: EngineLine[]) => void
  clear: () => void
  /** 'loading' until the engine has started up (the full engine takes a while the first time). */
  status: 'loading' | 'ready'
  setStatus: (status: 'loading' | 'ready') => void
  /** A message for the player, e.g. when the full engine couldn't load. */
  notice: string | null
  setNotice: (notice: string | null) => void
}

export const useEngineStore = create<EngineState>()((set) => ({
  fen: null,
  lines: [],
  setLines: (fen, lines) => set({ fen, lines }),
  // Keeps the old lines so the eval bar doesn't jump to 0.0 while the next search starts.
  clear: () => set({ fen: null }),
  status: 'loading',
  setStatus: (status) => set({ status }),
  notice: null,
  setNotice: (notice) => set({ notice }),
}))
