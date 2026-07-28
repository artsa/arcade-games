import type { CarrotSpot } from "../level/level";

/** A collectible carrot. Ordinary carrots score an amount that escalates
 * with how many ordinary carrots have already been collected this run;
 * golden carrots are fixed, worth a flat bonus, and stun every robot on
 * screen — GameEngine owns that logic, this class is just position +
 * collected state + the flag that picks which visual/scoring path
 * applies. */
export class Carrot {
  collected = false;
  animElapsedMs = 0;
  readonly x: number;
  readonly y: number;
  readonly gold: boolean;

  constructor(spot: CarrotSpot) {
    this.x = spot.x;
    this.y = spot.y;
    this.gold = spot.gold;
  }

  clipName(): string {
    return this.gold ? "gold" : "idle";
  }
}
