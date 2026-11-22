// The app's main screen. The analysis board is always mounted underneath; on "/" the 3D menu
// sits on top of it. You can play moves on the 3D board; "Analysis board" then flies the camera
// overhead, lines the 3D board up with the 2D one, and fades the 3D layer away to reveal it.
// Coming back to the menu starts a fresh game.
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { Insets } from '../components/board3d/MenuScene.tsx'
import { subscribeMoveSounds } from '../lib/moveSounds.ts'
import { debugLog } from '../lib/debugOverlay.ts'
import { dismissSplash } from '../lib/splash.ts'
import { playSound } from '../lib/sound.ts'
import { useSettingsStore } from '../store/settingsStore.ts'
import { ROOT } from '../lib/tree.ts'
import SettingsMenu from '../components/SettingsMenu.tsx'
import { useGameStore } from '../store/gameStore.ts'
import { useTheme } from '../themes/applyTheme.ts'
import AnalysisPage from './AnalysisPage.tsx'
import { NewGameIcon } from '../components/icons.tsx'

// The 3D code (Three.js) is a big download, so it loads separately: the menu panel appears
// straight away and the board fades in when it's ready.
const MenuScene = lazy(() => import('../components/board3d/MenuScene.tsx'))
const Logo3D = lazy(() => import('../components/board3d/Logo3D.tsx'))

const FADE_MS = 350

// menu: the 3D menu is up · flying/fading: going down to the 2D board
// returning: coming back up to 3D · settling: the last half of that, while the menu panel slides in
// dipping/entering: the title's "new game": the 2D board fades out, then the fresh 3D menu fades in
type Phase = 'menu' | 'flying' | 'fading' | 'returning' | 'settling' | 'dipping' | 'entering'

const COMING_SOON = ['Openings', 'Middlegame', 'Endgames']

