// Appears over the board when you play a move where a different move already exists.
import { useEffect } from 'react'
import { moveLabel, subtreeIds } from '../lib/tree.ts'
import { useGameStore, type BranchChoice } from '../store/gameStore.ts'

export default function BranchPrompt() {
  const { tree, currentId, pending, resolvePending } = useGameStore()

  // Keyboard: 1 / 2 / 3 to choose, Esc to cancel.
  useEffect(() => {
    const keys: Record<string, BranchChoice | 'cancel'> = {
      '1': 'variation',
      '2': 'main',
      '3': 'overwrite',
      Escape: 'cancel',
    }
    const onKey = (e: KeyboardEvent) => {
      const choice = keys[e.key]
      if (!choice || !useGameStore.getState().pending) return // only while the prompt is open
      e.preventDefault()
      e.stopImmediatePropagation()
      resolvePending(choice)
    }
    window.addEventListener('keydown', onKey, true) // "true" = runs before the page's arrow-key handler
    return () => window.removeEventListener('keydown', onKey, true)
  }, [resolvePending])

  if (!pending) return null
  const existing = tree[tree[currentId].children[0]]
  const removedCount = subtreeIds(tree, existing.id).length
  const newMove = moveLabel({ ...pending, id: '', parentId: null, children: [] }, true)
  const oldMove = moveLabel(existing, true)

  const option = (key: string, choice: BranchChoice, title: string, detail: string, danger = false) => (
    <button
      onClick={() => resolvePending(choice)}
      className={`flex w-full items-start gap-3 rounded-md px-3 py-2 text-left hover:bg-panel-hover ${danger ? 'text-red-300' : ''}`}
    >
      <kbd className="mt-0.5 rounded bg-panel-hover px-1.5 font-mono text-xs text-muted">{key}</kbd>
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="block text-xs text-muted">{detail}</span>
      </span>
    </button>
  )

  return (
    <div
      className="absolute inset-0 z-20 flex items-center justify-center bg-black/50 p-4"
      onClick={() => resolvePending('cancel')}
    >
      <div className="w-full max-w-xs rounded-lg bg-panel p-2 shadow-xl" onClick={(e) => e.stopPropagation()}>
        <p className="px-3 pt-2 pb-1 text-sm">
          <span className="font-semibold">{oldMove}</span> is already played here. What should{' '}
          <span className="font-semibold">{newMove}</span> be?
        </p>
        {option('1', 'variation', 'Side line', `Keep ${existing.san} as the main move`)}
        {option('2', 'main', 'Main line', `${existing.san} becomes a side line`)}
        {option(
          '3',
          'overwrite',
          `Replace ${existing.san}`,
          `Deletes ${removedCount} move${removedCount === 1 ? '' : 's'}`,
          true,
        )}
        <button
          onClick={() => resolvePending('cancel')}
          className="w-full rounded-md px-3 py-2 text-sm text-muted hover:bg-panel-hover"
        >
          Cancel <kbd className="font-mono text-xs">Esc</kbd>
        </button>
      </div>
    </div>
  )
}
