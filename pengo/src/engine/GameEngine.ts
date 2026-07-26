import { DIRECTION_VECTORS, type Direction } from "../input/types";
import type { InputController } from "../input/InputController";
import { Grid, type Block } from "../maze/Grid";
import { loadRoundMap } from "../maze/mapLoader";
import { Pengo } from "../entities/Pengo";
import { Enemy } from "../entities/Enemy";
import { Mover } from "../entities/Mover";
import { AudioManager } from "../audio/AudioManager";
import type { ScoreRepository, ScoreEntry } from "../persistence/scoreRepository";
import { difficultyForRound } from "./difficulty";
import {
  DIAMOND_BONUS_NO_WALL,
  DIAMOND_BONUS_WITH_WALL,
  EGG_CRUSH_POINTS,
  EXTRA_LIFE_SCORE_INTERVAL,
  STUNNED_WALKOVER_POINTS,
  multiKillPoints,
  timeBonusFor,
} from "./scoring";

export type EngineState =
  | "title"
  | "loading"
  | "curtain"
  | "hatching"
  | "fanfare"
  | "playing"
  | "paused"
  | "roundClear"
  | "intermission"
  | "gameOver";

export type DeathEffectKind = "pengo" | "snobee" | "blob" | "egg";

export interface DeathEffect {
  kind: DeathEffectKind;
  x: number;
  y: number;
  elapsedMs: number;
  durationMs: number;
}

export interface ScorePopup {
  x: number;
  y: number;
  text: string;
  elapsedMs: number;
}

export interface RoundClearBreakdown {
  round: number;
  killPoints: number;
  eggPoints: number;
  diamondBonus: number;
  timeBonus: number;
  total: number;
}

export interface GameOverInfo {
  finalScore: number;
  roundReached: number;
  topScores: ScoreEntry[];
}

export interface BlockSlideAnim {
  kind: Block["kind"];
  hasEgg: boolean;
  mover: Mover;
}

export type EngineEvent =
  | { type: "stateChanged"; state: EngineState }
  | { type: "lifeLost"; livesRemaining: number }
  | { type: "extraLife" }
  | { type: "diamondBonus"; points: number }
  | { type: "roundClear"; breakdown: RoundClearBreakdown }
  | { type: "gameOver"; info: GameOverInfo };

const STARTING_LIVES = 3;
const WALL_VIBRATION_VISUAL_MS = 400;
const ENEMY_STUN_MS = 3000;
const DIAMOND_STUN_MS = 3500;
const BLOB_FORCE_TRANSFORM_MS = 120_000;
const LONE_SURVIVOR_BLOB_DELAY_MS = 12_000;
const EGG_HATCH_REPLACEMENT_DELAY_MS = 2000;
const ROUND_CLEAR_BANNER_MS = 2600;
const INTERMISSION_MS = 3200;
const BLOCK_SLIDE_STEP_MS = 90;

// Round-start sequence (DESIGN.md §3.8): curtain reveal -> egg-hatch
// blink -> fanfare -> playing. Durations are deliberately short but
// visible; the round-elapsed clock only starts at the end of `fanfare`.
export const CURTAIN_DURATION_MS = 1400;
export const HATCH_INTRO_DURATION_MS = 1300;
export const FANFARE_DURATION_MS = 1800;

const PENGO_DEATH_ANIM_MS = 700;
const ENEMY_DEATH_ANIM_MS = 450;
const EGG_DEATH_ANIM_MS = 400;
export const SCORE_POPUP_LIFETIME_MS = 900;

interface PendingHatch {
  x: number;
  y: number;
  remainingMs: number;
}

interface PendingSquash {
  enemies: Enemy[];
  x: number;
  y: number;
  remainingMs: number;
}

/** Chebyshev-distance radius within which a Sno-Bee always homes toward
 * Pengo, regardless of the per-round chase probability (DESIGN.md §3.4). */
const HOMING_RADIUS = 2;
const ROUND_CLEAR_DELAY_AFTER_CLEAR_MS = 1000;

