export enum Direction {
  Down = "down",
  Up = "up",
  Left = "left",
  Right = "right",
}

export const DIRECTION_DELTA: Record<Direction, { dcol: number; drow: number }> = {
  [Direction.Down]: { dcol: 0, drow: 1 },
  [Direction.Up]: { dcol: 0, drow: -1 },
  [Direction.Left]: { dcol: -1, drow: 0 },
  [Direction.Right]: { dcol: 1, drow: 0 },
};

/** Snapshot of the current input state, produced each frame by
 * InputController from whichever source (joystick, keyboard) is active. */
export interface InputState {
  direction: Direction | null;
  bombPressed: boolean;
}
