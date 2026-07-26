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

/** Unifies keyboard (dev) and touch joystick/button (primary) input.
 * Movement direction is level-triggered (held = keep moving); the action
 * button is edge-triggered (one push/crush attempt per press), consumed
 * once per press by the engine via consumeActionPress(). */
export class InputController {
  private heldKeys = new Set<Direction>();
  private joystickDirection: Direction | null = null;
  private actionPressed = false;

  private joystickPointerId: number | null = null;
  private joystickCenter = { x: 0, y: 0 };
  private readonly deadZoneRatio = 0.28;

  constructor(
    private readonly joystickBase: HTMLElement,
    private readonly joystickThumb: HTMLElement,
    private readonly actionButton: HTMLElement,
  ) {
    window.addEventListener("keydown", this.onKeyDown);
    window.addEventListener("keyup", this.onKeyUp);

    this.joystickBase.addEventListener("pointerdown", this.onJoystickPointerDown);
    window.addEventListener("pointermove", this.onJoystickPointerMove);
    window.addEventListener("pointerup", this.onJoystickPointerUp);
    window.addEventListener("pointercancel", this.onJoystickPointerUp);

    this.actionButton.addEventListener("pointerdown", this.onActionPointerDown);
  }

  getDirection(): Direction | null {
    return this.joystickDirection ?? this.lastHeldKeyDirection();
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
    window.removeEventListener("pointermove", this.onJoystickPointerMove);
    window.removeEventListener("pointerup", this.onJoystickPointerUp);
    window.removeEventListener("pointercancel", this.onJoystickPointerUp);
  }

  private lastHeldKeyDirection(): Direction | null {
    if (this.heldKeys.size === 0) return null;
    // Set preserves insertion order — most recently pressed wins, matching
    // "last pressed direction wins" from DESIGN.md §3.1.
    let last: Direction | null = null;
    for (const dir of this.heldKeys) last = dir;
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

  private readonly onJoystickPointerDown = (event: PointerEvent): void => {
    if (this.joystickPointerId !== null) return;
    this.joystickPointerId = event.pointerId;
    const rect = this.joystickBase.getBoundingClientRect();
    this.joystickCenter = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    this.updateJoystickFromPoint(event.clientX, event.clientY, rect.width / 2);
    event.preventDefault();
  };

  private readonly onJoystickPointerMove = (event: PointerEvent): void => {
    if (event.pointerId !== this.joystickPointerId) return;
    const rect = this.joystickBase.getBoundingClientRect();
    this.updateJoystickFromPoint(event.clientX, event.clientY, rect.width / 2);
    event.preventDefault();
  };

  private readonly onJoystickPointerUp = (event: PointerEvent): void => {
    if (event.pointerId !== this.joystickPointerId) return;
    this.joystickPointerId = null;
    this.joystickDirection = null;
    this.joystickThumb.style.transform = "translate(-50%, -50%)";
  };

  private updateJoystickFromPoint(clientX: number, clientY: number, radius: number): void {
    const dx = clientX - this.joystickCenter.x;
    const dy = clientY - this.joystickCenter.y;
    const distance = Math.hypot(dx, dy);
    const clamped = Math.min(distance, radius);
    const angle = Math.atan2(dy, dx);
    const thumbX = Math.cos(angle) * clamped;
    const thumbY = Math.sin(angle) * clamped;
    this.joystickThumb.style.transform =
      `translate(calc(-50% + ${thumbX}px), calc(-50% + ${thumbY}px))`;

    if (distance < radius * this.deadZoneRatio) {
      this.joystickDirection = null;
      return;
    }
    this.joystickDirection = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up");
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