export class GameEngine {
  state: EngineState = "title";
  score = 0;
  lives = STARTING_LIVES;
  round = 1;
  grid!: Grid;
  pengo!: Pengo;
  enemies: Enemy[] = [];
  activeSlides: BlockSlideAnim[] = [];
  wallVibration: { edge: Direction; untilMs: number } | null = null;

  roundElapsedMs = 0;
  roundClearBreakdown: RoundClearBreakdown | null = null;
  gameOverInfo: GameOverInfo | null = null;
  deathEffects: DeathEffect[] = [];
  scorePopups: ScorePopup[] = [];
  /** 0 (nothing revealed) to 1 (fully revealed) during `curtain`; stays at
   * 1 for every other state — the renderer maps this to "how many rows
   * from the top are revealed" (DESIGN.md §3.8). */
  curtainProgress = 1;

  private totalElapsedMs = 0;
  private nextExtraLifeThreshold = EXTRA_LIFE_SCORE_INTERVAL;
  private diamondBonusAwardedThisRound = false;
  private blobForceTransformTriggered = false;
  private roundKillPoints = 0;
  private roundEggPoints = 0;
  private roundDiamondBonus = 0;
  private pendingHatches: PendingHatch[] = [];
  private pendingSquashes: PendingSquash[] = [];
  /** Non-null once every enemy/egg condition for clearing the round is
   * met — ticks down 1s (DESIGN.md §3.4) before the roundClear banner
   * actually shows, so the last kill's animation has time to land. */
  private roundClearDelayMs: number | null = null;
  private roundClearTimerMs = 0;
  private intermissionTimerMs = 0;
  private curtainTimerMs = 0;
  private hatchIntroTimerMs = 0;
  private fanfareTimerMs = 0;
  private roundStartPosition = { x: 0, y: 0 };
  private pengoRespawnPending: { remainingMs: number; toGameOver: boolean } | null = null;

  constructor(
    private readonly input: InputController,
    private readonly audio: AudioManager,
    private readonly scores: ScoreRepository,
    private readonly onEvent: (event: EngineEvent) => void,
  ) {}

  private emit(event: EngineEvent): void {
    this.onEvent(event);
  }

  private setState(state: EngineState): void {
    this.state = state;
    this.emit({ type: "stateChanged", state });
  }

  startNewGame(): void {
    this.score = 0;
    this.lives = STARTING_LIVES;
    this.round = 1;
    this.nextExtraLifeThreshold = EXTRA_LIFE_SCORE_INTERVAL;
    this.goToRound(1);
  }

  pause(): void {
    if (this.state === "playing") this.setState("paused");
  }

  resume(): void {
    if (this.state === "paused") this.setState("playing");
  }

  restartRound(): void {
    this.goToRound(this.round);
  }

  quitToTitle(): void {
    this.setState("title");
  }

  private goToRound(round: number): void {
    this.round = round;
    this.setState("loading");
    void loadRoundMap(round).then((map) => {
      this.grid = new Grid(map);
      this.roundStartPosition = { x: map.playerStart.x, y: map.playerStart.y };
      this.pengo = new Pengo(map.playerStart.x, map.playerStart.y);
      this.enemies = [];
      this.activeSlides = [];
      this.deathEffects = [];
      this.scorePopups = [];
      this.wallVibration = null;
      this.pengoRespawnPending = null;
      this.roundElapsedMs = 0;
      this.diamondBonusAwardedThisRound = false;
      this.blobForceTransformTriggered = false;
      this.roundKillPoints = 0;
      this.roundEggPoints = 0;
      this.roundDiamondBonus = 0;
      this.pendingHatches = [];
      this.pendingSquashes = [];
      this.roundClearDelayMs = null;

      // Round-start sequence (DESIGN.md §3.8): curtain -> hatching ->
      // fanfare -> playing. Immediate-hatch eggs spawn at the end of
      // `hatching`, not here.
      this.curtainProgress = 0;
      this.curtainTimerMs = CURTAIN_DURATION_MS;
      this.audio.play("level_start_music");
      this.setState("curtain");
    });
  }

