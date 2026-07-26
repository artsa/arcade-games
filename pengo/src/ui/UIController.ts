import type { AudioManager } from "../audio/AudioManager";
import type { EngineEvent, GameEngine } from "../engine/GameEngine";
import type { ScoreEntry, ScoreRepository } from "../persistence/scoreRepository";
import { isStandalone, requestFullscreenIfNeeded } from "./gameMode";
import { runIntermission } from "./intermission";

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id} element`);
  return el as T;
}

const HOME_HINT_DISMISSED_KEY = "pengo.homeHintDismissed.v1";
const MAX_VISIBLE_LIVES = 6;
const ROUND_INTRO_STATES = new Set<GameEngine["state"]>(["curtain", "hatching", "fanfare"]);

/** Wires the DOM overlays (title/pause/round-clear/intermission/game-over)
 * and HUD to the GameEngine's state, independent of the canvas game
 * renderer. Plain DOM + CSS per DESIGN.md §1 — no UI framework. */
export class UIController {
  private readonly hudScore = byId<HTMLElement>("hud-score");
  private readonly hudRound = byId<HTMLElement>("hud-round");
  private readonly hudLives = byId<HTMLElement>("hud-lives");

  private readonly overlayTitle = byId<HTMLElement>("overlay-title");
  private readonly titleScores = byId<HTMLTableElement>("title-scores");
  private readonly tapToPlay = byId<HTMLElement>("tap-to-play");

  private readonly overlayPause = byId<HTMLElement>("overlay-pause");
  private readonly btnResume = byId<HTMLButtonElement>("btn-resume");
  private readonly btnRestartRound = byId<HTMLButtonElement>("btn-restart-round");
  private readonly btnMute = byId<HTMLButtonElement>("btn-mute");
  private readonly btnQuit = byId<HTMLButtonElement>("btn-quit");
  private readonly pauseButton = byId<HTMLButtonElement>("pause-button");

  private readonly overlayRoundClear = byId<HTMLElement>("overlay-round-clear");
  private readonly roundClearBreakdown = byId<HTMLElement>("round-clear-breakdown");

  private readonly overlayIntermission = byId<HTMLElement>("overlay-intermission");
  private readonly intermissionCanvas = byId<HTMLCanvasElement>("intermission-canvas");

  private readonly overlayGameOver = byId<HTMLElement>("overlay-game-over");
  private readonly gameOverScoreEl = byId<HTMLElement>("game-over-score");
  private readonly gameOverScores = byId<HTMLTableElement>("game-over-scores");
  private readonly btnPlayAgain = byId<HTMLButtonElement>("btn-play-again");

  private readonly homeScreenHint = byId<HTMLElement>("home-screen-hint");
  private readonly dismissHomeHintBtn = byId<HTMLButtonElement>("dismiss-home-hint");

  private readonly roundIntroBanner = byId<HTMLElement>("round-intro-banner");

  private readonly screen = byId<HTMLElement>("screen");

  private intermissionStop: (() => void) | null = null;
  private homeHintEligible = false;
  private lastRenderedLives = -1;

  constructor(
    private readonly engine: GameEngine,
    private readonly audio: AudioManager,
    private readonly scores: ScoreRepository,
  ) {
    this.wireStaticControls();
    void this.showTitleScores();
    void this.maybeShowHomeScreenHint();
  }

  handleEngineEvent = (event: EngineEvent): void => {
    switch (event.type) {
      case "stateChanged":
        this.onStateChanged(event.state);
        break;
      case "roundClear":
        this.roundClearBreakdown.innerHTML = [
          this.breakdownLine("Enemies", event.breakdown.killPoints),
          this.breakdownLine("Eggs", event.breakdown.eggPoints),
          this.breakdownLine("Diamond bonus", event.breakdown.diamondBonus),
          this.breakdownLine("Time bonus", event.breakdown.timeBonus),
          this.breakdownLine("Total", event.breakdown.total),
        ].join("");
        break;
      case "gameOver":
        this.gameOverScoreEl.textContent = `Final score: ${event.info.finalScore} — Round ${event.info.roundReached}`;
        this.renderScoreTable(this.gameOverScores, event.info.topScores);
        break;
      default:
        break;
    }
  };

  /** Called every animation frame from main.ts alongside rendering. */
  updateHud(): void {
    this.hudScore.textContent = String(this.engine.score);
    this.hudRound.textContent = String(this.engine.round);
    this.renderLives(Math.max(0, this.engine.lives));
  }

  private renderLives(lives: number): void {
    if (lives === this.lastRenderedLives) return;
    this.lastRenderedLives = lives;

    const visible = Math.min(lives, MAX_VISIBLE_LIVES);
    const iconUrl = `${import.meta.env.BASE_URL}sprites/pengo.png`;
    let html = "";
    for (let i = 0; i < visible; i++) {
      html += `<span class="life-icon" style="background-image:url('${iconUrl}')"></span>`;
    }
    if (lives > MAX_VISIBLE_LIVES) {
      html += `<span class="life-icon-overflow">&times;${lives}</span>`;
    }
    this.hudLives.innerHTML = html;
  }

  private onStateChanged(state: GameEngine["state"]): void {
    this.overlayTitle.hidden = state !== "title";
    this.overlayPause.hidden = state !== "paused";
    this.overlayRoundClear.hidden = state !== "roundClear";
    this.overlayGameOver.hidden = state !== "gameOver";

    if (state === "intermission") {
      this.overlayIntermission.hidden = false;
      this.intermissionStop?.();
      this.intermissionStop = runIntermission(this.intermissionCanvas);
    } else {
      this.overlayIntermission.hidden = true;
      this.intermissionStop?.();
      this.intermissionStop = null;
    }

    this.roundIntroBanner.hidden = !ROUND_INTRO_STATES.has(state);
    if (ROUND_INTRO_STATES.has(state)) {
      this.roundIntroBanner.textContent = `Round ${this.engine.round}`;
    }

    // The "add to home screen" tip is only relevant/actionable pre-game
    // (DESIGN.md §2.1) — show it only while the title screen is up.
    this.homeScreenHint.hidden = state !== "title" || !this.homeHintEligible;

    if (state === "title") void this.showTitleScores();
  }

  private breakdownLine(label: string, points: number): string {
    return `<div class="line"><span>${label}</span><b>${points}</b></div>`;
  }

  private async showTitleScores(): Promise<void> {
    const top = await this.scores.getTopScores(5);
    this.renderScoreTable(this.titleScores, top);
  }

  private renderScoreTable(table: HTMLTableElement, entries: ScoreEntry[]): void {
    if (entries.length === 0) {
      table.innerHTML = `<tr><td colspan="2">No scores yet</td></tr>`;
      return;
    }
    table.innerHTML = entries
      .map((e) => `<tr><td>Round ${e.roundReached}</td><td>${e.score}</td></tr>`)
      .join("");
  }

  private async maybeShowHomeScreenHint(): Promise<void> {
    if (isStandalone()) return;
    if (localStorage.getItem(HOME_HINT_DISMISSED_KEY)) return;
    this.homeHintEligible = true;
    // Engine starts in "title" already, so re-apply visibility now that
    // eligibility is known (the initial stateChanged fired before this
    // resolved).
    this.homeScreenHint.hidden = this.engine.state !== "title";
  }

  private wireStaticControls(): void {
    this.tapToPlay.parentElement?.addEventListener(
      "click",
      () => {
        requestFullscreenIfNeeded(this.screen);
        this.audio.startBackgroundLoop();
        this.engine.startNewGame();
      },
      { once: false },
    );

    this.pauseButton.addEventListener("click", () => this.engine.pause());
    this.btnResume.addEventListener("click", () => this.engine.resume());
    this.btnRestartRound.addEventListener("click", () => this.engine.restartRound());
    this.btnQuit.addEventListener("click", () => this.engine.quitToTitle());
    this.btnPlayAgain.addEventListener("click", () => this.engine.startNewGame());

    void this.audio.init().then(() => this.syncMuteButton());
    this.btnMute.addEventListener("click", async () => {
      await this.audio.setMuted(!this.audio.isMuted());
      this.syncMuteButton();
    });

    this.dismissHomeHintBtn.addEventListener("click", () => {
      this.homeScreenHint.hidden = true;
      this.homeHintEligible = false;
      localStorage.setItem(HOME_HINT_DISMISSED_KEY, "1");
    });
  }

  private syncMuteButton(): void {
    this.btnMute.textContent = `Mute: ${this.audio.isMuted() ? "On" : "Off"}`;
  }
}
