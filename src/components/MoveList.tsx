// The move list, Lichess-style: the main line in two columns, side branches shown
// as indented blocks in (parentheses). Click any move to jump to it.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { branchStart, isMainLine, moveLabel, ROOT, subtreeIds, type MoveNode } from '../lib/tree.ts'
import { useGameStore } from '../store/gameStore.ts'

export default function MoveList() {
  const { tree, currentId, goTo } = useGameStore()
  const listRef = useRef<HTMLDivElement>(null)

  // Keep the current move scrolled into view.
  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [currentId])

  const moveButton = (node: MoveNode, label: string, className: string) => (
    <button
      key={node.id}
      data-active={node.id === currentId}
      onClick={() => goTo(node.id)}
      className={`rounded px-1.5 py-0.5 text-left ${node.id === currentId ? 'bg-accent text-white' : 'hover:bg-panel-hover'} ${className}`}
    >
      {label}
    </button>
  )

  const nameChip = (node: MoveNode) =>
    node.name ? (
      <span key={`${node.id}-name`} className="mr-1 rounded bg-accent/20 px-1.5 py-0.5 text-xs font-semibold tracking-wide text-accent uppercase">
        {node.name}
      </span>
    ) : null

  /** A side branch written inline: "3... Nc6 4. Bb5 (4. Bc4 Bc5) 4... a6" */
  const renderLine = (firstId: string): ReactNode[] => {
    const first = tree[firstId]
    const out: ReactNode[] = [nameChip(first), moveButton(first, moveLabel(first, true), '')]
    let node = first
    let needsNumber = false
    while (node.children.length) {
      const [mainId, ...branches] = node.children
      const main = tree[mainId]
      out.push(moveButton(main, moveLabel(main, main.white || needsNumber), ''))
      needsNumber = false
      for (const b of branches) {
        out.push(<span key={`${b}-open`} className="text-muted">(</span>, ...renderLine(b), <span key={`${b}-close`} className="text-muted">)</span>)
        needsNumber = true
      }
      node = main
    }
    return out
  }

  // Walk the main line, adding grid cells. Branches go in full-width blocks.
  const cells: ReactNode[] = []
  let parent = tree[ROOT]
  let rowStarted = false
  while (parent.children.length) {
    const [mainId, ...branches] = parent.children
    const main = tree[mainId]
    if (main.white) {
      cells.push(<Num key={`${mainId}-n`} n={main.moveNumber} />)
    } else if (!rowStarted) {
      cells.push(<Num key={`${mainId}-n`} n={main.moveNumber} />, <Dots key={`${mainId}-d`} />)
    }
    cells.push(moveButton(main, main.san, 'font-medium'))
    rowStarted = main.white

    if (branches.length) {
      if (main.white) cells.push(<Dots key={`${mainId}-d2`} />) // fill the Black column
      cells.push(
        <div key={`${mainId}-branches`} className="col-span-3 my-1 ml-2 border-l-2 border-line pl-2 text-[13px] leading-7 text-neutral-300">
          {branches.map((b) => (
            <div key={b}>{renderLine(b)}</div>
          ))}
        </div>,
      )
      rowStarted = false
    }
    parent = main
  }

  const mainName = tree[tree[ROOT].children[0]]?.name

  return (
    <section className="flex flex-col rounded-lg bg-panel">
      <div ref={listRef} className="max-h-64 min-h-32 overflow-y-auto p-2 lg:max-h-[40vh]">
        {cells.length === 0 ? (
          <p className="px-2 py-1 text-sm text-muted">Make a move on the board to start.</p>
        ) : (
          <>
            {mainName && <p className="px-2 pb-1 text-xs font-semibold tracking-wide text-accent uppercase">{mainName}</p>}
            <div className="grid grid-cols-[2.5rem_1fr_1fr] gap-x-1 text-sm">{cells}</div>
          </>
        )}
      </div>
      <Controls />
      <BranchTools />
    </section>
  )
}

const Num = ({ n }: { n: number }) => <span className="py-0.5 pr-2 text-right text-sm text-muted">{n}.</span>
const Dots = () => <span className="px-1.5 py-0.5 text-muted">…</span>

function Controls() {
  const { tree, currentId, goToStart, goBack, goForward, goToEnd, flip, reset } = useGameStore()
  const atStart = currentId === ROOT
  const atEnd = tree[currentId].children.length === 0
  const empty = tree[ROOT].children.length === 0
  const cls = 'flex-1 rounded py-2 text-lg hover:bg-panel-hover disabled:opacity-30'

  return (
    <nav className="flex border-t border-line px-1">
      <button className={cls} onClick={goToStart} disabled={atStart} title="Start (↑)">⏮</button>
      <button className={cls} onClick={goBack} disabled={atStart} title="Back (←)">◀</button>
      <button className={cls} onClick={goForward} disabled={atEnd} title="Forward (→)">▶</button>
      <button className={cls} onClick={goToEnd} disabled={atEnd} title="End of line (↓)">⏭</button>
      <button className={cls} onClick={flip} title="Flip board (f)">⇅</button>
      <button
        className={cls}
        disabled={empty}
        title="New game"
        onClick={() => confirm('Start a new game? All moves and branches will be cleared.') && reset()}
      >
        ↺
      </button>
    </nav>
  )
}

/** Actions for the branch the selected move is on. */
function BranchTools() {
  const { tree, currentId, makeMainLine, renameBranch, deleteFrom } = useGameStore()
  const [editing, setEditing] = useState<string | null>(null)

  if (currentId === ROOT) return null
  const node = tree[currentId]
  const start = branchStart(tree, currentId)
  const onMain = isMainLine(tree, currentId)
  const lineName = start.name ?? (onMain ? 'Main line' : 'Side line')
  const btn = 'rounded px-2 py-1 text-xs hover:bg-panel-hover disabled:opacity-30'

  if (editing !== null) {
    const save = () => {
      renameBranch(currentId, editing)
      setEditing(null)
    }
    return (
      <form className="flex gap-1 border-t border-line p-2" onSubmit={(e) => (e.preventDefault(), save())}>
        <input
          autoFocus
          value={editing}
          onChange={(e) => setEditing(e.target.value)}
          onKeyDown={(e) => e.key === 'Escape' && setEditing(null)}
          placeholder="Branch name, e.g. Najdorf"
          maxLength={40}
          className="min-w-0 flex-1 rounded bg-panel-hover px-2 py-1 text-sm outline-none focus:ring-1 focus:ring-accent"
        />
        <button type="submit" className={`${btn} bg-accent text-white`}>Save</button>
        <button type="button" className={btn} onClick={() => setEditing(null)}>Cancel</button>
      </form>
    )
  }

  const onDelete = () => {
    const count = subtreeIds(tree, currentId).length
    const message = count === 1 ? `Delete ${moveLabel(node, true)}?` : `Delete ${moveLabel(node, true)} and the ${count - 1} moves after it?`
    if (confirm(message)) deleteFrom(currentId)
  }

  return (
    <div className="flex items-center gap-1 border-t border-line px-2 py-1.5">
      <span className="min-w-0 flex-1 truncate text-xs text-muted" title={lineName}>{lineName}</span>
      <button className={btn} disabled={onMain} onClick={() => makeMainLine(currentId)} title="Make this the main line">★ Main</button>
      <button className={btn} onClick={() => setEditing(start.name ?? '')} title="Name this branch">✎ Name</button>
      <button className={`${btn} text-red-300`} onClick={onDelete} title="Delete this move and everything after it">🗑 Delete</button>
    </div>
  )
}
