import './lib/debugOverlay.ts' // "?debug" in the address shows a diagnostics panel (for phones)
import './lib/crashGuard.ts' // first: it may reset saved settings before anything reads them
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
