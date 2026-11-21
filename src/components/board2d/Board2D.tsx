// The 2D board. chessground (Lichess's board) draws it; chess.js decides which moves are legal.
import { Chess, type Square } from 'chess.js'
import { Chessground } from 'chessground'
import type { Api } from 'chessground/api'
import type { Key } from 'chessground/types'
import 'chessground/assets/chessground.base.css'
import 'chessground/assets/chessground.brown.css'
import 'chessground/assets/chessground.cburnett.css'
import { useEffect, useRef, useState } from 'react'
import { getDests, isPromotion, oneMoveApart, turnColor, uciToSquares } from '../../lib/chess.ts'

type Props = {
  fen: string
  orientation: 'white' | 'black'
  lastMove?: string // UCI, e.g. "e2e4"
  arrow?: string // UCI move to draw as an arrow (the engine's best move)
  disabled?: boolean // true = pieces can't be moved
  onMove: (from: string, to: string, promotion?: string) => void
  onIllegalMove?: () => void // the player tried a move the rules don't allow
}

const PROMOTION_PIECES = [
  { piece: 'q', white: '♕', black: '♛', label: 'Queen' },
  { piece: 'r', white: '♖', black: '♜', label: 'Rook' },
  { piece: 'b', white: '♗', black: '♝', label: 'Bishop' },
  { piece: 'n', white: '♘', black: '♞', label: 'Knight' },
]

export default function Board2D({ fen, orientation, lastMove, arrow, disabled = false, onMove, onIllegalMove }: Props) {
  const elementRef = useRef<HTMLDivElement>(null)
  const apiRef = useRef<Api | null>(null)
  const [promotion, setPromotion] = useState<{ from: string; to: string; fen: string } | null>(null)

  // chessground calls back into these, so keep them pointing at the latest values.
  const latest = useRef({ fen, disabled, onMove, onIllegalMove })
  useEffect(() => {
    latest.current = { fen, disabled, onMove, onIllegalMove }
  })

  // Create the board once.
  useEffect(() => {
    apiRef.current = Chessground(elementRef.current!, {
      movable: {
        free: false, // only legal moves
        showDests: true,
        events: {
          after: (from, to) => {
            if (isPromotion(latest.current.fen, from, to)) setPromotion({ from, to, fen: latest.current.fen })
            else latest.current.onMove(from, to)
          },
        },
      },
      drawable: { enabled: true },
    })
    return () => apiRef.current?.destroy()
  }, [])

  // Spot illegal move attempts. chessground just quietly drops them, so we watch the pointer
  // and ask chess.js directly whether the move the player aimed for is legal.
  // (We can't wait for chessground's "move made" callback: it always arrives on a timer, too late.)
  useEffect(() => {
    const element = elementRef.current!
    // Everything about one press, saved the moment it starts. The position is saved too, because
    // with click-click chessground makes the move *during* the press, so by the time the button
    // is released the board already shows the next position.
    let press: { chess: Chess; from: Key; dragged: boolean } | null = null

    const keyAt = (x: number, y: number) => apiRef.current?.getKeyAtDomPos([x, y])
    const ownPiece = (chess: Chess, key?: Key) => !!key && chess.get(key as Square)?.color === chess.turn()

    // Runs before chessground reacts ("capture" phase), so we can see what was selected.
    const onDown = (e: PointerEvent) => {
      press = null
      if (e.button !== 0 || latest.current.disabled) return // ignore right-click (arrows)
      const chess = new Chess(latest.current.fen)
      const key = keyAt(e.clientX, e.clientY)

      if (ownPiece(chess, key)) {
        // In check and grabbing a piece that can't get you out of it? Warn straight away.
        if (chess.inCheck() && chess.moves({ square: key as Square }).length === 0) {
          latest.current.onIllegalMove?.()
          return // no press saved, so letting go won't warn a second time
        }
        press = { chess, from: key!, dragged: true } // pressing your own piece = picking it up
        return
      }
      // Pressing anywhere else is the second click of click-click, aimed by the selected piece.
      const selected = apiRef.current?.state.selected
      if (selected) press = { chess, from: selected, dragged: false }
    }

    // Runs when the player lets go: the end of a drag, or the second click of click-click.
    const onEnd = (e: MouseEvent | TouchEvent) => {
      const current = press
      press = null
      if (!current || latest.current.disabled) return
      const { chess, from, dragged } = current
      const point = 'changedTouches' in e ? e.changedTouches[0] : e
      const to = point && keyAt(point.clientX, point.clientY)
      if (!to || to === from) return // dropped back where it started

      const legal = chess.moves({ square: from as Square, verbose: true }).some((m) => m.to === to)
      if (legal) return
      // A click on an empty square just deselects, and a click on your own piece switches the
      // selection: neither is an error. Dragging a piece somewhere it can't go always is.
      if (!dragged && (!chess.get(to as Square) || ownPiece(chess, to))) return
      latest.current.onIllegalMove?.()
    }

    element.addEventListener('pointerdown', onDown, true)
    window.addEventListener('mouseup', onEnd)
    window.addEventListener('touchend', onEnd)
    return () => {
      element.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('mouseup', onEnd)
      window.removeEventListener('touchend', onEnd)
    }
  }, [])

  // Sync the board with the current position.
  // Only animate single-move steps; bigger jumps (e.g. switching lines) would slide pieces randomly.
  const shownFen = useRef(fen)
  useEffect(() => {
    const chess = new Chess(fen)
    const color = turnColor(chess)
    const animate = oneMoveApart(shownFen.current, fen)
    shownFen.current = fen
    apiRef.current?.set({
      animation: { enabled: animate },
      fen,
      turnColor: color,
      check: chess.inCheck(),
      lastMove: lastMove ? uciToSquares(lastMove) : undefined,
      movable: { color: disabled ? undefined : color, dests: disabled ? new Map() : getDests(chess) },
    })
  }, [fen, lastMove, disabled])

  useEffect(() => {
    apiRef.current?.set({ orientation })
  }, [orientation])

  useEffect(() => {
    const shapes = arrow ? [{ orig: uciToSquares(arrow)[0], dest: uciToSquares(arrow)[1], brush: 'paleBlue' }] : []
    apiRef.current?.setAutoShapes(shapes)
  }, [arrow, fen])

  const choosePromotion = (piece: string) => {
    if (promotion) onMove(promotion.from, promotion.to, piece)
    setPromotion(null)
  }

  const cancelPromotion = () => {
    setPromotion(null)
    apiRef.current?.set({ fen }) // put the pawn back
  }

  const side = fen.split(' ')[1] === 'w' ? 'white' : 'black'

  return (
    <div className="relative aspect-square w-full">
      <div ref={elementRef} className="h-full w-full" />
      {promotion?.fen === fen && (
        <div
          className="absolute inset-0 z-10 flex items-center justify-center bg-black/60"
          onClick={cancelPromotion}
        >
          <div className="flex gap-2 rounded-lg bg-panel p-3" onClick={(e) => e.stopPropagation()}>
            {PROMOTION_PIECES.map((p) => (
              <button
                key={p.piece}
                title={p.label}
                onClick={() => choosePromotion(p.piece)}
                className="flex h-16 w-16 items-center justify-center rounded-md bg-panel-hover text-5xl hover:bg-accent"
              >
                {p[side]}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
