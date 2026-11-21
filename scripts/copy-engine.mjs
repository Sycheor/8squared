// Copies the full-strength Stockfish engine from node_modules into public/stockfish/.
// It's ~95 MB, so it isn't committed to git (GitHub rejects files over 100 MB); this runs
// automatically before `npm run dev` and `npm run build` instead.
import { copyFileSync, existsSync, statSync } from 'node:fs'

const FILES = ['stockfish-19-single.js', 'stockfish-19-single.wasm']
for (const file of FILES) {
  const from = `node_modules/stockfish/bin/${file}`
  const to = `public/stockfish/${file}`
  if (!existsSync(from)) {
    console.warn(`copy-engine: ${from} is missing (run npm install). Full-strength Stockfish won't be available.`)
    continue
  }
  if (existsSync(to) && statSync(to).size === statSync(from).size) continue
  copyFileSync(from, to)
  console.log(`copy-engine: copied ${file}`)
}
