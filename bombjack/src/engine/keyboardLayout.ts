/** Layout for the post-game initials virtual keyboard (DESIGN.md §5.1):
 * a 9×3 grid of every letter plus a DEL tile, shared between GameEngine
 * (which owns the cursor/selection state) and ui/VirtualKeyboard.ts
 * (which renders it and positions the bunny-sprite cursor). */
export const KEYBOARD_ROWS = 3;
export const KEYBOARD_COLS = 9;

export const KEYBOARD_LAYOUT: readonly string[] = [
  "A", "B", "C", "D", "E", "F", "G", "H", "I",
  "J", "K", "L", "M", "N", "O", "P", "Q", "R",
  "S", "T", "U", "V", "W", "X", "Y", "Z", "DEL",
];

export function keyAt(row: number, col: number): string {
  return KEYBOARD_LAYOUT[row * KEYBOARD_COLS + col]!;
}
