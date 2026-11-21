// The single source of truth for the game: the move tree, and which position we're looking at.
import { create } from 'zustand'
import {
  createTree,
  draftMove,
  insertChild,
  isAncestor,
  promoteToMainLine,
  removeSubtree,
  branchStart,
  ROOT,
  type MoveDraft,
  type MoveTree,
} from '../lib/tree.ts'

/** What to do with a new move when the position already has a continuation. */
export type BranchChoice = 'variation' | 'main' | 'overwrite'

type GameState = {
  tree: MoveTree
  currentId: string
  orientation: 'white' | 'black'
  /** A new move waiting for the player to pick a BranchChoice. */
  pending: MoveDraft | null

  playMove: (from: string, to: string, promotion?: string) => void
  /** Plays a line of moves (UCI) from the current position, following existing moves where they
   *  match and adding the rest as a side line. Never asks (it's how engine lines get played). */
  playLine: (uci: string[]) => void
  resolvePending: (choice: BranchChoice | 'cancel') => void

  goTo: (id: string) => void
  goBack: () => void
  goForward: () => void
  goToStart: () => void
  goToEnd: () => void

  makeMainLine: (id: string) => void
  renameBranch: (id: string, name: string) => void
  deleteFrom: (id: string) => void

  flip: () => void
  setOrientation: (side: 'white' | 'black') => void
  reset: () => void
}

export const useGameStore = create<GameState>()((set, get) => ({
  tree: createTree(),
  currentId: ROOT,
  orientation: 'white',
  pending: null,

  playMove: (from, to, promotion) => {
    const { tree, currentId } = get()
    const current = tree[currentId]
    const draft = draftMove(current.fen, from, to, promotion)
    if (!draft) return // illegal

    // Already played this move here? Just follow it.
    const existing = current.children.find((id) => tree[id].uci === draft.uci)
    if (existing) return set({ currentId: existing })

    // Nothing played here yet: simply extend the line.
    if (current.children.length === 0) {
      const added = insertChild(tree, currentId, draft, 0)
      return set({ tree: added.tree, currentId: added.id })
    }

    // There's already a different move here: ask the player what to do.
    set({ pending: draft })
  },

  playLine: (moves) => {
    let { tree } = get()
    let id = get().currentId
    for (const uci of moves) {
      const node = tree[id]
      const existing = node.children.find((c) => tree[c].uci === uci)
      if (existing) {
        id = existing
        continue
      }
      const draft = draftMove(node.fen, uci.slice(0, 2), uci.slice(2, 4), uci[4])
      if (!draft) break
      const added = insertChild(tree, id, draft, node.children.length) // a new side line (or main, if first)
      tree = added.tree
      id = added.id
    }
    set({ tree, currentId: id, pending: null })
  },

  resolvePending: (choice) => {
    const { pending, tree, currentId } = get()
    if (!pending) return
    if (choice === 'cancel') return set({ pending: null })

    let next = tree
    if (choice === 'overwrite') next = removeSubtree(next, tree[currentId].children[0])
    const index = choice === 'variation' ? next[currentId].children.length : 0
    const added = insertChild(next, currentId, pending, index)
    next = choice === 'main' ? promoteToMainLine(added.tree, added.id) : added.tree
    set({ tree: next, currentId: added.id, pending: null })
  },

  goTo: (id) => set({ currentId: id }),
  goBack: () => set((s) => ({ currentId: s.tree[s.currentId].parentId ?? ROOT })),
  goForward: () => set((s) => ({ currentId: s.tree[s.currentId].children[0] ?? s.currentId })),
  goToStart: () => set({ currentId: ROOT }),
  goToEnd: () =>
    set((s) => {
      let id = s.currentId
      while (s.tree[id].children[0]) id = s.tree[id].children[0]
      return { currentId: id }
    }),

  makeMainLine: (id) => set((s) => ({ tree: promoteToMainLine(s.tree, id) })),

  renameBranch: (id, name) =>
    set((s) => {
      const start = branchStart(s.tree, id)
      return { tree: { ...s.tree, [start.id]: { ...start, name: name.trim() || undefined } } }
    }),

  deleteFrom: (id) =>
    set((s) => {
      if (id === ROOT) return {}
      const parentId = s.tree[id].parentId!
      // If we're looking at a move that's about to vanish, step back to just before it.
      const currentId = isAncestor(s.tree, id, s.currentId) ? parentId : s.currentId
      return { tree: removeSubtree(s.tree, id), currentId }
    }),

  flip: () => set((s) => ({ orientation: s.orientation === 'white' ? 'black' : 'white' })),
  setOrientation: (side) => set({ orientation: side }),
  reset: () => set({ tree: createTree(), currentId: ROOT, pending: null }),
}))

// Selectors: small functions that read a derived value from the store.
export const selectCurrent = (s: GameState) => s.tree[s.currentId]
export const selectFen = (s: GameState) => s.tree[s.currentId].fen
