// Frees the heavy parts of the page the moment you leave it (reload, close, another site).
//
// iPhones hold on to a page's 3D graphics memory for a while after you leave. Reload, and the new
// page asks for its own on top of the old page's, goes over the limit, and iOS shuts the tab down
// (a white page after the loading screen). Handing it back straight away avoids that.

const cleanups = new Set<() => void>()

/** Runs `release` when the page is left. Returns a function that cancels it. */
export function onPageLeave(release: () => void): () => void {
  cleanups.add(release)
  return () => cleanups.delete(release)
}

let released = false

window.addEventListener('pagehide', () => {
  released = true
  for (const release of cleanups) {
    try {
      release()
    } catch {
      // one failure shouldn't stop the rest from being freed
    }
  }
  // Every 3D view: give its graphics memory back now rather than whenever the browser gets to it.
  for (const canvas of document.querySelectorAll('canvas')) {
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }
})

// Safari (and others) can bring a page back from the back/forward history exactly as it was left.
// Ours gave its 3D views, engine and audio away on the way out, so load it afresh instead.
window.addEventListener('pageshow', (event) => {
  if (event.persisted && released) location.reload()
})
