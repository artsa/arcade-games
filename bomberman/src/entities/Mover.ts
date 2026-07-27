import type { GridPos } from "../maze/types";

function easeOutQuad(t: number): number {
  return 1 - (1 - t) * (1 - t);
}

/** Shared tile-to-tile smooth-slide helper: `pos` is the authoritative
 * logical tile (used for all collision/game-rule checks); `visualPos()`
 * interpolates from the previous tile for rendering, so movement reads
 * as a slide rather than an instant teleport. */
export class Mover {
  pos: GridPos;
  private from: GridPos;
  private elapsedMs = 0;
  private durationMs: number;

  constructor(start: GridPos, durationMs: number) {
    this.pos = { ...start };
    this.from = { ...start };
    this.durationMs = durationMs;
    this.elapsedMs = durationMs; // start settled, not mid-slide
  }

  get sliding(): boolean {
    return this.elapsedMs < this.durationMs;
  }

  setDuration(durationMs: number): void {
    this.durationMs = durationMs;
  }

  moveTo(target: GridPos): void {
    this.from = this.visualPos();
    this.pos = { ...target };
    this.elapsedMs = 0;
  }

  update(dtMs: number): void {
    if (this.elapsedMs < this.durationMs) {
      this.elapsedMs = Math.min(this.durationMs, this.elapsedMs + dtMs);
    }
  }

  visualPos(): GridPos {
    const t = this.durationMs === 0 ? 1 : easeOutQuad(this.elapsedMs / this.durationMs);
    return {
      col: this.from.col + (this.pos.col - this.from.col) * t,
      row: this.from.row + (this.pos.row - this.from.row) * t,
    };
  }
}
