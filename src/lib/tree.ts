// The move tree. Every position is a node; each node lists the moves played from it.
// children[0] is the main continuation of that line; any others are side branches.
// These functions never change the tree in place: they return a new copy (the store needs that).
import { Chess, DEFAULT_POSITION } from 'chess.js'

export type MoveNode = {
  id: string
  parentId: string | null // null only for the starting position
  children: string[]
  fen: string // the position after this move
  san: string // human notation, e.g. "Nf3" ('' for the starting position)
  uci: string // engine notation, e.g. "g1f3"
  moveNumber: number
  white: boolean // was this move played by White?
  name?: string // only set on the first move of a named branch
}

export type MoveTree = Record<string, MoveNode>

/** A move that has been checked as legal but not yet added to the tree. */
export type MoveDraft = Pick<MoveNode, 'fen' | 'san' | 'uci' | 'moveNumber' | 'white'>

export const ROOT = 'root'

let nextId = 1
const newId = () => `n${nextId++}`

export function createTree(startFen = DEFAULT_POSITION): MoveTree {
  return {
    [ROOT]: { id: ROOT, parentId: null, children: [], fen: startFen, san: '', uci: '', moveNumber: 0, white: false },
  }
}

/** Checks a move against the rules. Returns null if it's illegal. */
export function draftMove(fen: string, from: string, to: string, promotion?: string): MoveDraft | null {
  const chess = new Chess(fen)
  try {
    const move = chess.move({ from, to, promotion })
    const [, turn, , , , fullmove] = fen.split(' ')
    return {
      fen: chess.fen(),
      san: move.san,
      uci: from + to + (move.promotion ?? ''),
      moveNumber: Number(fullmove),
      white: turn === 'w',
    }
  } catch {
    return null
  }
}

/** Adds a move under `parentId` at position `index` in its children. */
export function insertChild(tree: MoveTree, parentId: string, draft: MoveDraft, index: number) {
  const id = newId()
  const parent = tree[parentId]
  const children = [...parent.children]
  children.splice(index, 0, id)
  return {
    id,
    tree: { ...tree, [id]: { ...draft, id, parentId, children: [] }, [parentId]: { ...parent, children } },
  }
}

/** All node ids in the subtree starting at `id` (including `id`). */
export function subtreeIds(tree: MoveTree, id: string): string[] {
  const ids: string[] = []
  const stack = [id]
  while (stack.length) {
    const node = tree[stack.pop()!]
    ids.push(node.id)
    stack.push(...node.children)
  }
  return ids
}

/** Deletes a move and everything after it. */
export function removeSubtree(tree: MoveTree, id: string): MoveTree {
  const next = { ...tree }
  for (const removed of subtreeIds(tree, id)) delete next[removed]
  const parent = tree[tree[id].parentId!]
  next[parent.id] = { ...parent, children: parent.children.filter((c) => c !== id) }
  return next
}

/** True if `ancestorId` is `id` itself or comes before it on its path from the start. */
export function isAncestor(tree: MoveTree, ancestorId: string, id: string): boolean {
  for (let node: MoveNode | undefined = tree[id]; node; node = node.parentId ? tree[node.parentId] : undefined) {
    if (node.id === ancestorId) return true
  }
  return false
}

/** Moves this node's whole path to the front at every fork, making it the main line. */
export function promoteToMainLine(tree: MoveTree, id: string): MoveTree {
  const next = { ...tree }
  let child = next[id]
  while (child.parentId) {
    const parent = next[child.parentId]
    if (parent.children[0] !== child.id) {
      next[parent.id] = { ...parent, children: [child.id, ...parent.children.filter((c) => c !== child.id)] }
    }
    child = next[parent.id]
  }
  return next
}

export function isMainLine(tree: MoveTree, id: string): boolean {
  let node = tree[id]
  while (node.parentId) {
    const parent = tree[node.parentId]
    if (parent.children[0] !== node.id) return false
    node = parent
  }
  return true
}

/** The first move of the branch `id` belongs to (where its name is stored). */
export function branchStart(tree: MoveTree, id: string): MoveNode {
  let node = tree[id]
  while (node.parentId && node.parentId !== ROOT && tree[node.parentId].children[0] === node.id) {
    node = tree[node.parentId]
  }
  return node
}

/** "12. Nf3" for White, "12... Nc6" for Black (or just "Nc6" when no number is needed). */
export function moveLabel(node: MoveNode, withNumber = node.white): string {
  if (!withNumber) return node.san
  return `${node.moveNumber}${node.white ? '.' : '...'} ${node.san}`
}
