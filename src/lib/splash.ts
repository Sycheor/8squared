import { markStartedOk } from './crashGuard.ts'

// Fades away the loading screen (plain HTML and CSS in index.html) once the page behind it is ready.

const shownAt = performance.now()
const MIN_SHOW_MS = 900 // even on a fast load, show the splash briefly so it doesn't just flash
const FADE_MS = 650 // matches the transition in index.html

let leaving = false

export function dismissSplash() {
  const splash = document.getElementById('splash')
  if (!splash || leaving) return
  leaving = true
  markStartedOk() // the page made it this far: if it's still alive in a few seconds, all is well
  const wait = Math.max(0, MIN_SHOW_MS - (performance.now() - shownAt))
  setTimeout(() => {
    splash.classList.add('leaving')
    setTimeout(() => splash.remove(), FADE_MS + 50)
  }, wait)
}
