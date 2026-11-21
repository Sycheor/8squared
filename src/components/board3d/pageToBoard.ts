// Maps elements of the 2D analysis page (always loaded underneath the 3D view) onto the 3D board.
// The 3D eval bar uses this to sit exactly where the 2D one is, so the two line up perfectly when
// the camera lands overhead.

/** The 2D board as drawn on the page, or null if it isn't laid out. */
export function board2DRect(): DOMRect | null {
  const rect = document.querySelector('[data-board2d] cg-board')?.getBoundingClientRect()
  return rect && rect.width > 0 ? rect : null
}

/**
 * Converts page pixels to 3D model units (the board is 20 x 20, centred on 0). From White's side,
 * page right = +x and page down = +z; from Black's side both are reversed.
 */
export function pageToBoard(board: DOMRect, side: 'white' | 'black') {
  const flip = side === 'white' ? 1 : -1
  return {
    x: (px: number) => flip * (-10 + ((px - board.left) / board.width) * 20),
    z: (py: number) => flip * (-10 + ((py - board.top) / board.width) * 20),
  }
}
