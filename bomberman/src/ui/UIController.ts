import type { GameEngine } from "../engine/GameEngine";
import { formatClearTime } from "../engine/scoring";
import { Direction, type InputState } from "../input/types";
import { isStandalone, requestFullscreenIfNeeded } from "./gameMode";

const HOME_HINT_DISMISSED_KEY = "bombboy.homeHintDismissed.v1";

function el<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`Missing element #${id}`);
  return found as T;
}

/** Wires the DOM overlays (title, name entry, pause, win/lose, initials
 * entry, leaderboard) to GameEngine state — the only DOM UI in the app,
 * everything else (HUD, world) is drawn on the canvas. */
export class UIController {
  private readonly screen = el<HTMLDivElement>("screen");
  private readonly pauseButton = el<HTMLButtonElement>("pause-button");

  private readonly overlayTitle = el<HTMLDivElement>("overlay-title");
  private readonly titleScores = el<HTMLTableElement>("title-scores");

  private readonly overlayNameEntry = el<HTMLDivElement>("overlay-name-entry");
  private readonly nameInput = el<HTMLInputElement>("name-input");

  private readonly overlayPause = el<HTMLDivElement>("overlay-pause");
  private readonly muteButton = el<HTMLButtonElement>("btn-mute");

  private readonly overlayWin = el<HTMLDivElement>("overlay-win");
  private readonly winTime = el<HTMLParagraphElement>("win-time");

  private readonly overlayLose = el<HTMLDivElement>("overlay-lose");
  private readonly loseReason = el<HTMLParagraphElement>("lose-reason");

  private readonly overlayInitials = el<HTMLDivElement>("overlay-initials");
  private readonly initialsLetters = Array.from(
    document.querySelectorAll<HTMLSpanElement>("#initials-entry .initial-letter"),
  );

  private readonly overlayLeaderboard = el<HTMLDivElement>("overlay-leaderboard");
  private readonly leaderboardScores = el<HTMLTableElement>("leaderboard-scores");

  private readonly homeHint = el<HTMLDivElement>("home-screen-hint");

  private lastState: string | null = null;
  private lastLoseReason: "died" | "time" = "died";
  private prevInitialsDirection: Direction | null = null;

  constructor(private readonly engine: GameEngine) {
    this.wireTitle();
    this.wireNameEntry();
    this.wirePause();
    this.wireWin();
    this.wireLose();
    this.wireInitials();
    this.wireLeaderboard();
    this.wireHomeHint();
  }

  recordLoseReason(reason: "died" | "time"): void {
    this.lastLoseReason = reason;
  }

  sync(): void {
    const state = this.engine.state;
    this.pauseButton.hidden = state !== "playing";

    this.overlayTitle.hidden = state !== "title";
    this.overlayNameEntry.hidden = state !== "nameEntry";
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
  }

  /** Lets the joystick (up/down) + bomb button drive the initials entry
   * screen, in addition to the dedicated ▲/▼/OK buttons. */
  handleInitialsInput(input: InputState): void {
    if (this.engine.state !== "initials") {
      this.prevInitialsDirection = null;
      return;
    }
    if (input.direction !== this.prevInitialsDirection) {
      if (input.direction === Direction.Up) {
        this.engine.cycleInitialLetter(1);
        this.refreshInitials();
      } else if (input.direction === Direction.Down) {
        this.engine.cycleInitialLetter(-1);
        this.refreshInitials();
      }
      this.prevInitialsDirection = input.direction;
    }
    if (input.bombPressed) {
      this.engine.confirmInitialLetter();
      this.refreshInitials();
    }
  }

  private onStateEnter(state: string): void {
    switch (state) {
      case "title":
        this.refreshTitleScores();
        this.homeHint.hidden = isStandalone() || localStorage.getItem(HOME_HINT_DISMISSED_KEY) === "1";
        break;
      case "nameEntry":
        this.nameInput.value = "";
        this.nameInput.focus();
        break;
      case "win":
        this.winTime.textContent = `Clear time: ${formatClearTime(this.engine.elapsedPlayMs)}`;
        break;
      case "lose":
        this.loseReason.textContent = this.lastLoseReason === "time" ? "Time's up!" : "You got caught in the blast!";
        break;
      case "initials":
        this.refreshInitials();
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
      cell.textContent = "No times yet — be the first!";
      return;
    }
    for (const entry of this.engine.topScores) {
      const row = table.insertRow();
      row.insertCell().textContent = entry.initials;
      row.insertCell().textContent = formatClearTime(entry.timeMs);
    }
  }

  private refreshInitials(): void {
    this.initialsLetters.forEach((span, i) => {
      const letter = this.engine.initialsBuffer[i] ?? "A";
      span.textContent = letter;
      span.classList.toggle("current", i === this.engine.initialsCursor);
    });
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

  private wireNameEntry(): void {
    el<HTMLButtonElement>("btn-name-continue").addEventListener("click", () => {
      this.engine.submitName(this.nameInput.value);
    });
    el<HTMLButtonElement>("btn-name-skip").addEventListener("click", () => {
      this.engine.skipNameEntry();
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

  private wireInitials(): void {
    el<HTMLButtonElement>("btn-initial-up").addEventListener("click", () => {
      this.engine.cycleInitialLetter(1);
      this.refreshInitials();
    });
    el<HTMLButtonElement>("btn-initial-down").addEventListener("click", () => {
      this.engine.cycleInitialLetter(-1);
      this.refreshInitials();
    });
    el<HTMLButtonElement>("btn-initial-confirm").addEventListener("click", () => {
      this.engine.confirmInitialLetter();
      this.refreshInitials();
    });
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