export default function MainScreen() {
  const { pathname, state } = useLocation()
  const navigate = useNavigate()
  const onMenu = pathname === '/'
  const [phase, setPhase] = useState<Phase>('menu')
  const [sceneReady, setSceneReady] = useState(false) // the 3D view has drawn a frame since we asked
  const [readyRequest, setReadyRequest] = useState(0)
  const askWhenReady = () => {
    setSceneReady(false)
    setReadyRequest((n) => n + 1)
  }
  const showMenu = onMenu || phase !== 'menu'
  const evalBar3d = useSettingsStore((s) => s.evalBar3d)
  useEffect(() => {
    if (!showMenu) return
    const root = document.documentElement.style
    root.overflow = 'hidden' // the menu screen never scrolls
    root.overscrollBehavior = 'none' // no rubber-band bounce or pull-to-refresh either
    return () => {
      root.overflow = ''
      root.overscrollBehavior = ''
    }
  }, [showMenu])
  useMoveSounds()

  // The 3D scene stays loaded once it has been shown (paused while you're on the 2D board), so
  // going back to it is instant: no reloading the model or rebuilding its effects. If you opened
  // the 2D board directly, it loads quietly in the background a moment later.
  const [sceneMounted, setSceneMounted] = useState(onMenu)
  if (showMenu && !sceneMounted) setSceneMounted(true) // once shown, it stays loaded
  useEffect(() => {
    if (sceneMounted) return
    const id = setTimeout(() => setSceneMounted(true), 1500)
    return () => clearTimeout(id)
  }, [sceneMounted])

  // Arriving at the menu from the 2D page starts a fresh game, unless you came back with the back
  // arrow (keeps your position) or the title (which resets during its own fade). This watches the
  // URL actually changing, not the phase: React Router applies URL changes slightly later than
  // other updates, and a phase-based check once wiped the board in that gap after flying down.
  const keepPosition = (state as { keepPosition?: boolean } | null)?.keepPosition === true
  const previousPath = useRef(pathname)
  useEffect(() => {
    if (previousPath.current !== '/' && onMenu && !keepPosition) useGameStore.getState().reset()
    previousPath.current = pathname
  }, [pathname, onMenu, keepPosition])

  /** Back to the 3D menu with a smooth reverse flight; `keep` keeps the current position. */
  const backTo3D = (keep: boolean) => {
    askWhenReady()
    setPhase('returning')
    navigate('/', { state: { keepPosition: keep } })
  }

  // The 3D board shows exactly what the 2D board shows (including a move waiting on the branch prompt).
  const fen = useGameStore((s) => (s.pending ?? s.tree[s.currentId]).fen)
  const orientation = useGameStore((s) => s.orientation)

  // (Also allowed while the camera is still settling after coming back up.)
  // Opened straight onto the 2D board: there's no 3D logo to land on, so the splash just fades.
  useEffect(() => {
    if (!onMenu) dismissSplash()
    // only on first load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const fly = () => setPhase((p) => (p === 'menu' || p === 'settling' ? 'flying' : p))

  /**
   * The title: back to the menu with a fresh board. With moves on the board, a reverse flight would
   * have to sweep every piece home, so instead it's a simple dip: the 2D board fades out, the board
   * resets while nothing is showing, and the fresh 3D menu fades in.
   */
  const goHome = () => {
    if (useGameStore.getState().tree[ROOT].children.length === 0) return backTo3D(false)
    askWhenReady()
    setPhase('dipping')
    if (useSettingsStore.getState().soundOn) playSound('whoosh') // with the start of the fade
    setTimeout(() => {
      useGameStore.getState().reset()
      setPhase('entering')
      navigate('/', { state: { keepPosition: true } }) // (already reset above)
    }, FADE_MS)
  }
  useEffect(() => {
    if (phase !== 'entering' || !sceneReady) return
    const id = setTimeout(() => setPhase('menu'), FADE_MS) // once the menu has faded in
    return () => clearTimeout(id)
  }, [phase, sceneReady])

  const onArrived = () => {
    setPhase('fading')
    setTimeout(() => {
      navigate('/analysis')
      setPhase('menu')
    }, FADE_MS)
  }

  // The 2D page stays visible until the 3D view is ready to fade in over it.
  const hide2D = showMenu && phase !== 'fading' && !(phase === 'returning' && !sceneReady)
  // The 3D view is hidden while fading down to 2D, during the dip, and until it's ready to fade in.
  const hide3D =
    phase === 'fading' || phase === 'dipping' || ((phase === 'returning' || phase === 'entering') && !sceneReady)
  const returning = phase === 'returning' || phase === 'settling'

  return (
    <>
      <div
        className="transition-opacity"
        style={{ opacity: hide2D ? 0 : 1, transitionDuration: `${FADE_MS}ms` }}
        inert={showMenu}
      >
        <AnalysisPage
          active={!showMenu}
          analyse={!showMenu || evalBar3d}
          onBack={() => backTo3D(true)}
          onHome={goHome}
        />
      </div>

      {sceneMounted && (
        <MenuOverlay
          visible={showMenu}
          returning={returning}
          phase={phase}
          fen={fen}
          orientation={orientation}
          onStart={fly}
          onMove={(from, to, promotion) => useGameStore.getState().playMove(from, to, promotion)}
          onArrived={onArrived}
          sceneReady={sceneReady}
          readyRequest={readyRequest}
          onSceneReady={() => {
            debugLog('3D board ready')
            setSceneReady(true)
          }}
          hidden={hide3D}
          onHalfway={() => setPhase((p) => (p === 'returning' ? 'settling' : p))}
          onReturned={() => setPhase((p) => (p === 'settling' ? 'menu' : p))}
        />
      )}
    </>
  )
}

/** Plays move sounds for both boards (see src/lib/moveSounds.ts). */
function useMoveSounds() {
  useEffect(() => subscribeMoveSounds(), [])
}

type OverlayProps = {
  phase: Phase
  fen: string
  orientation: 'white' | 'black'
  onStart: () => void
  onMove: (from: string, to: string, promotion?: string) => void
  onArrived: () => void
  sceneReady: boolean
  readyRequest: number
  onSceneReady: () => void
  onHalfway: () => void
  onReturned: () => void
  visible: boolean // false: hidden and paused behind the 2D board
  hidden: boolean // fully transparent for now (it fades in/out)
  returning: boolean
}

function MenuOverlay(props: OverlayProps) {
  const {
    phase,
    fen,
    orientation,
    onStart,
    onMove,
    onArrived,
    sceneReady,
    readyRequest,
    onSceneReady,
    onHalfway,
    onReturned,
    visible,
    hidden,
    returning,
  } = props
  const panelRef = useRef<HTMLElement>(null)
  const [insets, setInsets] = useState<Insets>({ left: 0, bottom: 0 })
  // The panel is out of the way while flying down and for the first half of coming back up.
  // While this view is hidden behind the 2D board it waits off-screen too, so coming back never
  // shows it sliding out (it only slides in once the camera is halfway home).
  const leaving = !visible || phase === 'flying' || phase === 'fading' || phase === 'returning'
  const lastMove = useGameStore((s) => (s.pending ?? s.tree[s.currentId]).uci) || undefined
  const theme = useTheme()
  const isDesktop = useMediaQuery('(min-width: 768px)') // Tailwind's md: breakpoint
  // Phones: the 3D board fills the screen and the menu is a sheet that slides up from an arrow tab.
  const [sheetOpen, setSheetOpen] = useState(false)
  const hidePanel = leaving || (!isDesktop && !sheetOpen)
  const [logoReady, setLogoReady] = useState(false)
  const onLogoReady = () => {
    debugLog('logo ready')
    setLogoReady(true)
  }
  // The loading screen fades away once the 3D board and the logo have both drawn their first frame.
  useEffect(() => {
    if (sceneReady && logoReady) {
      debugLog('both ready: hiding the loading screen')
      dismissSplash()
    }
  }, [sceneReady, logoReady])
  const hasMoves = useGameStore((s) => s.tree[ROOT].children.length > 0)
  const reset = useGameStore((s) => s.reset)
  const setOrientation = useGameStore((s) => s.setOrientation)

  // Measure the panel so the 3D board can centre itself in the rest of the screen.
  useEffect(() => {
    const panel = panelRef.current!
    const measure = () => {
      // offset* ignore the slide-in/out transform, so this is where the panel sits when shown.
      const isSidePanel = panel.offsetHeight >= window.innerHeight * 0.9
      // Phones: when the sheet is closed, only the arrow tab (~64 px) covers the bottom of the board.
      const sheetHeight = window.innerHeight - panel.offsetTop
      setInsets(
        isSidePanel
          ? { left: panel.offsetLeft + panel.offsetWidth, bottom: 0 }
          : { left: 0, bottom: sheetOpen ? sheetHeight : 64 },
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(panel)
    window.addEventListener('resize', measure)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [sheetOpen])

  const chevron = (direction: 'up' | 'down') => (
    <svg
      viewBox="0 0 16 16"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={direction === 'up' ? 'M3.5 10 8 5.5 12.5 10' : 'M3.5 6 8 10.5 12.5 6'} />
    </svg>
  )

  return (
    <div
      className="fixed inset-0 z-30 bg-bg transition-opacity"
      inert={!visible}
      data-phase={phase}
      data-ready={sceneReady}
      style={{
        // Hidden while fading down to 2D, and while coming back up until the 3D view is ready.
        // While hidden behind the 2D board it also sits at zero opacity, so it can only ever fade in.
        opacity: hidden || !visible ? 0 : 1,
        visibility: visible ? 'visible' : 'hidden',
        transitionDuration: `${FADE_MS}ms`,
        // The theme's backdrop: a soft glow behind the board, fading to dark at the edges.
        background:
          phase === 'fading'
            ? 'transparent'
            : `radial-gradient(ellipse at 60% 45%, ${theme.backdrop[0]}, ${theme.backdrop[1]} 75%)`,
      }}
    >
      <div className="absolute inset-0">
        <Suspense fallback={null}>
          <MenuScene
            fen={fen}
            lastMove={lastMove}
            orientation={orientation}
            flying={phase === 'flying' || phase === 'fading'}
            returning={returning}
            paused={!visible}
            readyRequest={readyRequest}
            onHalfway={onHalfway}
            insets={insets}
            onMove={onMove}
            onArrived={onArrived}
            onReturned={onReturned}
            onReady={onSceneReady}
          />
        </Suspense>
      </div>

      <nav
        ref={panelRef}
        className={`absolute inset-x-0 bottom-0 flex flex-col gap-5 rounded-t-2xl bg-panel/90 px-5 pt-5 pb-6 text-center backdrop-blur-md transition-transform duration-500 ease-in-out md:inset-y-0 md:right-auto md:left-0 md:grid md:w-80 md:grid-cols-[minmax(0,1fr)] md:grid-rows-[minmax(0,1fr)_auto_minmax(0,1fr)] md:gap-0 md:rounded-none md:px-8 md:py-6 ${
          hidePanel ? 'translate-y-full md:translate-x-[-100%] md:translate-y-0' : ''
        }`}
      >
        {/* Phones: an arrow at the top of the sheet slides it back down. */}
        {!isDesktop && (
          <button
            onClick={() => setSheetOpen(false)}
            aria-label="Hide the menu"
            className="-mt-3 -mb-2 self-center rounded-full px-4 py-1 text-muted hover:text-text"
          >
            {chevron('down')}
          </button>
        )}

        {/* Settings sit in the panel's corner, so the logo and title can be truly centred. */}
        <div className="absolute top-3 right-3">
          <SettingsMenu />
        </div>

        {/* Desktop: a three-row grid puts the text block in the exact middle of the panel (equal
            flexible rows above and below it), and the logo is centred in the row above. It shrinks if the window is
            short, so it always fits. Phones: a small logo inline beside the title. One logo either
            way: a second, hidden one would still cost a whole 3D view. */}
        {isDesktop && (
          <div className="flex min-h-0 items-center justify-center py-4">
            <Suspense fallback={null}>
              {/* 240 px, or less if the space above the text is smaller. (min-w-0: a canvas is 300 px
                  wide by default, which would otherwise stop the box shrinking to a square.) */}
              <Logo3D paused={!visible} onReady={onLogoReady} className="aspect-square h-[min(15rem,100%)] min-w-0" />
            </Suspense>
          </div>
        )}

        <div className="flex flex-col gap-5">
          {/* Phones: just the 3D logo, in the sheet's top-left corner (the gear is top-right); the
              name stays in the heading for screen readers. Desktop: the name, under the big logo. */}
          {!isDesktop && (
            <div className="absolute top-2 left-3">
              <Suspense fallback={<span className="block h-14 w-14" />}>
                <Logo3D paused={!visible} onReady={onLogoReady} className="h-14 w-14" />
              </Suspense>
            </div>
          )}
          <h1 className={isDesktop ? 'text-center text-5xl font-bold tracking-tight' : 'sr-only'}>8squared</h1>

          {/* Which side you see the board from: sets the camera, the engraving, the pieces and the 2D board. */}
          <div role="radiogroup" aria-label="Play as" className="flex items-center justify-center gap-3 text-sm">
            <span className="text-muted">Play as</span>
            <div className="flex rounded-lg bg-panel-hover p-1">
              {(['white', 'black'] as const).map((side) => (
                <button
                  key={side}
                  role="radio"
                  aria-checked={orientation === side}
                  onClick={() => setOrientation(side)}
                  className={`flex items-center gap-2 rounded-md px-3 py-1.5 font-medium capitalize ${
                    orientation === side ? 'bg-bg text-text shadow' : 'text-muted hover:text-text'
                  }`}
                >
                  <span
                    className={`h-3 w-3 rounded-full border border-neutral-500 ${side === 'white' ? 'bg-[#f2f0ea]' : 'bg-[#1c1c1c]'}`}
                  />
                  {side}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-2">
            <button
              onClick={onStart}
              className="rounded-lg bg-accent px-4 py-3 font-semibold text-white hover:brightness-110"
            >
              Analysis board
            </button>
            {/* Not ready yet: shown, but can't be clicked. */}
            <button
              disabled
              title="Coming soon"
              className="cursor-not-allowed rounded-lg bg-panel-hover/60 px-4 py-3 font-semibold opacity-50"
            >
              Board editor
            </button>
            {COMING_SOON.map((title) => (
              <div
                key={title}
                className="rounded-lg bg-panel-hover/60 px-4 py-3 font-semibold opacity-50"
                title="Coming soon"
              >
                {title}
              </div>
            ))}
          </div>

          {hasMoves && (
            <button
              onClick={reset}
              className="flex items-center gap-1.5 self-center rounded px-2 py-1 text-sm hover:bg-panel-hover"
              title="Back to the starting position"
            >
              <NewGameIcon />
              Reset board
            </button>
          )}
        </div>

        {isDesktop && <div aria-hidden />}
      </nav>

      {/* Phones: with the sheet closed, an arrow tab at the bottom brings the menu up. */}
      {!isDesktop && !sheetOpen && !leaving && (
        <button
          onClick={() => setSheetOpen(true)}
          aria-label="Show the menu"
          className="absolute bottom-[max(16px,env(safe-area-inset-bottom))] left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-panel/90 px-5 py-2.5 text-sm font-semibold shadow-lg backdrop-blur-md"
        >
          {chevron('up')}
          Menu
        </button>
      )}
    </div>
  )
}

/** True while a CSS media query matches; updates when it changes (e.g. resizing the window). */
function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const list = window.matchMedia(query)
    const onChange = () => setMatches(list.matches)
    list.addEventListener('change', onChange)
    return () => list.removeEventListener('change', onChange)
  }, [query])
  return matches
}
