import { Bomb } from "../entities/Bomb";
import { Enemy } from "../entities/Enemy";
import { JACK_HALF_WIDTH, JACK_HEIGHT, Jack } from "../entities/Jack";
import { directionToDx, Direction, type InputState } from "../input/types";
import { BOMB_SPOTS, ENEMY_SPAWNS, JACK_SPAWN, PLATFORMS } from "../level/level";
import { LEVEL_WIDTH, LEVEL_HEIGHT } from "../level/types";
import type { ScoreEntry, ScoreRepository } from "../persistence/scoreRepository";
import type { SettingsRepository } from "../persistence/settingsRepository";
import { DIFFICULTY } from "./difficulty";
import { KEYBOARD_COLS, KEYBOARD_ROWS, keyAt } from "./keyboardLayout";

export type GameState = "title" | "countdown" | "playing" | "win" | "lose" | "initials" | "leaderboard";

export type GameEvent =
  | { type: "jack-jumped" }
  | { type: "bomb-collected"; x: number; y: number; points: number; gold: boolean }
  | { type: "enemy-frozen" }
  | { type: "enemy-defeated"; x: number; y: number }
  | { type: "life-lost" }
  | { type: "round-won" }
  | { type: "round-lost" };

const PICKUP_RADIUS = 9;
const ENEMY_HIT_RADIUS = 9;

export class GameEngine {
  state: GameState = "title";
  paused = false;

  jack: Jack = new Jack(JACK_SPAWN);
  enemies: Enemy[] = [];
  bombs: Bomb[] = [];

  score = 0;
  lives = DIFFICULTY.lives;
  ordinaryBombsCollected = 0;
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

  get bombsRemaining(): number {
    return this.bombs.filter((b) => !b.collected).length;
  }

  // ------------------------------------------------------------- flow ---

  /** No name-entry screen exists anywhere in this app — unlike
   * bomberman/'s GameEngine, "Tap to Play" goes straight to the
   * countdown (DESIGN.md §5.1 / §9). */
  startNewGame(): void {
    this.beginCountdown();
  }

  private beginCountdown(): void {
    this.jack = new Jack(JACK_SPAWN);
    this.enemies = ENEMY_SPAWNS.map((spawn) => new Enemy(spawn));
    this.bombs = BOMB_SPOTS.map((spot) => new Bomb(spot));
    this.score = 0;
    this.lives = DIFFICULTY.lives;
    this.ordinaryBombsCollected = 0;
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
      this.updateJack(dtSec, input);
      if (this.jack.invulnerableMs > 0) this.jack.invulnerableMs = Math.max(0, this.jack.invulnerableMs - dtMs);
      for (const enemy of this.enemies) this.updateEnemy(enemy, dtSec, dtMs);
      this.checkBombPickup();
      this.checkEnemyContact();
      this.checkOutcome();
      this.elapsedPlayMs += dtMs;
    }
    this.jack.animElapsedMs += dtMs;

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

