import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The 3D menu (Three.js) is a ~285 KB gzipped chunk that loads separately, after the page shows.
  build: {
    chunkSizeWarningLimit: 1200,
    // Built files go in /files/. Their names change whenever their contents do, so vercel.json lets
    // browsers keep them for good without ever re-checking. (Safari on iPhone failed to load files
    // it re-checked with the server, leaving the page unstyled and white. The folder was renamed
    // from /assets/ and /static/ so phones skip the copies they'd already saved under those names.)
    assetsDir: 'files',
  },
})