  /** Spawns every egg flagged `hatchesImmediately` as an active Sno-Bee —
   * called once, at the end of the `hatching` round-start phase. */
  private hatchImmediateEggs(): void {
    const difficulty = difficultyForRound(this.round);
    for (const { x, y, block } of this.grid.latentEggPositions()) {
      if (!block.egg?.hatchesImmediately) continue;
      if (this.aliveSnoBeeCount() >= difficulty.maxActiveSnoBees) continue;
      this.grid.removeBlock(x, y);
      this.spawnSnoBee(x, y);
    }
  }

  private aliveSnoBeeCount(): number {
    return this.enemies.filter((e) => e.alive && e.kind === "snobee").length;
  }

  private spawnSnoBee(x: number, y: number): void {
    const difficulty = difficultyForRound(this.round);
    const stepMs = 1000 / difficulty.snoBeeSpeed;
    const enemy = new Enemy("snobee", x, y, "down", stepMs);
    this.enemies.push(enemy);
  }

  update(dtMs: number): void {
    this.totalElapsedMs += dtMs;

    switch (this.state) {
      case "curtain":
        // Fully frozen — only the reveal-wipe timer advances (§3.8).
        this.input.consumeActionPress();
        this.curtainTimerMs -= dtMs;
        this.curtainProgress = 1 - Math.max(0, this.curtainTimerMs) / CURTAIN_DURATION_MS;
        if (this.curtainTimerMs <= 0) {
          this.curtainProgress = 1;
          this.hatchIntroTimerMs = HATCH_INTRO_DURATION_MS;
          this.setState("hatching");
        }
        break;
      case "hatching":
        // Player can move (but not push) while eggs blink (§3.8).
        this.updateHatchingMovementOnly(dtMs);
        this.hatchIntroTimerMs -= dtMs;
        if (this.hatchIntroTimerMs <= 0) {
          this.hatchImmediateEggs();
          this.fanfareTimerMs = FANFARE_DURATION_MS;
          this.audio.play("round_start_fanfare");
          this.setState("fanfare");
        }
        break;
      case "fanfare":
        // Fully frozen — the traditional arcade "get ready" beat (§3.8).
        this.input.consumeActionPress();
        this.fanfareTimerMs -= dtMs;
        if (this.fanfareTimerMs <= 0) {
          this.roundElapsedMs = 0;
          this.setState("playing");
        }
        break;
      case "playing":
        this.updatePlaying(dtMs);
        break;
      case "roundClear":
        this.roundClearTimerMs -= dtMs;
        if (this.roundClearTimerMs <= 0) {
          if (this.round % 2 === 0) {
            this.intermissionTimerMs = INTERMISSION_MS;
            this.setState("intermission");
          } else {
            this.goToRound(this.round + 1);
          }
        }
        break;
      case "intermission":
        this.intermissionTimerMs -= dtMs;
        if (this.intermissionTimerMs <= 0) this.goToRound(this.round + 1);
        break;
      default:
        break;
    }
  }

  private updateHatchingMovementOnly(dtMs: number): void {
    this.pengo.update(dtMs);
    const dir = this.input.getDirection();
    if (dir && !this.pengo.mover.isMoving) this.attemptPengoMove(dir);
    this.input.consumeActionPress();
  }

  private updatePlaying(dtMs: number): void {
    this.roundElapsedMs += dtMs;

    this.pengo.update(dtMs);
    this.handlePlayerInput();
    this.updatePengoRespawn(dtMs);

    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      enemy.update(dtMs);
    }
    for (const enemy of this.enemies) {
      if (enemy.alive) this.updateEnemyAi(enemy, dtMs);
    }

    for (const slide of this.activeSlides) slide.mover.update(dtMs);
    this.activeSlides = this.activeSlides.filter((s) => s.mover.isMoving);

    for (const effect of this.deathEffects) effect.elapsedMs += dtMs;
    this.deathEffects = this.deathEffects.filter((e) => e.elapsedMs < e.durationMs);

    for (const popup of this.scorePopups) popup.elapsedMs += dtMs;
    this.scorePopups = this.scorePopups.filter((p) => p.elapsedMs < SCORE_POPUP_LIFETIME_MS);

    this.processPendingHatches(dtMs);
    this.processPendingSquashes(dtMs);
    this.checkPlayerEnemyCollisions();
    this.checkBlobForceTransform();

