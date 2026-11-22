// If anything on the page crashes while drawing, React would otherwise remove the whole page and
// leave it blank. This catches the error and shows what went wrong, with a button to reload.
import { Component, type ReactNode } from 'react'
import { isLoadError, reloadForNewVersion } from '../lib/newVersion.ts'
import { dismissSplash } from '../lib/splash.ts'

type State = { error: Error | null }

export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error) {
    // A code file failed to load (usually a tab left open across a new deploy): just reload.
    if (isLoadError(error) && reloadForNewVersion()) return
    dismissSplash() // don't leave the loading screen spinning over the message
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div className="flex min-h-dvh items-center justify-center p-6">
        <div role="alert" className="w-full max-w-sm rounded-lg border border-line bg-panel p-5">
          <h1 className="text-lg font-semibold">Something went wrong</h1>
          <p className="mt-2 text-sm text-muted">The page hit an error. Reloading usually fixes it.</p>
          <pre className="mt-3 max-h-40 overflow-auto rounded bg-bg p-2 text-xs whitespace-pre-wrap text-muted">
            {error.message || String(error)}
          </pre>
          <button
            onClick={() => location.reload()}
            className="mt-4 w-full rounded-lg bg-accent px-4 py-2 font-semibold text-white"
          >
            Reload
          </button>
        </div>
      </div>
    )
  }
}
