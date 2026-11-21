// Board themes. Every colour lives in themes.json, which is shared with the Blender script that
// renders each theme's 2D piece images (scripts/render_piece_sprites.py), so the 3D set, the 2D
// board and the piece images always agree.
import data from './themes.json'

export type MaterialSpec = { color: string; roughness: number; metalness?: number; glow?: number }

export type Theme = {
  id: ThemeId
  name: string
  board: { style: 'plain' | 'wood' | 'marble' | 'grid'; light: string; dark: string; edge: string; line?: string }
  coords: { onLight: string; onDark: string } // coordinate text colour on light / dark squares
  pieces: {
    whiteOutside: MaterialSpec
    whiteInside: MaterialSpec
    blackOutside: MaterialSpec
    blackInside: MaterialSpec
  }
  highlight: string // last-move squares
  accent: string // buttons and other UI
  backdrop: [string, string] // gradient behind the 3D board: centre, edge
  rim: { color: string; intensity: number } // coloured light that outlines the pieces
  bloom: number // glow strength
}

export type ThemeId = keyof typeof data

export const THEMES = Object.fromEntries(Object.entries(data).map(([id, theme]) => [id, { id, ...theme }])) as Record<
  ThemeId,
  Theme
>

export const THEME_IDS = Object.keys(THEMES) as ThemeId[]

/** The model's material names, mapped to the theme's piece materials. */
export const PIECE_MATERIALS: Record<string, keyof Theme['pieces']> = {
  'Outside White': 'whiteOutside',
  'Inside White': 'whiteInside',
  'Outside Black': 'blackOutside',
  'Inside Black': 'blackInside',
}
