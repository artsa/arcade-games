import type { BombSpot } from "../level/level";

/** A collectible bomb (DESIGN.md §4.3). Ordinary bombs score an amount
 * that escalates with how many ordinary bombs have already been
 * collected this run; gold bombs are fixed, worth a flat bonus, and
 * trigger an enemy freeze — GameEngine owns that logic, this class is
 * just position + collected state + the flag that picks which visual/
 * scoring path applies. */
export class Bomb {
  collected = false;
  animElapsedMs = 0;
  readonly x: number;
  readonly y: number;
  readonly gold: boolean;

  constructor(spot: BombSpot) {
    this.x = spot.x;
    this.y = spot.y;
    this.gold = spot.gold;
  }

  clipName(): string {
    return this.gold ? "gold" : "idle";
  }
}
