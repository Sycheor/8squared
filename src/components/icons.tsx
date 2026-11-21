// Thin-line icons, drawn as SVG so they look the same on every device (text symbols like ⚙ or ◀
// are drawn differently by each phone and browser, and some turn them into coloured emoji).
// They take the surrounding text colour.
import type { ReactNode } from 'react'

function Icon({ children, className = 'h-5 w-5' }: { children: ReactNode; className?: string }) {
  return (
    <svg
      viewBox="0 0 16 16"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  )
}

export const GearIcon = ({ className }: { className?: string }) => (
  <Icon className={className}>
    {/* An eight-toothed gear around a round hole. */}
    <path d="M12.78 6.52 L14.50 6.88 L14.50 9.12 L12.78 9.48 L12.42 10.33 L13.39 11.81 L11.81 13.39 L10.33 12.42 L9.48 12.78 L9.12 14.50 L6.88 14.50 L6.52 12.78 L5.67 12.42 L4.19 13.39 L2.61 11.81 L3.58 10.33 L3.22 9.48 L1.50 9.12 L1.50 6.88 L3.22 6.52 L3.58 5.67 L2.61 4.19 L4.19 2.61 L5.67 3.58 L6.52 3.22 L6.88 1.50 L9.12 1.50 L9.48 3.22 L10.33 3.58 L11.81 2.61 L13.39 4.19 L12.42 5.67 Z" />
    <circle cx="8" cy="8" r="2.1" />
  </Icon>
)

/** Back one move. */
export const BackIcon = () => (
  <Icon>
    <path d="M10 3.5 5.5 8l4.5 4.5" />
  </Icon>
)

/** Forward one move. */
export const ForwardIcon = () => (
  <Icon>
    <path d="M6 3.5 10.5 8 6 12.5" />
  </Icon>
)

/** To the start. */
export const StartIcon = () => (
  <Icon>
    <path d="M4 3.5v9M11.5 3.5 7 8l4.5 4.5" />
  </Icon>
)

/** To the end of the line. */
export const EndIcon = () => (
  <Icon>
    <path d="M12 3.5v9M4.5 3.5 9 8l-4.5 4.5" />
  </Icon>
)

/** Flip the board. */
export const FlipIcon = () => (
  <Icon>
    <path d="M5 13V3M2.5 5.5 5 3l2.5 2.5M11 3v10M8.5 10.5 11 13l2.5-2.5" />
  </Icon>
)

/** New game. */
export const NewGameIcon = () => (
  <Icon>
    <path d="M3 8a5 5 0 1 0 1.6-3.65" />
    <path d="M3 2.5v2.6h2.6" />
  </Icon>
)
