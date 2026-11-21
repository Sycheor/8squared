// An in-app "are you sure?" panel, shown over the move list instead of the browser's own pop-up.
// Enter (or the highlighted button) confirms; Esc, Cancel or clicking outside the card cancels.
import { useEffect } from 'react'

export type ConfirmRequest = {
  message: string
  confirmLabel: string
  onConfirm: () => void
}

export default function ConfirmPanel({ request, onClose }: { request: ConfirmRequest; onClose: () => void }) {
  // Esc cancels. (Enter is handled by the focused confirm button.) Captured first, so the page's
  // own keyboard shortcuts don't also react while the panel is open.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  return (
    <div
      className="absolute inset-0 z-20 flex items-center justify-center rounded-lg bg-black/55 p-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={request.message}
        className="w-full max-w-xs rounded-lg border border-line bg-panel p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-sm leading-relaxed">{request.message}</p>
        <div className="mt-4 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="rounded-md px-3 py-1.5 text-sm text-muted hover:bg-panel-hover hover:text-text"
          >
            Cancel
          </button>
          <button
            autoFocus
            onClick={() => {
              request.onConfirm()
              onClose()
            }}
            className="rounded-md bg-red-500/90 px-3 py-1.5 text-sm font-semibold text-white hover:bg-red-500 focus-visible:ring-2 focus-visible:ring-red-300 focus-visible:outline-none"
          >
            {request.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
