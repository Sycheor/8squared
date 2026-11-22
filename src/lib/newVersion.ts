// Every deploy renames the code files (index-AbC123.js and so on). A page opened before a deploy,
// for example a tab Safari kept in the background, still asks for the old names, which no longer
// exist, so parts of the site fail to load. Reloading picks up the new version.

const KEY = '8squared-reloaded-at'

/** Reloads the page to get the latest version. Returns false (and does nothing) if it already
 *  reloaded in the last 10 seconds, so a real outage can't cause an endless reload loop. */
export function reloadForNewVersion(): boolean {
  try {
    if (Date.now() - Number(sessionStorage.getItem(KEY) ?? 0) < 10_000) return false
    sessionStorage.setItem(KEY, String(Date.now()))
  } catch {
    return false // storage blocked: can't guard against a loop, so don't reload automatically
  }
  location.reload()
  return true
}

/** True for the errors browsers give when a code file couldn't be loaded. */
export function isLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error)
  return /dynamically imported module|importing a module script failed|mime type|loading chunk|error loading/i.test(
    message,
  )
}

// Vite reports a failed code-file load with this event: reload instead of showing an error.
window.addEventListener('vite:preloadError', (event) => {
  if (reloadForNewVersion()) event.preventDefault()
})
