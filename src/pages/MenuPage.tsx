// The home menu. For now it's a simple list; the 3D board intro comes in the next step.
import { Link } from 'react-router-dom'

const MODES = [
  { title: 'Analysis board', description: 'Play out any line with Stockfish beside you.', to: '/analysis' },
  { title: 'Openings', description: 'Coming soon' },
  { title: 'Middlegame', description: 'Coming soon' },
  { title: 'Endgames', description: 'Coming soon' },
]

export default function MenuPage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center gap-8 px-4 py-12">
      <div>
        <h1 className="text-5xl font-bold tracking-tight">8squared</h1>
        <p className="mt-2 text-muted">From intermediate to advanced.</p>
      </div>

      <nav className="flex flex-col gap-3">
        {MODES.map((mode) =>
          mode.to ? (
            <Link key={mode.title} to={mode.to} className="rounded-lg bg-panel px-5 py-4 hover:bg-panel-hover">
              <div className="font-semibold">{mode.title}</div>
              <div className="text-sm text-muted">{mode.description}</div>
            </Link>
          ) : (
            <div key={mode.title} className="rounded-lg bg-panel px-5 py-4 opacity-50">
              <div className="font-semibold">{mode.title}</div>
              <div className="text-sm text-muted">{mode.description}</div>
            </div>
          ),
        )}
      </nav>
    </main>
  )
}
