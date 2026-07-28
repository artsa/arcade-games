export interface Vec2 {
  x: number;
  y: number;
}

/** A one-way platform: solid only when Jack is moving down onto its top
 * surface (`y`) from above; freely passable from below (§4.2 DESIGN.md). */
export interface Platform {
  x: number;
  y: number;
  width: number;
}

/** Fixed virtual world resolution the game is simulated in, letterboxed
 * to fit any real viewport (see DESIGN.md §2). */
export const LEVEL_WIDTH = 320;
export const LEVEL_HEIGHT = 180;
