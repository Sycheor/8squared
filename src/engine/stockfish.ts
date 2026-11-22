// Runs Stockfish in a background thread (a Web Worker) and talks to it using UCI,
// the plain-text protocol every chess engine understands.
import { onPageLeave } from '../lib/pageLifecycle.ts'

export type EngineLine = {
  multipv: number // 1 = best line, 2 = second best, ...
  depth: number // how many moves deep the engine has searched
  cp: number | null // score in centipawns (100 = one pawn), from White's point of view
  mate: number | null // mate in N (negative = Black mates), from White's point of view
  pv: string[] // the line itself, in UCI moves like "e2e4"
}

/** The lite build: ~1.8 MB with a small neural network, and single-threaded, so it runs on any host
 *  without special server headers. (The full ~95 MB build was dropped to keep downloads small.) */
const ENGINE_FILE = 'stockfish/stockfish-19-lite-single.js'
const SEARCH_DEPTH = 20
const LINE_COUNT = 3

type EngineEvents = {
  onLines: (fen: string, lines: EngineLine[]) => void
  onReady: () => void
  onError: () => void
}

export class StockfishEngine {
  private worker: Worker
  private searching = false
  private pendingFen: string | null = null
  private currentFen: string | null = null
  private lines = new Map<number, EngineLine>()
  private events: EngineEvents
  private cancelLeave: () => void

  constructor(events: EngineEvents) {
    this.events = events
    this.worker = new Worker(`${import.meta.env.BASE_URL}${ENGINE_FILE}`)
    this.worker.onmessage = (e: MessageEvent<string>) => this.handleLine(e.data)
    this.worker.onerror = () => events.onError() // e.g. the file couldn't load, or ran out of memory
    this.send('uci')
    this.send(`setoption name MultiPV value ${LINE_COUNT}`)
    this.send('isready')
    // Leaving the page: stop the engine and free its memory at once.
    this.cancelLeave = onPageLeave(() => this.worker.terminate())
  }

  /** Start analysing a position. Any search already running is stopped first. */
  analyze(fen: string) {
    this.pendingFen = fen
    this.currentFen = null // ignore leftover output from the old search
    if (this.searching)
      this.send('stop') // we start the new search once it reports "bestmove"
    else this.startPending()
  }

  stop() {
    this.pendingFen = null
    this.currentFen = null
    if (this.searching) this.send('stop')
  }

  terminate() {
    if (this.updateTimer) clearTimeout(this.updateTimer)
    this.worker.terminate()
    this.cancelLeave()
  }

  private startPending() {
    const fen = this.pendingFen
    if (!fen) return
    this.pendingFen = null
    this.currentFen = fen
    this.lines.clear()
    this.searching = true
    this.send(`position fen ${fen}`)
    this.send(`go depth ${SEARCH_DEPTH}`)
  }

  private handleLine(text: string) {
    if (text === 'readyok') return this.events.onReady()
    if (text.startsWith('bestmove')) {
      this.searching = false
      this.startPending()
      return
    }
    if (!text.startsWith('info') || !this.currentFen) return
    const line = parseInfo(text, this.currentFen)
    if (!line) return
    this.lines.set(line.multipv, line)
    this.scheduleUpdate()
  }

  // Stockfish reports progress many times a second. Passing on at most ~10 updates a second
  // keeps the panel readable and saves the page from redrawing for every single line.
  private updateTimer: ReturnType<typeof setTimeout> | null = null
  private scheduleUpdate() {
    if (this.updateTimer) return
    this.updateTimer = setTimeout(() => {
      this.updateTimer = null
      if (!this.currentFen) return
      const sorted = [...this.lines.values()].sort((a, b) => a.multipv - b.multipv)
      this.events.onLines(this.currentFen, sorted)
    }, 100)
  }

  private send(command: string) {
    this.worker.postMessage(command)
  }
}

/** Reads a line like "info depth 18 multipv 1 score cp 34 ... pv e2e4 e7e5 ..." */
function parseInfo(text: string, fen: string): EngineLine | null {
  const t = text.split(' ')
  const pvIndex = t.indexOf('pv')
  const scoreIndex = t.indexOf('score')
  // Skip progress messages and partial results ("lowerbound"/"upperbound").
  if (pvIndex === -1 || scoreIndex === -1 || t.includes('lowerbound') || t.includes('upperbound')) {
    return null
  }
  const num = (key: string) => {
    const i = t.indexOf(key)
    return i === -1 ? null : Number(t[i + 1])
  }
  // Stockfish scores from the side to move's view; flip it so + always means White is better.
  const sign = fen.split(' ')[1] === 'b' ? -1 : 1
  const kind = t[scoreIndex + 1]
  const value = Number(t[scoreIndex + 2]) * sign
  return {
    multipv: num('multipv') ?? 1,
    depth: num('depth') ?? 0,
    cp: kind === 'cp' ? value : null,
    mate: kind === 'mate' ? value : null,
    pv: t.slice(pvIndex + 1),
  }
}
