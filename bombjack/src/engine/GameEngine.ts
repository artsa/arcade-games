import { Carrot } from "../entities/Carrot";
import { Enemy } from "../entities/Enemy";
import { BUNNY_HALF_WIDTH, BUNNY_HEIGHT, Bunny } from "../entities/Bunny";
import { directionToDx, Direction, type InputState } from "../input/types";
import { BUNNY_SPAWN, CARROT_SPOTS, ENEMY_SPAWNS, PLATFORMS } from "../level/level";
import { LEVEL_WIDTH, LEVEL_HEIGHT } from "../level/types";
import type { ScoreEntry, ScoreRepository } from "../persistence/scoreRepository";
import type { SettingsRepository } from "../persistence/settingsRepository";
import { DIFFICULTY } from "./difficulty";
import { KEYBOARD_COLS, KEYBOARD_ROWS, keyAt } from "./keyboardLayout";

export type GameState = "title" | "countdown" | "playing" | "win" | "lose" | "initials" | "leaderboard";

export type GameEvent =
  | { type: "bunny-jumped" }
  | { type: "bunny-flapped" }
  | { type: "carrot-collected"; x: number; y: number; points: number; gold: boolean }
  | { type: "robots-frozen" }
  | { type: "robot-defeated"; x: number; y: number }
  | { type: "life-lost" }
  | { type: "round-won" }
  | { type: "round-lost" };

const PICKUP_RADIUS = 9;
const ENEMY_HIT_RADIUS = 9;

export class GameEngine {
  state: GameState = "title";
  paused = false;

  bunny: Bunny = new Bunny(BUNNY_SPAWN);
  enemies: Enemy[] = [];
  carrots: Carrot[] = [];

  score = 0;
  lives = DIFFICULTY.lives;
  ordinaryCarrotsCollected = 0;
  elapsedPlayMs = 0;
  countdownRemainingMs = 0;
  lastRunScore = 0;
  topScores: ScoreEntry[] = [];
  muted = false;

  keyboardCursor = { row: 0, col: 0 };
  initialsBuffer: string[] = [];

  private pendingOutcome: "win" | "lose" | null = null;
  private outcomeDelayMs = 0;
  private events: GameEvent[] = [];

  constructor(
    private readonly scoreRepo: ScoreRepository,
    private readonly settingsRepo: SettingsRepository,
  ) {}

  async init(): Promise<void> {
    const settings = await this.settingsRepo.getSettings();
    this.muted = settings.muted;
    this.topScores = await this.scoreRepo.getTopScores(5);
  }

  drainEvents(): GameEvent[] {
    const drained = this.events;
    this.events = [];
    return drained;
  }

  get carrotsRemaining(): number {
    return this.carrots.filter((c) => !c.collected).length;
  }

  // ------------------------------------------------------------- flow ---

  /** There is no name-entry screen anywhere in this app — "Tap to Play"
   * goes straight to the countdown. */
  startNewGame(): void {
    this.beginCountdown();
  }

  private beginCountdown(): void {
    this.bunny = new Bunny(BUNNY_SPAWN);
    this.enemies = ENEMY_SPAWNS.map((spawn) => new Enemy(spawn));
    this.carrots = CARROT_SPOTS.map((spot) => new Carrot(spot));
    this.score = 0;
    this.lives = DIFFICULTY.lives;
    this.ordinaryCarrotsCollected = 0;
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
    if (this.state !== "win" && this.state !== "lose") return;
    this.lastRunScore = this.score;
    if (this.qualifiesForLeaderboard(this.score)) {
      this.initialsBuffer = [];
      this.keyboardCursor = { row: 0, col: 0 };
      this.state = "initials";
    } else {
      this.state = "leaderboard";
    }
  }

  // ------------------------------------------------------ initials UI ---

  moveKeyboardCursor(direction: Direction): void {
    let { row, col } = this.keyboardCursor;
    if (direction === Direction.Up) row -= 1;
    else if (direction === Direction.Down) row += 1;
    else if (direction === Direction.Left) col -= 1;
    else if (direction === Direction.Right) col += 1;
    row = (row + KEYBOARD_ROWS) % KEYBOARD_ROWS;
    col = (col + KEYBOARD_COLS) % KEYBOARD_COLS;
    this.keyboardCursor = { row, col };
  }

