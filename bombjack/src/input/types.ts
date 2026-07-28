export enum Direction {
  Up = "up",
  Down = "down",
  Left = "left",
  Right = "right",
}

/** Snapshot of the current input state, produced each frame by
 * InputController from whichever source (joystick, keyboard) is active.
 * The joystick always reports the full 4-way direction (used for
 * initials-keyboard navigation, §5.1 DESIGN.md) even though gameplay
 * itself only reads the left/right component — see directionToDx(). */
export interface InputState {
  direction: Direction | null;
  jumpPressed: boolean;
}

export function directionToDx(direction: Direction | null): -1 | 0 | 1 {
  if (direction === Direction.Left) return -1;
  if (direction === Direction.Right) return 1;
  return 0;
}