    if (this.wallVibration && this.totalElapsedMs > this.wallVibration.untilMs) {
      this.wallVibration = null;
    }

    this.checkRoundClear(dtMs);
  }

  private updatePengoRespawn(dtMs: number): void {
    if (!this.pengoRespawnPending) return;
    this.pengoRespawnPending.remainingMs -= dtMs;
    if (this.pengoRespawnPending.remainingMs > 0) return;

    const { toGameOver } = this.pengoRespawnPending;
    this.pengoRespawnPending = null;
    if (toGameOver) {
      void this.endGame();
    } else {
      this.pengo.respawn(this.roundStartPosition.x, this.roundStartPosition.y);
    }
  }

  // ---- Player ----

  private handlePlayerInput(): void {
    if (!this.pengo.alive) return;

    const dir = this.input.getDirection();
    if (dir && !this.pengo.mover.isMoving) {
      this.attemptPengoMove(dir);
    }

    if (this.input.consumeActionPress() && !this.pengo.mover.isMoving) {
      this.performPush(this.pengo.mover.facing);
    }
  }

  private attemptPengoMove(dir: Direction): void {
    const { dx, dy } = DIRECTION_VECTORS[dir];
    const nx = this.pengo.x + dx;
    const ny = this.pengo.y + dy;
    this.pengo.mover.facing = dir;

    if (this.grid.isWall(nx, ny) || !this.grid.isFloor(nx, ny)) return;

    const enemy = this.aliveEnemyAt(nx, ny);
    if (enemy) {
      if (enemy.isStunned) {
        this.destroyEnemy(enemy);
        this.roundKillPoints += STUNNED_WALKOVER_POINTS;
        this.addScore(STUNNED_WALKOVER_POINTS);
        this.addScorePopup(nx, ny, STUNNED_WALKOVER_POINTS);
        this.audio.play("enemy_destroyed");
        this.reconcileLoneSurvivor(1);
        this.pengo.mover.beginStep(dir);
      } else {
        this.loseLife();
      }
      return;
    }

    this.pengo.mover.beginStep(dir);
    this.audio.play("move_step");
  }

  private performPush(dir: Direction): void {
    const { dx, dy } = DIRECTION_VECTORS[dir];
    const fx = this.pengo.x + dx;
    const fy = this.pengo.y + dy;

    if (this.grid.isWall(fx, fy)) {
      this.triggerWallStun(dir);
      return;
    }

    const block = this.grid.blockAt(fx, fy);
    if (!block) return;

    let cx = fx;
    let cy = fy;
    let steps = 0;
    // Enemies caught in the slide path are carried along with the block
    // (visually riding it) rather than destroyed on contact — they're
    // only squashed once the block reaches its final resting tile
    // (DESIGN.md §3.2), each recording how many steps remained for it at
    // pickup so its own ride animation matches the block's speed.
    const carried: { enemy: Enemy; pickupStep: number }[] = [];

    while (true) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (this.grid.isWall(nx, ny)) break;
      if (this.grid.blockAt(nx, ny)) break;
      const enemy = this.aliveEnemyAt(nx, ny);
      if (enemy) {
        enemy.beingCrushed = true;
        carried.push({ enemy, pickupStep: steps });
      }
      cx = nx;
      cy = ny;
      steps++;
    }

    if (steps === 0) {
      if (block.kind === "ice") this.crushIce(fx, fy);
      return;
    }

    const hasEgg = block.egg != null;
    this.grid.moveBlock(fx, fy, cx, cy);
    const mover = new Mover(fx, fy, dir, BLOCK_SLIDE_STEP_MS);
    const totalDurationMs = steps * BLOCK_SLIDE_STEP_MS;
    mover.slideTo(cx, cy, dir, totalDurationMs);
    this.activeSlides.push({ kind: block.kind, hasEgg, mover });

    if (carried.length > 0) {
      for (const { enemy, pickupStep } of carried) {
        const remainingSteps = steps - pickupStep;
        enemy.mover.slideTo(cx, cy, dir, remainingSteps * BLOCK_SLIDE_STEP_MS);
      }
      this.pendingSquashes.push({
        enemies: carried.map((c) => c.enemy),
        x: cx,
        y: cy,
        remainingMs: totalDurationMs,
      });
    }
    this.audio.play("push_block");

    this.checkDiamondLineBonus();
  }

  private processPendingSquashes(dtMs: number): void {
    for (let i = this.pendingSquashes.length - 1; i >= 0; i--) {
      const pending = this.pendingSquashes[i]!;
      pending.remainingMs -= dtMs;
      if (pending.remainingMs > 0) continue;

      const squashed = pending.enemies.filter((e) => e.alive);
      for (const enemy of squashed) this.destroyEnemy(enemy);
      if (squashed.length > 0) {
        const points = multiKillPoints(squashed.length);
        this.roundKillPoints += points;
        this.addScore(points);
        this.addScorePopup(pending.x, pending.y, points);
        this.audio.play("enemy_destroyed");
        this.reconcileLoneSurvivor(squashed.length);
      }
      this.pendingSquashes.splice(i, 1);
    }
  }

  private crushIce(x: number, y: number): void {
    const block = this.grid.blockAt(x, y);
    const hadEgg = block?.egg != null;
    this.grid.removeBlock(x, y);
    if (hadEgg) {
      this.roundEggPoints += EGG_CRUSH_POINTS;
      this.addScore(EGG_CRUSH_POINTS);
      this.addScorePopup(x, y, EGG_CRUSH_POINTS);
      this.deathEffects.push({ kind: "egg", x, y, elapsedMs: 0, durationMs: EGG_DEATH_ANIM_MS });
    }
    this.audio.play("crush_block");
    this.checkDiamondLineBonus();
  }

  private triggerWallStun(edge: Direction): void {
    this.wallVibration = { edge, untilMs: this.totalElapsedMs + WALL_VIBRATION_VISUAL_MS };
    this.audio.play("wall_stun");
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const onEdge =
        (edge === "up" && enemy.y === 0) ||
        (edge === "down" && enemy.y === this.grid.rows - 1) ||
        (edge === "left" && enemy.x === 0) ||
        (edge === "right" && enemy.x === this.grid.cols - 1);
      if (onEdge) enemy.stun(ENEMY_STUN_MS);
    }
  }

  private loseLife(): void {
    this.lives -= 1;
    this.emit({ type: "lifeLost", livesRemaining: this.lives });
    this.audio.play("life_lost");
    this.deathEffects.push({
      kind: "pengo",
      x: this.pengo.x,
      y: this.pengo.y,
      elapsedMs: 0,
      durationMs: PENGO_DEATH_ANIM_MS,
    });
    this.pengo.alive = false;
    this.pengoRespawnPending = { remainingMs: PENGO_DEATH_ANIM_MS, toGameOver: this.lives <= 0 };
  }

  private async endGame(): Promise<void> {
    const entry: ScoreEntry = {
      score: this.score,
      roundReached: this.round,
      achievedAt: new Date().toISOString(),
    };
    await this.scores.submitScore(entry);
    const topScores = await this.scores.getTopScores(5);
    this.gameOverInfo = { finalScore: this.score, roundReached: this.round, topScores };
    this.setState("gameOver");
    this.emit({ type: "gameOver", info: this.gameOverInfo });
    this.audio.play("game_over");
  }

  private addScore(points: number): void {
    if (points <= 0) return;
    this.score += points;
    // Repeatable — awards again every further 30,000 points (DESIGN.md
    // §3.6), looped in case one jump crosses more than one multiple.
    while (this.score >= this.nextExtraLifeThreshold) {
      this.lives += 1;
      this.audio.play("extra_life");
      this.emit({ type: "extraLife" });
      this.nextExtraLifeThreshold += EXTRA_LIFE_SCORE_INTERVAL;
    }
  }

  // ---- Enemies ----

  private aliveEnemyAt(x: number, y: number): Enemy | null {
    return this.enemies.find((e) => e.alive && !e.beingCrushed && e.x === x && e.y === y) ?? null;
  }

  private destroyEnemy(enemy: Enemy): void {
    enemy.alive = false;
    this.deathEffects.push({
      kind: enemy.kind,
      x: enemy.x,
      y: enemy.y,
      elapsedMs: 0,
      durationMs: ENEMY_DEATH_ANIM_MS,
    });
    if (enemy.kind === "snobee") this.scheduleReplacementHatch();
  }

  private addScorePopup(x: number, y: number, points: number): void {
    if (points <= 0) return;
    this.scorePopups.push({ x, y, text: `+${points}`, elapsedMs: 0 });
  }

  private reconcileLoneSurvivor(justKilledCount: number): void {
    const aliveSnoBees = this.enemies.filter((e) => e.alive && e.kind === "snobee");
    if (aliveSnoBees.length !== 1) {
      for (const e of aliveSnoBees) e.blobConversionMs = null;
      return;
    }
    const survivor = aliveSnoBees[0]!;
    if (justKilledCount > 1) {
      this.transformToBlob(survivor);
    } else if (survivor.blobConversionMs === null) {
      survivor.blobConversionMs = LONE_SURVIVOR_BLOB_DELAY_MS;
    }
  }

  private checkBlobForceTransform(): void {
    if (this.blobForceTransformTriggered) return;
    if (this.roundElapsedMs < BLOB_FORCE_TRANSFORM_MS) return;
    this.blobForceTransformTriggered = true;
    for (const enemy of this.enemies) {
      if (enemy.alive && enemy.kind === "snobee") this.transformToBlob(enemy);
    }
  }

  private transformToBlob(enemy: Enemy): void {
    enemy.kind = "blob";
    enemy.blobConversionMs = null;
    enemy.blobReachedWall = false;
    enemy.blobTargetWall = this.nearestWallDirection(enemy.x, enemy.y);
    const difficulty = difficultyForRound(this.round);
    enemy.mover.setStepDuration(1000 / difficulty.blobSpeed);
  }

  private nearestWallDirection(x: number, y: number): Direction {
    const distances: Array<[Direction, number]> = [
      ["up", y + 1],
      ["down", this.grid.rows - y],
      ["left", x + 1],
      ["right", this.grid.cols - x],
    ];
    distances.sort((a, b) => a[1] - b[1]);
    return distances[0]![0];
  }

  private updateEnemyAi(enemy: Enemy, _dtMs: number): void {
    if (enemy.isStunned) return;
    if (enemy.blobConversionMs !== null && enemy.blobConversionMs <= 0) {
      this.transformToBlob(enemy);
      return;
    }
    if (enemy.mover.isMoving) return;

    if (enemy.kind === "blob") {
      this.updateBlobAi(enemy);
      return;
    }
    this.updateSnoBeeAi(enemy);
  }

  private updateSnoBeeAi(enemy: Enemy): void {
    if (enemy.decisionCooldownMs > 0) return;
    enemy.decisionCooldownMs = 250 + Math.random() * 350;

    const difficulty = difficultyForRound(this.round);
    // Within HOMING_RADIUS, a Sno-Bee always homes toward Pengo regardless
    // of the round's chase probability, until it drifts back out past that
    // radius (DESIGN.md §3.4) — layered on top of, not replacing, the
    // existing per-round random chase chance.
    const chebyshevDistance = Math.max(Math.abs(this.pengo.x - enemy.x), Math.abs(this.pengo.y - enemy.y));
    const isHoming = chebyshevDistance <= HOMING_RADIUS;
    const wantsToChase = isHoming || Math.random() < difficulty.aggressiveCrushChance;
    const candidateDirs: Direction[] = wantsToChase
      ? this.directionsTowardPengo(enemy)
      : this.shuffledDirections();

    for (const dir of candidateDirs) {
      const { dx, dy } = DIRECTION_VECTORS[dir];
      const nx = enemy.x + dx;
      const ny = enemy.y + dy;
      if (this.grid.isWall(nx, ny)) continue;
      if (this.aliveEnemyAt(nx, ny)) continue;
      if (nx === this.pengo.x && ny === this.pengo.y) continue;

      const block = this.grid.blockAt(nx, ny);
      if (block) {
        if (wantsToChase && block.kind === "ice" && enemy.crushCooldownMs <= 0) {
          this.grid.removeBlock(nx, ny);
          enemy.crushCooldownMs = 4000;
        }
        continue;
      }
      enemy.mover.beginStep(dir);
      return;
    }
  }

  private directionsTowardPengo(enemy: Enemy): Direction[] {
    const dx = this.pengo.x - enemy.x;
    const dy = this.pengo.y - enemy.y;
    const primary: Direction[] = [];
    if (Math.abs(dx) >= Math.abs(dy)) {
      primary.push(dx > 0 ? "right" : "left");
      primary.push(dy > 0 ? "down" : "up");
    } else {
      primary.push(dy > 0 ? "down" : "up");
      primary.push(dx > 0 ? "right" : "left");
    }
    const rest = this.shuffledDirections().filter((d) => !primary.includes(d));
    return [...primary, ...rest];
  }

  private shuffledDirections(): Direction[] {
    const dirs: Direction[] = ["up", "down", "left", "right"];
    for (let i = dirs.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [dirs[i], dirs[j]] = [dirs[j]!, dirs[i]!];
    }
    return dirs;
  }

  private updateBlobAi(enemy: Enemy): void {
    let dir: Direction;
    if (!enemy.blobReachedWall) {
      dir = enemy.blobTargetWall!;
      const { dx, dy } = DIRECTION_VECTORS[dir];
      const nx = enemy.x + dx;
      const ny = enemy.y + dy;
      if (this.grid.isWall(nx, ny)) {
        enemy.blobReachedWall = true;
        return;
      }
      const block = this.grid.blockAt(nx, ny);
      if (block) {
        if (block.kind === "ice") this.grid.removeBlock(nx, ny);
        else {
          // Blocked by an immovable diamond — bail out to corner-seeking
          // rather than getting stuck forever.
          enemy.blobReachedWall = true;
          return;
        }
      }
      enemy.mover.beginStep(dir);
      return;
    }

    const alongWall = enemy.blobTargetWall === "up" || enemy.blobTargetWall === "down";
    if (alongWall) {
      dir = enemy.x < this.grid.cols / 2 ? "left" : "right";
    } else {
      dir = enemy.y < this.grid.rows / 2 ? "up" : "down";
    }
    const { dx, dy } = DIRECTION_VECTORS[dir];
    const nx = enemy.x + dx;
    const ny = enemy.y + dy;
    if (this.grid.isWall(nx, ny)) {
      this.destroyEnemy(enemy);
      return;
    }
    const block = this.grid.blockAt(nx, ny);
    if (block) {
      if (block.kind === "ice") this.grid.removeBlock(nx, ny);
      else {
        this.destroyEnemy(enemy);
        return;
      }
    }
    enemy.mover.beginStep(dir);
  }

  // ---- Eggs ----

  private processPendingHatches(dtMs: number): void {
    const difficulty = difficultyForRound(this.round);
    for (let i = this.pendingHatches.length - 1; i >= 0; i--) {
      const pending = this.pendingHatches[i]!;
      pending.remainingMs -= dtMs;
      if (pending.remainingMs > 0) continue;

      const block = this.grid.blockAt(pending.x, pending.y);
      if (!block?.egg) {
        this.pendingHatches.splice(i, 1);
        continue;
      }
      if (this.aliveSnoBeeCount() >= difficulty.maxActiveSnoBees) {
        pending.remainingMs = 500;
        continue;
      }
      this.grid.removeBlock(pending.x, pending.y);
      this.spawnSnoBee(pending.x, pending.y);
      this.audio.play("egg_hatch");
      this.pendingHatches.splice(i, 1);
    }
  }

  private scheduleReplacementHatch(): void {
    const latent = this.grid.latentEggPositions().filter(
      (e) => !this.pendingHatches.some((p) => p.x === e.x && p.y === e.y),
    );
    if (latent.length === 0) return;
    const pick = latent[Math.floor(Math.random() * latent.length)]!;
    this.pendingHatches.push({ x: pick.x, y: pick.y, remainingMs: EGG_HATCH_REPLACEMENT_DELAY_MS });
  }

  // ---- Diamonds ----

  private checkDiamondLineBonus(): void {
    if (this.diamondBonusAwardedThisRound) return;
    const positions = this.grid.diamondPositions();
    if (positions.length !== 3) return;

    const sameRow = positions.every((p) => p.y === positions[0]!.y);
    const sameCol = positions.every((p) => p.x === positions[0]!.x);
    let aligned = false;
    if (sameRow) {
      const xs = positions.map((p) => p.x).sort((a, b) => a - b);
      aligned = xs[1] === xs[0]! + 1 && xs[2] === xs[1]! + 1;
    } else if (sameCol) {
      const ys = positions.map((p) => p.y).sort((a, b) => a - b);
      aligned = ys[1] === ys[0]! + 1 && ys[2] === ys[1]! + 1;
    }
    if (!aligned) return;

    this.diamondBonusAwardedThisRound = true;
    const touchesWall = positions.some(
      (p) => p.x === 0 || p.x === this.grid.cols - 1 || p.y === 0 || p.y === this.grid.rows - 1,
    );
    const points = touchesWall ? DIAMOND_BONUS_WITH_WALL : DIAMOND_BONUS_NO_WALL;
    this.roundDiamondBonus = points;
    this.addScore(points);
    const sorted = [...positions].sort((a, b) => (sameRow ? a.x - b.x : a.y - b.y));
    const middle = sorted[1]!;
    this.addScorePopup(middle.x, middle.y, points);
    for (const enemy of this.enemies) {
      if (enemy.alive) enemy.stun(DIAMOND_STUN_MS);
    }
    this.audio.play("diamond_bonus");
    this.emit({ type: "diamondBonus", points });
  }

  // ---- Collisions & round lifecycle ----

  private checkPlayerEnemyCollisions(): void {
    if (!this.pengo.alive || this.pengo.invulnerableMs > 0) return;
    const enemy = this.aliveEnemyAt(this.pengo.x, this.pengo.y);
    if (!enemy) return;
    if (enemy.isStunned) {
      this.destroyEnemy(enemy);
      this.roundKillPoints += STUNNED_WALKOVER_POINTS;
      this.addScore(STUNNED_WALKOVER_POINTS);
      this.addScorePopup(this.pengo.x, this.pengo.y, STUNNED_WALKOVER_POINTS);
      this.audio.play("enemy_destroyed");
      this.reconcileLoneSurvivor(1);
    } else {
      this.loseLife();
    }
  }

  private checkRoundClear(dtMs: number): void {
    const anyAliveEnemy = this.enemies.some((e) => e.alive);
    const anyLatentEgg = this.grid.latentEggPositions().length > 0;
    // Also hold the round open until every squash/hatch has resolved and
    // every death animation has finished playing — the 1s pause below
    // starts only once the board is *fully* settled (DESIGN.md §3.4).
    const anythingPending =
      anyAliveEnemy ||
      anyLatentEgg ||
      this.pendingHatches.length > 0 ||
      this.pendingSquashes.length > 0 ||
      this.deathEffects.length > 0;

    if (anythingPending) {
      this.roundClearDelayMs = null;
      return;
    }

    if (this.roundClearDelayMs === null) {
      this.roundClearDelayMs = ROUND_CLEAR_DELAY_AFTER_CLEAR_MS;
      return;
    }
    this.roundClearDelayMs -= dtMs;
    if (this.roundClearDelayMs > 0) return;

    const timeBonus = timeBonusFor(this.roundElapsedMs);
    this.addScore(timeBonus);

    const breakdown: RoundClearBreakdown = {
      round: this.round,
      killPoints: this.roundKillPoints,
      eggPoints: this.roundEggPoints,
      diamondBonus: this.roundDiamondBonus,
      timeBonus,
      total: this.roundKillPoints + this.roundEggPoints + this.roundDiamondBonus + timeBonus,
    };
    this.roundClearBreakdown = breakdown;
    this.roundClearTimerMs = ROUND_CLEAR_BANNER_MS;
    this.audio.play("round_clear");
    this.setState("roundClear");
    this.emit({ type: "roundClear", breakdown });
  }
}
