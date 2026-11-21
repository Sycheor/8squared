// A gear button that opens the settings: board theme, 3D effects and sound.
import { useEffect, useRef, useState } from 'react'
import { playSound } from '../lib/sound.ts'
import { useSettingsStore } from '../store/settingsStore.ts'
import { smoothly } from '../lib/transition.ts'
import { GearIcon } from './icons.tsx'
import { applyTheme, pieceImage } from '../themes/applyTheme.ts'
import { THEMES, THEME_IDS, type Theme } from '../themes/themes.ts'

export default function SettingsMenu({ align = 'right' }: { align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false)
  // Where the menu opens: towards whichever side of the gear has more room (above it on the phone's
  // bottom sheet, below it elsewhere), and never taller than the space there (it scrolls if needed).
  const [placement, setPlacement] = useState<{ up: boolean; maxHeight: number }>({ up: false, maxHeight: 600 })
  const toggle = (button: HTMLElement) => {
    const r = button.getBoundingClientRect()
    const up = r.top > window.innerHeight - r.bottom // open towards whichever side has more room
    setPlacement({ up, maxHeight: Math.round((up ? r.top : window.innerHeight - r.bottom) - 16) })
    setOpen((o) => !o)
  }
  const root = useRef<HTMLDivElement>(null)
  const settings = useSettingsStore()

  // Fetch every theme's piece images when the settings open, so switching never waits on them.
  useEffect(() => {
    if (!open) return
    for (const id of THEME_IDS)
      for (const p of ['P', 'N', 'B', 'R', 'Q', 'K'])
        for (const c of 'wb') new Image().src = pieceImage(THEMES[id], c + p)
  }, [open])

  // Close when clicking elsewhere or pressing Escape.
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => !root.current?.contains(e.target as Node) && setOpen(false)
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div ref={root} className="relative">
      <button
        onClick={(e) => toggle(e.currentTarget)}
        aria-expanded={open}
        aria-label="Settings"
        title="Settings"
        className="flex h-9 w-9 items-center justify-center rounded-md text-muted hover:bg-panel-hover hover:text-text"
      >
        <GearIcon className="h-5 w-5" />
      </button>

      {open && (
        <div
          className={`absolute z-50 w-72 max-w-[calc(100vw-2rem)] overflow-y-auto rounded-xl border border-line bg-panel p-3 text-left shadow-2xl ${placement.up ? 'bottom-11' : 'top-11'} ${align === 'right' ? 'right-0' : 'left-0'}`}
          style={{ maxHeight: placement.maxHeight }}
        >
          <h2 className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">Board theme</h2>
          <div role="radiogroup" aria-label="Board theme" className="flex flex-col gap-1">
            {THEME_IDS.map((id) => (
              <ThemeOption
                key={id}
                theme={THEMES[id]}
                selected={settings.theme === id}
                onSelect={() =>
                  smoothly(() => {
                    settings.setTheme(id)
                    applyTheme(THEMES[id]) // now, so the crossfade's "after" picture has it
                  })
                }
              />
            ))}
          </div>

          <h2 className="mt-4 mb-1 text-xs font-semibold tracking-wide text-muted uppercase">Effects</h2>
          <Toggle
            label="Glow"
            hint="Highlights and neon softly glow"
            on={settings.bloom}
            onChange={() => smoothly(settings.toggleBloom)}
          />
          <Toggle
            label="Reflections"
            hint="Pieces mirrored in a glossy board"
            on={settings.reflections}
            onChange={() => smoothly(settings.toggleReflections)}
          />

          <h2 className="mt-4 mb-1 text-xs font-semibold tracking-wide text-muted uppercase">3D board</h2>
          <Toggle label="Eval bar" on={settings.evalBar3d} onChange={() => smoothly(settings.toggleEvalBar3d)} />

          <h2 className="mt-4 mb-1 text-xs font-semibold tracking-wide text-muted uppercase">Sound</h2>
          <Toggle
            label="Sounds"
            hint={settings.soundOn ? undefined : 'Move sounds are off'}
            on={settings.soundOn}
            onChange={() => {
              if (!settings.soundOn) playSound('move') // a quick sample, so you can hear it's working
              settings.toggleSound()
            }}
          />
        </div>
      )}
    </div>
  )
}

function ThemeOption({ theme, selected, onSelect }: { theme: Theme; selected: boolean; onSelect: () => void }) {
  return (
    <button
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={`flex items-center gap-3 rounded-lg p-1.5 text-left text-sm ${selected ? 'bg-panel-hover ring-1 ring-accent' : 'hover:bg-panel-hover'}`}
    >
      {/* A tiny 2 x 2 corner of the board with a white and a black knight. */}
      <span className="grid h-9 w-9 shrink-0 grid-cols-2 overflow-hidden rounded">
        <span style={{ background: theme.board.light }} />
        <span style={{ background: theme.board.dark }}>
          <img src={pieceImage(theme, 'bN')} alt="" className="h-full w-full" />
        </span>
        <span style={{ background: theme.board.dark }}>
          <img src={pieceImage(theme, 'wN')} alt="" className="h-full w-full" />
        </span>
        <span style={{ background: theme.board.light }} />
      </span>
      <span className="font-medium">{theme.name}</span>
      <span className="ml-auto h-3 w-3 rounded-full" style={{ background: theme.highlight }} title="Highlight colour" />
    </button>
  )
}

function Toggle({ label, hint, on, onChange }: { label: string; hint?: string; on: boolean; onChange: () => void }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      onClick={onChange}
      className="flex w-full items-center gap-3 rounded-lg px-1.5 py-1.5 text-left text-sm hover:bg-panel-hover"
    >
      <span className="flex-1">
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <span className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${on ? 'bg-accent' : 'bg-line'}`}>
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${on ? 'left-[18px]' : 'left-0.5'}`}
        />
      </span>
    </button>
  )
}
