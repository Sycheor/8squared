// Applies a theme to the page through CSS variables: the 2D board's squares and pieces, the
// coordinate and highlight colours, and the UI accent colour. (The 3D scene reads the theme directly.)
import { useEffect } from 'react'
import { useSettingsStore } from '../store/settingsStore.ts'
import { boardSurfaceUrl } from './boardSurface.ts'
import { THEMES, type Theme } from './themes.ts'

const PIECES = ['wP', 'wN', 'wB', 'wR', 'wQ', 'wK', 'bP', 'bN', 'bB', 'bR', 'bQ', 'bK']

// Every theme's piece images (src/assets/pieces/<theme>/wK.webp ...), bundled by Vite. Each built
// file's name includes a fingerprint of its contents, so a browser can never keep showing an old or
// broken copy: a changed image gets a new name.
const PIECE_URLS = import.meta.glob<string>('../assets/pieces/*/*.webp', {
  eager: true,
  query: '?url',
  import: 'default',
})

export function pieceImage(theme: Theme, piece: string) {
  return PIECE_URLS[`../assets/pieces/${theme.id}/${piece}.webp`]
}

export function applyTheme(theme: Theme) {
  const root = document.documentElement.style
  root.setProperty('--board-image', `url("${boardSurfaceUrl(theme)}")`)
  root.setProperty('--board-light', theme.board.light)
  root.setProperty('--coord-on-light', theme.coords.onLight)
  root.setProperty('--coord-on-dark', theme.coords.onDark)
  root.setProperty('--highlight', theme.highlight)
  root.setProperty('--color-accent', theme.accent) // Tailwind's accent colour (buttons, selection)
  for (const piece of PIECES) root.setProperty(`--piece-${piece}`, `url("${pieceImage(theme, piece)}")`)
}

/** Keeps the page's CSS variables in step with the chosen theme. Use once, near the top of the app. */
export function useApplyTheme() {
  const themeId = useSettingsStore((s) => s.theme)
  useEffect(() => applyTheme(THEMES[themeId] ?? THEMES.slate), [themeId])
}

export function useTheme(): Theme {
  const themeId = useSettingsStore((s) => s.theme)
  return THEMES[themeId] ?? THEMES.slate
}
