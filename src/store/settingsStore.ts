// Player preferences, saved in the browser so they survive a page reload.
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

type SettingsState = {
  soundOn: boolean
  toggleSound: () => void
}

export const useSettingsStore = create<SettingsState>()(
  persist(
    (set) => ({
      soundOn: true,
      toggleSound: () => set((s) => ({ soundOn: !s.soundOn })),
    }),
    { name: '8squared-settings' },
  ),
)