  private updateJack(dtSec: number, input: InputState): void {
    const jack = this.jack;
    if (!jack.alive) return;

    const dx = directionToDx(input.direction);
    jack.vx = dx * DIFFICULTY.moveSpeed;
    if (dx !== 0) jack.facing = dx > 0 ? "right" : "left";

    if (input.jumpPressed && jack.onGround) {
      jack.vy = DIFFICULTY.jumpVelocity;
      jack.onGround = false;
      jack.setAnim("jump");
      this.events.push({ type: "jack-jumped" });
    }

    const prevBottom = jack.y;
    jack.vy += DIFFICULTY.gravity * dtSec;
    jack.x += jack.vx * dtSec;
    jack.wrapHorizontal();
    jack.y += jack.vy * dtSec;

    let landed = false;
    if (jack.vy >= 0) {
      for (const platform of PLATFORMS) {
        if (jack.x + JACK_HALF_WIDTH < platform.x || jack.x - JACK_HALF_WIDTH > platform.x + platform.width) continue;
        if (prevBottom <= platform.y && jack.y >= platform.y) {
          jack.y = platform.y;
          jack.vy = 0;
          landed = true;
          break;
        }
      }
    }
    jack.onGround = landed;
    if (jack.y > LEVEL_HEIGHT + JACK_HEIGHT) {
      // Safety clamp — shouldn't happen given the full-width floor platform.
      jack.y = LEVEL_HEIGHT;
      jack.vy = 0;
      jack.onGround = true;
    }

    if (!landed) {
      jack.setAnim("jump");
    } else if (dx !== 0) {
      jack.setAnim("walk");
    } else {
      jack.setAnim("idle");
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

    if (enemy.kind === "strider") {
      enemy.x += enemy.direction * DIFFICULTY.striderSpeed * dtSec;
      if (enemy.x <= enemy.patrolMin) {
        enemy.x = enemy.patrolMin;
        enemy.direction = 1;
      } else if (enemy.x >= enemy.patrolMax) {
        enemy.x = enemy.patrolMax;
        enemy.direction = -1;
      }
    } else {
      enemy.x += DIFFICULTY.flyerSpeed * dtSec;
      if (enemy.x > LEVEL_WIDTH) enemy.x -= LEVEL_WIDTH;
      const t = this.elapsedPlayMs / 1000;
      enemy.y = enemy.baseY + Math.sin(t * DIFFICULTY.flyerFrequencyHz * Math.PI * 2 + enemy.wavePhase) * DIFFICULTY.flyerAmplitude;
    }
  }

  private checkBombPickup(): void {
    if (!this.jack.alive) return;
    for (const bomb of this.bombs) {
      if (bomb.collected) continue;
      const dx = bomb.x - this.jack.x;
      const dy = bomb.y - (this.jack.y - JACK_HEIGHT / 2);
      if (Math.hypot(dx, dy) > PICKUP_RADIUS) continue;

      bomb.collected = true;
      if (bomb.gold) {
        this.score += DIFFICULTY.goldBombScore;
        for (const enemy of this.enemies) {
          if (enemy.alive) {
            enemy.freezeRemainingMs = DIFFICULTY.freezeDurationMs;
            enemy.setAnim("frozen");
          }
        }
        this.events.push({ type: "bomb-collected", x: bomb.x, y: bomb.y, points: DIFFICULTY.goldBombScore, gold: true });
        this.events.push({ type: "enemy-frozen" });
      } else {
        const points = Math.min(
          DIFFICULTY.ordinaryBombScoreCap,
          DIFFICULTY.ordinaryBombBaseScore + DIFFICULTY.ordinaryBombScoreStep * this.ordinaryBombsCollected,
        );
        this.ordinaryBombsCollected += 1;
        this.score += points;
        this.events.push({ type: "bomb-collected", x: bomb.x, y: bomb.y, points, gold: false });
      }
    }
  }

  private checkEnemyContact(): void {
    if (!this.jack.alive || this.jack.invulnerableMs > 0) return;
    for (const enemy of this.enemies) {
      if (!enemy.alive) continue;
      const dx = enemy.x - this.jack.x;
      const dy = enemy.y - (this.jack.y - JACK_HEIGHT / 2);
      if (Math.hypot(dx, dy) > ENEMY_HIT_RADIUS) continue;

      if (enemy.frozen) {
        enemy.alive = false;
        this.score += DIFFICULTY.frozenEnemyScore;
        this.events.push({ type: "enemy-defeated", x: enemy.x, y: enemy.y });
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
      this.jack.alive = false;
      this.jack.setAnim("dying");
      this.pendingOutcome = "lose";
      this.outcomeDelayMs = 700;
      return;
    }
    this.jack.x = JACK_SPAWN.x;
    this.jack.y = JACK_SPAWN.y;
    this.jack.vx = 0;
    this.jack.vy = 0;
    this.jack.onGround = true;
    this.jack.invulnerableMs = DIFFICULTY.respawnInvulnerableMs;
  }

  private checkOutcome(): void {
    if (this.pendingOutcome) return;
    if (this.bombsRemaining === 0) {
      this.pendingOutcome = "win";
      this.outcomeDelayMs = 600;
      this.jack.setAnim("win-pose");
    }
  }
}
