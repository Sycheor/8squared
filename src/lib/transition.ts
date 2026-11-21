// Smooth visual changes using the browser's View Transitions: it takes a picture of the page,
// applies the change, then crossfades from the picture to the new look. Used for switching
// themes and effects, so nothing pops. Browsers without it (or with reduced motion) just switch.
import { flushSync } from 'react-dom'

type ViewTransition = { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> }
type ViewTransitionDocument = Document & { startViewTransition?: (update: () => void) => ViewTransition }

let running = false

export function smoothly(update: () => void) {
  const doc = document as ViewTransitionDocument
  // Only one crossfade at a time: if one is already running, apply this change straight away.
  if (running || !doc.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches)
    return update()
  running = true
  // flushSync: apply React's update right away, so the "after" picture includes it.
  const transition = doc.startViewTransition(() => flushSync(update))
  const quiet = () => {} // a skipped crossfade isn't an error: the change itself still applied
  transition.ready.catch(quiet)
  transition.updateCallbackDone.catch(quiet)
  transition.finished.catch(quiet).finally(() => (running = false))
}
