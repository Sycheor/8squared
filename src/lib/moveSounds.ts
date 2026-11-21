// Which sound to play when, for moves on either board.
//  - A move made by hand plays its sound the instant it's made (playMoveSoundEarly), before the board
//    has finished processing it, so there's no delay.
//  - Everything else (clicking through the move list, arrow keys, engine lines) is picked up by
//    watching the game (subscribeMoveSounds). Going back, in any way, has its own sound.
import { Chess, type Square } from 'chess.js'
import { useGameStore } from '../store/gameStore.ts'
import { useSettingsStore } from '../store/settingsStore.ts'
import { playSound } from './sound.ts'
import { isAncestor, ROOT } from './tree.ts'

let playedEarlyAt = -Infinity

const soundOn = () => useSettingsStore.getState().soundOn
/** Checkmate (# in the notation) has its own sound; otherwise capture (x) or a plain move. */
const soundFor = (san: string) => (san.includes('#') ? 'checkmate' : san.includes('x') ? 'capture' : 'move')

/** Call the moment a legal move is made by hand, with the position it was made from. */
export function playMoveSoundEarly(fen: string, from: string, to: string) {
  if (!soundOn()) return
  const move = new Chess(fen).moves({ square: from as Square, verbose: true }).find((m) => m.to === to)
  if (!move || move.promotion) return // promotions wait for the piece choice
  const game = useGameStore.getState()
  const current = game.tree[game.currentId]
  if (current.fen !== fen) return
  // A different move is already played here: the branch prompt will ask first, so wait for that.
  const uci = from + to
  if (current.children.length > 0 && !current.children.some((id) => game.tree[id].uci === uci)) return
  playSound(soundFor(move.san))
  playedEarlyAt = performance.now()
}

/** Plays the right sound whenever the shown position changes. Returns a function that stops it. */
export function subscribeMoveSounds() {
  return useGameStore.subscribe((state, prev) => {
    if (state.currentId === prev.currentId) return
    // The move was made by hand and its sound already played.
    if (performance.now() - playedEarlyAt < 500) {
      playedEarlyAt = -Infinity
      return
    }
    if (!soundOn()) return
    const before = prev.tree[prev.currentId]
    // Deleting the move you were on, or starting a new game: no sound.
    if (!state.tree[before.id]) return
    const next = state.tree[state.currentId]
    // Going back (one step, to the start, or clicking an earlier move on the same line): its own sound.
    if (isAncestor(state.tree, next.id, before.id)) return playSound('back')
    if (next.san) playSound(soundFor(next.san))
  })
}

/** Step one move back; at the start there's nowhere to go, so play the "edge" sound instead. */
export function stepBack() {
  const game = useGameStore.getState()
  if (game.currentId === ROOT) return soundOn() && playSound('edge')
  game.goBack()
}

/** Step one move forward; at the end of the line, play the "edge" sound instead. */
export function stepForward() {
  const game = useGameStore.getState()
  if (game.tree[game.currentId].children.length === 0) return soundOn() && playSound('edge')
  game.goForward()
}
