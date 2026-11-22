import './lib/debugOverlay.ts' // "?debug" in the address shows a diagnostics panel (for phones)
// An earlier version saved these two flags; they're no longer used, so tidy them away.
try {
  localStorage.removeItem('8squared-boot')
  localStorage.removeItem('8squared-light-mode')
} catch {
  // storage blocked: nothing to tidy
}
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.tsx'
import ErrorBoundary from './components/ErrorBoundary.tsx'
import './styles/global.css'
import './lib/pageLifecycle.ts' // frees 3D graphics, the engine and audio when you leave the page
import './lib/newVersion.ts' // reloads by itself if the site was updated while this tab was open

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
