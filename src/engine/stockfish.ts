// Runs Stockfish in a background thread (a Web Worker) and talks to it using UCI,
// the plain-text protocol every chess engine understands.

export type EngineLine = {
  multipv: number // 1 = best line, 2 = second best, ...
  depth: number // how many moves deep the engine has searched
  cp: number | null // score in centipawns (100 = one pawn), from White's point of view
  mate: number | null // mate in N (negative = Black mates), from White's point of view
  pv: string[] // the line itself, in UCI moves like "e2e4"
}

const ENGINE_URL = `${import.meta.env.BASE_URL}stockfish/stockfish-19-lite-single.js`
const SEARCH_DEPTH = 20
const LINE_COUNT = 3

export class StockfishEngine {
  private worker: Worker
  private searching = false
  private pendingFen: string | null = null
  private currentFen: string | null = null
  private lines = new Map<number, EngineLine>()
  private onUpdate: (fen: string, lines: EngineLine[]) => void

  constructor(onUpdate: (fen: string, lines: EngineLine[]) => void) {
    this.onUpdate = onUpdate
    this.worker = new Worker(ENGINE_URL)
    this.worker.onmessage = (e: MessageEvent<string>) => this.handleLine(e.data)
    this.send('uci')
    this.send(`setoption name MultiPV value ${LINE_COUNT}`)
    this.send('isready')
  }

  /** Start analysing a position. Any search already running is stopped first. */
  analyze(fen: string) {
    this.pendingFen = fen
    this.currentFen = null // ignore leftover output from the old search
    if (this.searching) this.send('stop') // we start the new search once it reports "bestmove"
    else this.startPending()
  }

  stop() {
    this.pendingFen = null
    this.currentFen = null
    if (this.searching) this.send('stop')
  }

  terminate() {
    this.worker.terminate()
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
    if (text.startsWith('bestmove')) {
      this.searching = false
      this.startPending()
      return
    }
    if (!text.startsWith('info') || !this.currentFen) return
    const line = parseInfo(text, this.currentFen)
    if (!line) return
    this.lines.set(line.multipv, line)
    const sorted = [...this.lines.values()].sort((a, b) => a.multipv - b.multipv)
    this.onUpdate(this.currentFen, sorted)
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
