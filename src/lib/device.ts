// Rough device hints, used to start phones and tablets on lighter settings.

/** True on touch-first devices (phones, tablets), which usually have less graphics power. */
export const isTouchDevice = window.matchMedia('(pointer: coarse)').matches

/** Size (px) for the board's textures: sharp on computers, a quarter of the memory on phones. */
export const BOARD_TEXTURE_SIZE = isTouchDevice ? 1024 : 2048
