// Player preferences, saved in the browser so they survive a page reload.
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { isTouchDevice } from '../lib/device.ts'
import type { ThemeId } from '../themes/themes.ts'

export type EngineKind = 'lite' | 'full'

type SettingsState = {
  soundOn: boolean
  toggleSound: () => void
  /** Which Stockfish to run: 'lite' (small, fast to load) or 'full' (stronger, ~95 MB). */
  engine: EngineKind
  setEngine: (engine: EngineKind) => void
  /** True once the full engine has loaded here, so the "downloading ~95 MB" notice only shows the first time. */
  fullEngineLoaded: boolean
  markFullEngineLoaded: () => void
  /** Board and piece colours (see src/themes/themes.json). */
  theme: ThemeId
  setTheme: (theme: ThemeId) => void
  /** 3D effects that cost some performance; both can be switched off in settings. */
  bloom: boolean
  reflections: boolean
  toggleBloom: () => void
  toggleReflections: () => void
  /** An evaluation bar beside the 3D board (keeps Stockfish running on the menu). */
  evalBar3d: boolean
  toggleEvalBar3d: () => void
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      soundOn: true,
      toggleSound: () => set((s) => ({ soundOn: !s.soundOn })),
      engine: 'lite',
      setEngine: (engine) => set({ engine }),
      fullEngineLoaded: false,
      markFullEngineLoaded: () => set({ fullEngineLoaded: true }),
      theme: 'slate',
      setTheme: (theme) => set({ theme }),
      bloom: true,
      // Reflections are the heaviest effect, so touch devices (phones, tablets) start without them.
      reflections: !isTouchDevice,
      toggleBloom: () => set((s) => ({ bloom: !s.bloom })),
      toggleReflections: () => set((s) => ({ reflections: !s.reflections })),
      evalBar3d: true,
      toggleEvalBar3d: () => set((s) => ({ evalBar3d: !s.evalBar3d })),
    }),
    { name: '8squared-settings' },
  ),
)
