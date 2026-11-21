// Rough device hints, used to start phones and tablets on lighter settings.

/** True on touch-first devices (phones, tablets), which usually have less graphics power. */
export const isTouchDevice = window.matchMedia('(pointer: coarse)').matches

/** Size (px) for the board's textures: sharp on computers, a quarter of the memory on phones. */
export const BOARD_TEXTURE_SIZE = isTouchDevice ? 1024 : 2048

// Phones have far less graphics memory than computers, and Safari on iPhone shuts the page down
// (a white page, or images that stop loading) when it runs out. On a small screen these lower
// settings are hard to tell apart from the full ones.
/** Highest resolution the 3D views draw at, as a multiple of the screen's own pixels. */
export const MAX_DPR = isTouchDevice ? 1.5 : 1.75
/** Edge-smoothing samples while the glow effect is on (more = smoother edges; each sample adds
 *  another full-screen buffer). */
export const GLOW_SMOOTHING = isTouchDevice ? 2 : 4
/** Size (px) of the shadow map: the picture the shadows are drawn from. */
export const SHADOW_MAP_SIZE = isTouchDevice ? 1024 : 2048
