export interface Vec2 {
  x: number;
  y: number;
}

/** A one-way platform: solid only when the bunny is moving down onto its
 * top surface (`y`) from above; freely passable from below (see
 * DESIGN.md for the full movement rules). */
export interface Platform {
  x: number;
  y: number;
  width: number;
}

/** Fixed virtual world resolution the game is simulated in, letterboxed
 * to fit any real viewport. Portrait (taller than wide), matching the
 * original vertical arcade-monitor layout this game is inspired by. */
export const LEVEL_WIDTH = 200;
export const LEVEL_HEIGHT = 300;
