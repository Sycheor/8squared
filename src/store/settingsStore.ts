// Player preferences, saved in the browser so they survive a page reload.
import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { isTouchDevice } from '../lib/device.ts'
import type { ThemeId } from '../themes/themes.ts'

type SettingsState = {
  soundOn: boolean
  toggleSound: () => void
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
