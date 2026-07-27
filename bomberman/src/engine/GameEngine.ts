import { Bomb } from "../entities/Bomb";
import { Enemy } from "../entities/Enemy";
import { Explosion } from "../entities/Explosion";
import { Player } from "../entities/Player";
import { POWERUP_DROP_CHANCE, PowerUp, PowerUpType, randomPowerUpType } from "../entities/PowerUp";
import { DIRECTION_DELTA, Direction, type InputState } from "../input/types";
import { generateArena, type Arena } from "../maze/arena";
import { TileType, samePos, type GridPos } from "../maze/types";
import type { ScoreEntry, ScoreRepository } from "../persistence/scoreRepository";
import type { SettingsRepository } from "../persistence/settingsRepository";
import { DIFFICULTY } from "./difficulty";

export type GameState =
  | "title"
  | "nameEntry"
  | "countdown"
  | "playing"
  | "win"
  | "lose"
  | "initials"
  | "leaderboard";

export type GameEvent =
  | { type: "bomb-placed" }
  | { type: "explosion"; tiles: GridPos[] }
  | { type: "wall-broken"; pos: GridPos }
  | { type: "powerup-collected"; powerUpType: PowerUpType }
  | { type: "player-jumped" }
  | { type: "enemy-killed"; pos: GridPos }
  | { type: "player-died" }
  | { type: "round-won" }
  | { type: "round-lost" };

