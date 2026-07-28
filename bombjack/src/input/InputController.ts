import { Direction, type InputState } from "./types";

const DEAD_ZONE = 0.25;
const MAX_RADIUS_PX = 42;

const KEY_DIRECTIONS: Record<string, Direction> = {
  ArrowUp: Direction.Up,
  ArrowDown: Direction.Down,
  ArrowLeft: Direction.Left,
  ArrowRight: Direction.Right,
  w: Direction.Up,
  s: Direction.Down,
  a: Direction.Left,
  d: Direction.Right,
};

/** Floating virtual joystick + jump button (pointer events, so touch,
 * mouse, and stylus all work) plus a keyboard fallback for development.
 * Structurally identical to bomberman/'s InputController — the joystick
 * still reports the full 4-way direction (used to steer the initials
 * keyboard cursor, §5.1 DESIGN.md) even though gameplay only consumes
 * its left/right component. */
export class InputController {
  private joystickActive = false;
  private joystickPointerId: number | null = null;
  private joystickOrigin = { x: 0, y: 0 };
  private joystickDirection: Direction | null = null;

  private heldKeys: Direction[] = [];
  private jumpEdge = false;

  constructor(
    private readonly joystickBase: HTMLElement,
    private readonly joystickThumb: HTMLElement,
    private readonly jumpButton: HTMLElement,
  ) {
    this.wireJoystick();
    this.wireJumpButton();
    this.wireKeyboard();
  }

  poll(): InputState {
    const direction = this.joystickDirection ?? this.heldKeys[this.heldKeys.length - 1] ?? null;
    const jumpPressed = this.jumpEdge;
    this.jumpEdge = false;
    return { direction, jumpPressed };
  }

  private wireJoystick(): void {
    const start = (e: PointerEvent) => {
      if (this.joystickPointerId !== null) return;
      this.joystickPointerId = e.pointerId;
      this.joystickActive = true;
      const rect = this.joystickBase.getBoundingClientRect();
      this.joystickOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      this.joystickBase.setPointerCapture(e.pointerId);
      move(e);
    };
    const move = (e: PointerEvent) => {
      if (!this.joystickActive || e.pointerId !== this.joystickPointerId) return;
      const dx = e.clientX - this.joystickOrigin.x;
      const dy = e.clientY - this.joystickOrigin.y;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, MAX_RADIUS_PX);
      const angle = Math.atan2(dy, dx);
      const tx = Math.cos(angle) * clamped;
      const ty = Math.sin(angle) * clamped;
      this.joystickThumb.style.transform = `translate(${tx}px, ${ty}px)`;

      const norm = dist / MAX_RADIUS_PX;
      if (norm < DEAD_ZONE) {
        this.joystickDirection = null;
        return;
      }
      this.joystickDirection = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? Direction.Right : Direction.Left) : dy > 0 ? Direction.Down : Direction.Up;
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== this.joystickPointerId) return;
      this.joystickActive = false;
      this.joystickPointerId = null;
      this.joystickDirection = null;
      this.joystickThumb.style.transform = "translate(0, 0)";
    };

    this.joystickBase.addEventListener("pointerdown", start);
    this.joystickBase.addEventListener("pointermove", move);
    this.joystickBase.addEventListener("pointerup", end);
    this.joystickBase.addEventListener("pointercancel", end);
  }

  private wireJumpButton(): void {
    this.jumpButton.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.jumpEdge = true;
    });
  }

  private wireKeyboard(): void {
    window.addEventListener("keydown", (e) => {
      const dir = KEY_DIRECTIONS[e.key];
      if (dir) {
        this.heldKeys = this.heldKeys.filter((d) => d !== dir);
        this.heldKeys.push(dir);
        return;
      }
      if (e.key === " " && !e.repeat) {
        this.jumpEdge = true;
      }
    });
    window.addEventListener("keyup", (e) => {
      const dir = KEY_DIRECTIONS[e.key];
      if (dir) {
        this.heldKeys = this.heldKeys.filter((d) => d !== dir);
      }
    });
  }
}