  selectKeyboardLetter(): void {
    const key = keyAt(this.keyboardCursor.row, this.keyboardCursor.col);
    if (key === "DEL") {
      this.initialsBuffer.pop();
      return;
    }
    if (this.initialsBuffer.length >= 3) return;
    this.initialsBuffer.push(key);
    if (this.initialsBuffer.length === 3) {
      void this.submitAndShowLeaderboard();
    }
  }

  /** Awaits the submit and the refetch before flipping to "leaderboard" —
   * flipping state first (fire-and-forget submit) would let UIController
   * render the leaderboard table from the still-stale `topScores` on the
   * very next sync(), since onStateEnter only fires once per transition. */
  private async submitAndShowLeaderboard(): Promise<void> {
    await this.scoreRepo.submitScore({
      initials: this.initialsBuffer.join(""),
      score: this.lastRunScore,
      achievedAt: new Date().toISOString(),
    });
    this.topScores = await this.scoreRepo.getTopScores(5);
    this.state = "leaderboard";
  }

  returnToTitle(): void {
    this.state = "title";
  }

  private async refreshTopScores(): Promise<void> {
    this.topScores = await this.scoreRepo.getTopScores(5);
  }

  private qualifiesForLeaderboard(score: number): boolean {
    if (this.topScores.length < 5) return true;
    return this.topScores.some((s) => score > s.score);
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
    const dtSec = dtMs / 1000;

    if (worldLive) {
      this.updateBunny(dtSec, input);
      if (this.bunny.invulnerableMs > 0) this.bunny.invulnerableMs = Math.max(0, this.bunny.invulnerableMs - dtMs);
      for (const enemy of this.enemies) this.updateEnemy(enemy, dtSec, dtMs);
      this.checkCarrotPickup();
      this.checkEnemyContact();
      this.checkOutcome();
      this.elapsedPlayMs += dtMs;
    }
    this.bunny.animElapsedMs += dtMs;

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

  /** Ground takeoff vs. mid-air ear flap (see difficulty.ts for the
   * glide-tuning rationale): the very first jump-button press while
   * grounded launches the bunny at the strong `jumpVelocity`; every
   * subsequent press while still airborne is a weaker `flapVelocity`
   * kick that resets vertical speed upward again, so rapidly repeated
   * presses can keep the bunny aloft — and drifting sideways at
   * `moveSpeed` — for as long as the player keeps flapping. */
  private updateBunny(dtSec: number, input: InputState): void {
    const bunny = this.bunny;
    if (!bunny.alive) return;

    const dx = directionToDx(input.direction);
    bunny.vx = dx * DIFFICULTY.moveSpeed;
    if (dx !== 0) bunny.facing = dx > 0 ? "right" : "left";

    if (input.jumpPressed) {
      if (bunny.onGround) {
        bunny.vy = DIFFICULTY.jumpVelocity;
        bunny.onGround = false;
        bunny.setAnim("jump");
        this.events.push({ type: "bunny-jumped" });
      } else {
        bunny.vy = DIFFICULTY.flapVelocity;
        bunny.setAnim("flap");
        this.events.push({ type: "bunny-flapped" });
      }
    }

    const prevBottom = bunny.y;
    bunny.vy += DIFFICULTY.gravity * dtSec;
    bunny.x += bunny.vx * dtSec;
    bunny.wrapHorizontal();
    bunny.y += bunny.vy * dtSec;

    let landed = false;
    if (bunny.vy >= 0) {
      for (const platform of PLATFORMS) {
        if (bunny.x + BUNNY_HALF_WIDTH < platform.x || bunny.x - BUNNY_HALF_WIDTH > platform.x + platform.width) continue;
        if (prevBottom <= platform.y && bunny.y >= platform.y) {
          bunny.y = platform.y;
          bunny.vy = 0;
          landed = true;
          break;
        }
      }
    }
    bunny.onGround = landed;
    if (bunny.y > LEVEL_HEIGHT + BUNNY_HEIGHT) {
      // Safety clamp — shouldn't happen given the full-width floor platform.
      bunny.y = LEVEL_HEIGHT;
      bunny.vy = 0;
      bunny.onGround = true;
    }

    if (!landed) {
      bunny.setAnim(bunny.animState === "flap" ? "flap" : "jump");
    } else if (dx !== 0) {
      bunny.setAnim("walk");
    } else {
      bunny.setAnim("idle");
    }
  }

  private updateEnemy(enemy: Enemy, dtSec: number, dtMs: number): void {
    if (!enemy.alive) return;
    enemy.animElapsedMs += dtMs;

    if (enemy.frozen) {
      enemy.freezeRemainingMs = Math.max(0, enemy.freezeRemainingMs - dtMs);
      if (enemy.freezeRemainingMs === 0) enemy.setAnim("move");
      return;
    }

    if (enemy.kind === "robot") {
      enemy.x += enemy.direction * DIFFICULTY.robotSpeed * dtSec;
      if (enemy.x <= enemy.patrolMin) {
        enemy.x = enemy.patrolMin;
        enemy.direction = 1;
      } else if (enemy.x >= enemy.patrolMax) {
        enemy.x = enemy.patrolMax;
        enemy.direction = -1;
      }
    } else {
      enemy.x += DIFFICULTY.droneSpeed * dtSec;
      if (enemy.x > LEVEL_WIDTH) enemy.x -= LEVEL_WIDTH;
      const t = this.elapsedPlayMs / 1000;
      enemy.y = enemy.baseY + Math.sin(t * DIFFICULTY.droneFrequencyHz * Math.PI * 2 + enemy.wavePhase) * DIFFICULTY.droneAmplitude;
    }
  }

  private checkCarrotPickup(): void {
    if (!this.bunny.alive) return;
    for (const carrot of this.carrots) {
      if (carrot.collected) continue;
      const dx = carrot.x - this.bunny.x;
      const dy = carrot.y - (this.bunny.y - BUNNY_HEIGHT / 2);
      if (Math.hypot(dx, dy) > PICKUP_RADIUS) continue;

      carrot.collected = true;
      if (carrot.gold) {
        this.score += DIFFICULTY.goldCarrotScore;
        for (const enemy of this.enemies) {
          if (enemy.alive) {
            enemy.freezeRemainingMs = DIFFICULTY.freezeDurationMs;
            enemy.setAnim("frozen");
          }
        }
        this.events.push({ type: "carrot-collected", x: carrot.x, y: carrot.y, points: DIFFICULTY.goldCarrotScore, gold: true });
        this.events.push({ type: "robots-frozen" });
      } else {
        const points = Math.min(
          DIFFICULTY.ordinaryCarrotScoreCap,
          DIFFICULTY.ordinaryCarrotBaseScore + DIFFICULTY.ordinaryCarrotScoreStep * this.ordinaryCarrotsCollected,
        );
        this.ordinaryCarrotsCollected += 1;
        this.score += points;
        this.events.push({ type: "carrot-collected", x: carrot.x, y: carrot.y, points, gold: false });
      }
    }
  }

  private checkEnemyContact(): void {
    if (!this.bunny.alive || this.bunny.invulnerableMs > 0) return;
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const dx = enemy.x - this.bunny.x;
      const dy = enemy.y - (this.bunny.y - BUNNY_HEIGHT / 2);
      if (Math.hypot(dx, dy) > ENEMY_HIT_RADIUS) continue;

      if (enemy.frozen) {
        enemy.alive = false;
        this.score += DIFFICULTY.frozenRobotScore;
        this.events.push({ type: "robot-defeated", x: enemy.x, y: enemy.y });
      } else {
        this.loseLife();
      }
      return;
    }
  }

  private loseLife(): void {
    this.lives -= 1;
    this.events.push({ type: "life-lost" });
    if (this.lives <= 0) {
      this.bunny.alive = false;
      this.bunny.setAnim("dying");
      this.pendingOutcome = "lose";
      this.outcomeDelayMs = 700;
      return;
    }
    this.bunny.x = BUNNY_SPAWN.x;
    this.bunny.y = BUNNY_SPAWN.y;
    this.bunny.vx = 0;
    this.bunny.vy = 0;
    this.bunny.onGround = true;
    this.bunny.invulnerableMs = DIFFICULTY.respawnInvulnerableMs;
  }

  private checkOutcome(): void {
    if (this.pendingOutcome) return;
    if (this.carrotsRemaining === 0) {
      this.pendingOutcome = "win";
      this.outcomeDelayMs = 600;
      this.bunny.setAnim("win-pose");
    }
  }
}