const INITIAL_LETTERS = "_ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export class GameEngine {
  state: GameState = "title";
  paused = false;

  arena: Arena = generateArena();
  player: Player = new Player(this.arena.playerSpawn);
  enemies: Enemy[] = [];
  bombs: Bomb[] = [];
  explosions: Explosion[] = [];
  powerUps: PowerUp[] = [];

  elapsedPlayMs = 0;
  countdownRemainingMs = 0;
  lastClearTimeMs: number | null = null;
  topScores: ScoreEntry[] = [];
  playerName: string | null = null;
  muted = false;

  initialsBuffer: string[] = ["A", "A", "A"];
  initialsCursor = 0;

  private pendingOutcome: "win" | "lose" | null = null;
  private outcomeDelayMs = 0;
  private events: GameEvent[] = [];

  constructor(
    private readonly scoreRepo: ScoreRepository,
    private readonly settingsRepo: SettingsRepository,
    private readonly random: () => number = Math.random,
  ) {}

  async init(): Promise<void> {
    const settings = await this.settingsRepo.getSettings();
    this.playerName = settings.playerName;
    this.muted = settings.muted;
    this.topScores = await this.scoreRepo.getTopScores(5);
  }

  drainEvents(): GameEvent[] {
    const drained = this.events;
    this.events = [];
    return drained;
  }

  // ------------------------------------------------------------- flow ---

  startNewGame(): void {
    if (!this.playerName) {
      this.state = "nameEntry";
      return;
    }
    this.beginCountdown();
  }

  submitName(name: string): void {
    const trimmed = name.trim();
    this.playerName = trimmed.length > 0 ? trimmed : null;
    if (this.playerName) void this.settingsRepo.setPlayerName(this.playerName);
    this.beginCountdown();
  }

  skipNameEntry(): void {
    this.beginCountdown();
  }

  private beginCountdown(): void {
    this.arena = generateArena(this.random);
    this.player = new Player(this.arena.playerSpawn);
    this.enemies = this.arena.enemySpawns
      .slice(0, DIFFICULTY.enemyCount)
      .map((spawn) => new Enemy(spawn));
    this.bombs = [];
    this.explosions = [];
    this.powerUps = [];
    this.elapsedPlayMs = 0;
    this.pendingOutcome = null;
    this.countdownRemainingMs = DIFFICULTY.countdownMs;
    this.state = "countdown";
  }

  restart(): void {
    this.beginCountdown();
  }

  pause(): void {
    if (this.state === "playing") this.paused = true;
  }

  resume(): void {
    this.paused = false;
  }

  quitToTitle(): void {
    this.paused = false;
    this.state = "title";
    void this.refreshTopScores();
  }

  toggleMute(): void {
    this.muted = !this.muted;
    void this.settingsRepo.setMuted(this.muted);
  }

  advanceFromResult(): void {
    if (this.state === "win") {
      this.lastClearTimeMs = this.elapsedPlayMs;
      if (this.qualifiesForLeaderboard(this.elapsedPlayMs)) {
        this.initialsBuffer = this.defaultInitials();
        this.initialsCursor = 0;
        this.state = "initials";
      } else {
        this.state = "leaderboard";
      }
    } else if (this.state === "lose") {
      this.state = "title";
      void this.refreshTopScores();
    }
  }

  cycleInitialLetter(step: 1 | -1): void {
    const current = this.initialsBuffer[this.initialsCursor] ?? "A";
    const idx = INITIAL_LETTERS.indexOf(current);
    const nextIdx = (idx + step + INITIAL_LETTERS.length) % INITIAL_LETTERS.length;
    this.initialsBuffer[this.initialsCursor] = INITIAL_LETTERS[nextIdx]!;
  }

  confirmInitialLetter(): void {
    if (this.initialsCursor < this.initialsBuffer.length - 1) {
      this.initialsCursor += 1;
      return;
    }
    const initials = this.initialsBuffer.join("").replace(/_/g, "A");
    void this.scoreRepo.submitScore({
      initials,
      timeMs: this.lastClearTimeMs ?? this.elapsedPlayMs,
      achievedAt: new Date().toISOString(),
    });
    this.state = "leaderboard";
    void this.refreshTopScores();
  }

  returnToTitle(): void {
    this.state = "title";
  }

  private async refreshTopScores(): Promise<void> {
    this.topScores = await this.scoreRepo.getTopScores(5);
  }

  private qualifiesForLeaderboard(timeMs: number): boolean {
    if (this.topScores.length < 5) return true;
    return this.topScores.some((s) => timeMs < s.timeMs);
  }

  private defaultInitials(): string[] {
    const name = (this.playerName ?? "").toUpperCase().replace(/[^A-Z]/g, "");
    const letters = (name + "___").slice(0, 3).split("");
    return letters.map((c) => (INITIAL_LETTERS.includes(c) ? c : "_"));
  }

  // ------------------------------------------------------------ update ---

  update(dtMs: number, input: InputState): void {
    if (this.state === "countdown") {
      this.countdownRemainingMs -= dtMs;
      if (this.countdownRemainingMs <= 0) {
        this.state = "playing";
        this.elapsedPlayMs = 0;
      }
      return;
    }
    if (this.state === "playing") {
      this.updatePlaying(dtMs, input);
    }
  }

  private updatePlaying(dtMs: number, input: InputState): void {
    if (this.paused) return;

    const worldLive = this.pendingOutcome === null;

    if (worldLive) {
      this.updatePlayerInput(input);
    }
    this.player.mover.update(dtMs);
    this.player.animElapsedMs += dtMs;
    if (this.player.actionTimerMs > 0) {
      this.player.actionTimerMs = Math.max(0, this.player.actionTimerMs - dtMs);
    }

    if (worldLive) {
      for (const enemy of this.enemies) {
        if (enemy.alive) this.updateEnemy(enemy, dtMs);
      }
    }
    for (const enemy of this.enemies) {
      enemy.animElapsedMs += dtMs;
      if (!enemy.alive && enemy.deathTimerMs > 0) {
        enemy.deathTimerMs = Math.max(0, enemy.deathTimerMs - dtMs);
      }
    }
    this.enemies = this.enemies.filter((e) => e.alive || e.deathTimerMs > 0);

    for (const bomb of this.bombs) {
      if (!bomb.exploded) bomb.fuseRemainingMs -= dtMs;
    }
    this.resolveExplosions();

    for (const explosion of this.explosions) {
      explosion.remainingMs -= dtMs;
      this.applyExplosionDamage(explosion);
    }
    this.explosions = this.explosions.filter((e) => !e.expired);

    if (worldLive) {
      this.checkPowerUpPickup();
      this.checkEnemyContact();
      this.checkOutcome();
      this.elapsedPlayMs += dtMs;
    }

    if (this.pendingOutcome) {
      this.outcomeDelayMs -= dtMs;
      if (this.outcomeDelayMs <= 0) {
        const outcome = this.pendingOutcome;
        this.pendingOutcome = null;
        this.state = outcome;
        this.events.push({ type: outcome === "win" ? "round-won" : "round-lost" });
      }
    }
  }

  private updatePlayerInput(input: InputState): void {
    if (!this.player.alive || this.player.actionTimerMs > 0) return;

    if (input.direction) {
      this.player.facing = input.direction;
      if (!this.player.mover.sliding) {
        const delta = DIRECTION_DELTA[input.direction];
        const next: GridPos = {
          col: this.player.pos.col + delta.dcol,
          row: this.player.pos.row + delta.drow,
        };
        if (this.isOpen(next)) {
          this.player.mover.setDuration(this.player.moveDurationMs);
          this.player.mover.moveTo(next);
          this.player.setAnim("walk");
        } else if (this.player.jumpCharges > 0) {
          const landing: GridPos = {
            col: this.player.pos.col + delta.dcol * 2,
            row: this.player.pos.row + delta.drow * 2,
          };
          if (this.isOpen(landing)) {
            this.player.jumpCharges -= 1;
            this.player.mover.setDuration(this.player.moveDurationMs * 1.4);
            this.player.mover.moveTo(landing);
            this.player.setAnim("jump");
            this.player.actionTimerMs = 300;
            this.events.push({ type: "player-jumped" });
          } else {
            this.player.setAnim("idle");
          }
        } else {
          this.player.setAnim("idle");
        }
      }
    } else if (!this.player.mover.sliding) {
      this.player.setAnim("idle");
    }

    if (input.bombPressed) {
      this.tryPlaceBomb();
    }
  }

  private tryPlaceBomb(): void {
    const activeBombCount = this.bombs.filter((b) => !b.exploded).length;
    if (activeBombCount >= this.player.bombCapacity) return;
    const alreadyHere = this.bombs.some((b) => !b.exploded && samePos(b.pos, this.player.pos));
    if (alreadyHere) return;
    this.bombs.push(new Bomb({ ...this.player.pos }, this.player.fireRange));
    this.player.setAnim("shoot");
    this.player.actionTimerMs = 250;
    this.events.push({ type: "bomb-placed" });
  }

  private updateEnemy(enemy: Enemy, dtMs: number): void {
    enemy.mover.update(dtMs);
    if (enemy.mover.sliding) return;

    let direction: Direction | null = enemy.currentDirection;
    if (this.random() < DIFFICULTY.chaseChance) {
      direction = this.chaseDirection(enemy) ?? direction;
    }
    if (!direction || !this.enemyCanMove(enemy, direction) || this.random() < DIFFICULTY.wanderChangeChance) {
      direction = this.randomOpenDirection(enemy) ?? direction;
    }
    if (direction && this.enemyCanMove(enemy, direction)) {
      enemy.currentDirection = direction;
      enemy.facing = direction;
      const delta = DIRECTION_DELTA[direction];
      enemy.mover.moveTo({ col: enemy.pos.col + delta.dcol, row: enemy.pos.row + delta.drow });
    }
  }

  private chaseDirection(enemy: Enemy): Direction | null {
    const dc = this.player.pos.col - enemy.pos.col;
    const dr = this.player.pos.row - enemy.pos.row;
    const candidates: Direction[] =
      Math.abs(dc) >= Math.abs(dr)
        ? [dc >= 0 ? Direction.Right : Direction.Left, dr >= 0 ? Direction.Down : Direction.Up]
        : [dr >= 0 ? Direction.Down : Direction.Up, dc >= 0 ? Direction.Right : Direction.Left];
    return candidates.find((d) => this.enemyCanMove(enemy, d)) ?? null;
  }

  private randomOpenDirection(enemy: Enemy): Direction | null {
    const all = [Direction.Up, Direction.Down, Direction.Left, Direction.Right];
    const open = all.filter((d) => this.enemyCanMove(enemy, d));
    if (open.length === 0) return null;
    return open[Math.floor(this.random() * open.length)]!;
  }

  private enemyCanMove(enemy: Enemy, direction: Direction): boolean {
    const delta = DIRECTION_DELTA[direction];
    return this.isOpen({ col: enemy.pos.col + delta.dcol, row: enemy.pos.row + delta.drow });
  }

  private isOpen(pos: GridPos): boolean {
    return this.arena.grid.isWalkable(pos) && !this.bombs.some((b) => !b.exploded && samePos(b.pos, pos));
  }

  private resolveExplosions(): void {
    const queue = this.bombs.filter((b) => !b.exploded && b.fuseRemainingMs <= 0);
    if (queue.length === 0) return;

    const seen = new Set<Bomb>();
    const allTiles: GridPos[] = [];
    while (queue.length > 0) {
      const bomb = queue.shift()!;
      if (seen.has(bomb)) continue;
      seen.add(bomb);
      bomb.exploded = true;
      const { tiles, chained } = this.computeBlast(bomb.pos, bomb.range);
      allTiles.push(...tiles);
      for (const c of chained) if (!seen.has(c)) queue.push(c);
    }

    this.explosions.push(new Explosion(allTiles));
    this.events.push({ type: "explosion", tiles: allTiles });
    this.bombs = this.bombs.filter((b) => !b.exploded);
  }

  private computeBlast(origin: GridPos, range: number): { tiles: GridPos[]; chained: Bomb[] } {
    const tiles: GridPos[] = [{ ...origin }];
    const chained: Bomb[] = [];
    const dirs = [DIRECTION_DELTA.up, DIRECTION_DELTA.down, DIRECTION_DELTA.left, DIRECTION_DELTA.right];

    for (const d of dirs) {
      for (let step = 1; step <= range; step++) {
        const pos: GridPos = { col: origin.col + d.dcol * step, row: origin.row + d.drow * step };
        if (!this.arena.grid.inBounds(pos)) break;
        const tile = this.arena.grid.tileAt(pos);
        if (tile === TileType.Indestructible) break;

        tiles.push(pos);
        const bombHere = this.bombs.find((b) => !b.exploded && samePos(b.pos, pos));
        if (bombHere) chained.push(bombHere);

        if (tile === TileType.Breakable) {
          this.arena.grid.breakWall(pos);
          this.events.push({ type: "wall-broken", pos });
          if (this.random() < POWERUP_DROP_CHANCE) {
            this.powerUps.push(new PowerUp(pos, randomPowerUpType(this.random)));
          }
          break;
        }
      }
    }
    return { tiles, chained };
  }

  private applyExplosionDamage(explosion: Explosion): void {
    if (this.player.alive && explosion.covers(this.player.pos)) {
      this.player.alive = false;
      this.player.setAnim("dying");
      this.events.push({ type: "player-died" });
    }
    for (const enemy of this.enemies) {
      if (enemy.alive && explosion.covers(enemy.pos)) {
        enemy.alive = false;
        enemy.deathTimerMs = 500;
        enemy.setAnim("dying");
        this.events.push({ type: "enemy-killed", pos: enemy.pos });
      }
    }
  }

  private checkPowerUpPickup(): void {
    if (!this.player.alive) return;
    const idx = this.powerUps.findIndex((p) => samePos(p.pos, this.player.pos));
    if (idx < 0) return;
    const powerUp = this.powerUps[idx]!;
    this.applyPowerUp(powerUp.type);
    this.powerUps.splice(idx, 1);
    this.events.push({ type: "powerup-collected", powerUpType: powerUp.type });
  }

  private applyPowerUp(type: PowerUpType): void {
    switch (type) {
      case PowerUpType.BombUp:
        this.player.addBombUp();
        break;
      case PowerUpType.FireUp:
        this.player.addFireUp();
        break;
      case PowerUpType.SpeedUp:
        this.player.addSpeedUp();
        break;
      case PowerUpType.Jump:
        this.player.addJump();
        break;
    }
  }

  private checkEnemyContact(): void {
    if (!this.player.alive) return;
    for (const enemy of this.enemies) {
      if (enemy.alive && samePos(enemy.pos, this.player.pos)) {
        this.player.alive = false;
        this.player.setAnim("dying");
        this.events.push({ type: "player-died" });
        return;
      }
    }
  }

  private checkOutcome(): void {
    if (this.pendingOutcome) return;
    if (!this.player.alive) {
      this.pendingOutcome = "lose";
      this.outcomeDelayMs = 500;
    } else if (this.enemies.length > 0 && this.enemies.every((e) => !e.alive)) {
      this.pendingOutcome = "win";
      this.outcomeDelayMs = 600;
      this.player.setAnim("extra-move");
    } else if (this.elapsedPlayMs >= DIFFICULTY.timeLimitMs) {
      this.pendingOutcome = "lose";
      this.outcomeDelayMs = 400;
    }
  }
}
