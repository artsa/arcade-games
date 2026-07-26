import type { Direction } from "./types";

const KEY_DIRECTIONS: Record<string, Direction> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  KeyW: "up",
  KeyS: "down",
  KeyA: "left",
  KeyD: "right",
};

const ACTION_KEYS = new Set(["Space"]);
const DIRECTIONS: Direction[] = ["up", "down", "left", "right"];

/** Unifies keyboard (dev) and touch D-pad/button (primary) input.
 * Movement direction is level-triggered (held = keep moving, from either
 * a held key or a held D-pad button); the action button is edge-triggered
 * (one push/crush attempt per press), consumed once per press by the
 * engine via consumeActionPress(). */
export class InputController {
  private heldKeys = new Set<Direction>();
  private heldDpadButtons = new Set<Direction>();
  private actionPressed = false;

  constructor(dpad: HTMLElement, private readonly actionButton: HTMLElement) {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);

    for (const dir of DIRECTIONS) {
      const button = dpad.querySelector<HTMLElement>(`[data-dir="${dir}"]`);
      if (!button) continue;
      button.addEventListener("pointerdown", (event) => this.onDpadDown(dir, button, event));
      button.addEventListener("pointerup", (event) => this.onDpadUp(dir, button, event));
      button.addEventListener("pointercancel", (event) => this.onDpadUp(dir, button, event));
      button.addEventListener("pointerleave", (event) => this.onDpadUp(dir, button, event));
    }

    this.actionButton.addEventListener("pointerdown", this.onActionPointerDown);
  }

  getDirection(): Direction | null {
    return this.lastOf(this.heldDpadButtons) ?? this.lastOf(this.heldKeys);
  }

  /** Returns true once, then clears — call at most once per game tick. */
  consumeActionPress(): boolean {
    if (this.actionPressed) {
      this.actionPressed = false;
      return true;
    }
    return false;
  }

  destroy(): void {
    window.removeEventListener("keydown", this.onKeyDown);
    window.removeEventListener("keyup", this.onKeyUp);
  }

  private lastOf(set: Set<Direction>): Direction | null {
    if (set.size === 0) return null;
    // Set preserves insertion order — most recently pressed wins, matching
    // "last pressed direction wins" from DESIGN.md §3.1.
    let last: Direction | null = null;
    for (const dir of set) last = dir;
    return last;
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const dir = KEY_DIRECTIONS[event.code];
    if (dir) {
      this.heldKeys.delete(dir);
      this.heldKeys.add(dir);
      event.preventDefault();
      return;
    }
    if (ACTION_KEYS.has(event.code) && !event.repeat) {
      this.actionPressed = true;
      event.preventDefault();
    }
  };

  private readonly onKeyUp = (event: KeyboardEvent): void => {
    const dir = KEY_DIRECTIONS[event.code];
    if (dir) {
      this.heldKeys.delete(dir);
      event.preventDefault();
    }
  };

  private onDpadDown(dir: Direction, button: HTMLElement, event: PointerEvent): void {
    this.heldDpadButtons.delete(dir);
    this.heldDpadButtons.add(dir);
    button.classList.add("pressed");
    event.preventDefault();
  }

  private onDpadUp(dir: Direction, button: HTMLElement, event: PointerEvent): void {
    this.heldDpadButtons.delete(dir);
    button.classList.remove("pressed");
    event.preventDefault();
  }

  private readonly onActionPointerDown = (event: PointerEvent): void => {
    this.actionPressed = true;
    this.actionButton.classList.add("pressed");
    event.preventDefault();
    const clear = () => this.actionButton.classList.remove("pressed");
    this.actionButton.addEventListener("pointerup", clear, { once: true });
    this.actionButton.addEventListener("pointercancel", clear, { once: true });
  };
}
