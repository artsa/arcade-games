import type { GameEngine } from "../engine/GameEngine";
import { formatScore } from "../engine/scoring";
import { Direction, type InputState } from "../input/types";
import { isStandalone, requestFullscreenIfNeeded } from "./gameMode";
import { VirtualKeyboard } from "./VirtualKeyboard";

const HOME_HINT_DISMISSED_KEY = "carrothunter.homeHintDismissed.v1";

function el<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element #${id}`);
  return found as T;
}

/** Wires the DOM overlays (title, pause, win/lose, initials entry,
 * leaderboard) to GameEngine state — the only DOM UI in the app,
 * everything else (HUD, world) is drawn on the canvas. There is no
 * name-entry overlay to wire up at all (DESIGN.md §5.1) — "Tap to Play"
 * goes straight to the countdown. */
export class UIController {
  private readonly screen = el<HTMLDivElement>("screen");
  private readonly pauseButton = el<HTMLButtonElement>("pause-button");

  private readonly overlayTitle = el<HTMLDivElement>("overlay-title");
  private readonly titleScores = el<HTMLTableElement>("title-scores");

  private readonly overlayPause = el<HTMLDivElement>("overlay-pause");
  private readonly muteButton = el<HTMLButtonElement>("btn-mute");

  private readonly overlayWin = el<HTMLDivElement>("overlay-win");
  private readonly winScore = el<HTMLParagraphElement>("win-score");

  private readonly overlayLose = el<HTMLDivElement>("overlay-lose");
  private readonly loseScore = el<HTMLParagraphElement>("lose-score");

  private readonly overlayInitials = el<HTMLDivElement>("overlay-initials");
  private readonly virtualKeyboard = new VirtualKeyboard();

  private readonly overlayLeaderboard = el<HTMLDivElement>("overlay-leaderboard");
  private readonly leaderboardScores = el<HTMLTableElement>("leaderboard-scores");

  private readonly homeHint = el<HTMLDivElement>("home-screen-hint");

  private lastState: string | null = null;
  private prevInitialsDirection: Direction | null = null;

  constructor(private readonly engine: GameEngine) {
    this.wireTitle();
    this.wirePause();
    this.wireWin();
    this.wireLose();
    this.wireLeaderboard();
    this.wireHomeHint();
  }

  sync(): void {
    const state = this.engine.state;
    this.pauseButton.hidden = state !== "playing";

    this.overlayTitle.hidden = state !== "title";
    this.overlayPause.hidden = !(state === "playing" && this.engine.paused);
    this.overlayWin.hidden = state !== "win";
    this.overlayLose.hidden = state !== "lose";
    this.overlayInitials.hidden = state !== "initials";
    this.overlayLeaderboard.hidden = state !== "leaderboard";

    this.updateMuteLabel();

    if (state !== this.lastState) {
      this.onStateEnter(state);
      this.lastState = state;
    }

    if (state === "initials") {
      this.virtualKeyboard.sync(this.engine);
    }
  }

  /** Lets the joystick (any of its 4 directions) + jump button drive the
   * initials virtual keyboard — moving the bunny cursor one grid cell
   * per direction press, and picking whichever letter it's standing on. */
  handleInitialsInput(input: InputState): void {
    if (this.engine.state !== "initials") {
      this.prevInitialsDirection = null;
      return;
    }
    if (input.direction !== this.prevInitialsDirection) {
      if (input.direction) this.engine.moveKeyboardCursor(input.direction);
      this.prevInitialsDirection = input.direction;
    }
    if (input.jumpPressed) {
      this.engine.selectKeyboardLetter();
    }
  }

  private onStateEnter(state: string): void {
    switch (state) {
      case "title":
        this.refreshTitleScores();
        this.homeHint.hidden = isStandalone() || localStorage.getItem(HOME_HINT_DISMISSED_KEY) === "1";
        break;
      case "win":
        this.winScore.textContent = `Score: ${formatScore(this.engine.score)}`;
        break;
      case "lose":
        this.loseScore.textContent = `Score: ${formatScore(this.engine.score)}`;
        break;
      case "initials":
        this.virtualKeyboard.sync(this.engine);
        break;
      case "leaderboard":
        this.refreshLeaderboard();
        break;
      default:
        break;
    }
  }

  private refreshTitleScores(): void {
    this.renderScoreTable(this.titleScores);
  }

  private refreshLeaderboard(): void {
    this.renderScoreTable(this.leaderboardScores);
  }

  private renderScoreTable(table: HTMLTableElement): void {
    table.innerHTML = "";
    if (this.engine.topScores.length === 0) {
      const row = table.insertRow();
      const cell = row.insertCell();
      cell.colSpan = 2;
      cell.textContent = "No scores yet — be the first!";
      return;
    }
    for (const entry of this.engine.topScores) {
      const row = table.insertRow();
      row.insertCell().textContent = entry.initials;
      row.insertCell().textContent = formatScore(entry.score);
    }
  }

  private updateMuteLabel(): void {
    this.muteButton.textContent = `Mute: ${this.engine.muted ? "On" : "Off"}`;
  }

  private wireTitle(): void {
    this.overlayTitle.addEventListener("click", () => {
      requestFullscreenIfNeeded(this.screen);
      this.engine.startNewGame();
    });
  }

  private wirePause(): void {
    this.pauseButton.addEventListener("click", () => this.engine.pause());
    el<HTMLButtonElement>("btn-resume").addEventListener("click", () => this.engine.resume());
    el<HTMLButtonElement>("btn-restart").addEventListener("click", () => this.engine.restart());
    el<HTMLButtonElement>("btn-quit").addEventListener("click", () => this.engine.quitToTitle());
    this.muteButton.addEventListener("click", () => this.engine.toggleMute());
  }

  private wireWin(): void {
    el<HTMLButtonElement>("btn-win-continue").addEventListener("click", () => this.engine.advanceFromResult());
  }

  private wireLose(): void {
    el<HTMLButtonElement>("btn-lose-continue").addEventListener("click", () => this.engine.advanceFromResult());
  }

  private wireLeaderboard(): void {
    el<HTMLButtonElement>("btn-leaderboard-continue").addEventListener("click", () => this.engine.returnToTitle());
  }

  private wireHomeHint(): void {
    el<HTMLButtonElement>("dismiss-home-hint").addEventListener("click", () => {
      localStorage.setItem(HOME_HINT_DISMISSED_KEY, "1");
      this.homeHint.hidden = true;
    });
  }
}
