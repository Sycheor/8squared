import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // The 3D menu (Three.js) is a ~285 KB gzipped chunk that loads separately, after the page shows.
  build: {
    chunkSizeWarningLimit: 1200,
    // Built files go in /static/ (not Vite's usual /assets/). Safari on some iPhones had saved broken
    // copies of files under /assets/ while they were marked "never changes", and kept using them;
    // new addresses mean it has to download fresh copies.
    assetsDir: 'static',
  },
})
