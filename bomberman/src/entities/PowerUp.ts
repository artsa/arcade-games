import type { GridPos } from "../maze/types";

export enum PowerUpType {
  BombUp = "bomb",
  FireUp = "fire",
  SpeedUp = "speed",
  Jump = "jump",
}

export const POWERUP_DROP_CHANCE = 0.35;
const POWERUP_TYPES = [PowerUpType.BombUp, PowerUpType.FireUp, PowerUpType.SpeedUp, PowerUpType.Jump];

export function randomPowerUpType(random: () => number = Math.random): PowerUpType {
  return POWERUP_TYPES[Math.floor(random() * POWERUP_TYPES.length)]!;
}

export class PowerUp {
  constructor(
    readonly pos: GridPos,
    readonly type: PowerUpType,
  ) {}
}
