import type { GameEngine } from "../engine/GameEngine";
import { KEYBOARD_LAYOUT } from "../engine/keyboardLayout";

const CELL_PX = 34;
const GRID_GAP_PX = 4;
const GRID_PADDING_PX = 6;

/** Renders the post-game initials entry screen: a 9×3 grid of every
 * letter (+ a DEL tile) set in the Sixtyfour display font (loaded via
 * the Google Fonts <link> tags in index.html — its blocky glyphs already
 * read as "8-bit" without needing any letter sprite sheet), with the
 * bunny sprite standing in as the cursor instead of a generic highlight
 * box or pointer. GameEngine owns the actual cursor position and letter
 * buffer; this class is a pure view over that state, refreshed by
 * sync() every frame the "initials" state is active. */
export class VirtualKeyboard {
  private readonly grid = document.getElementById("keyboard-grid") as HTMLDivElement;
  private readonly cursor = document.getElementById("keyboard-cursor") as HTMLImageElement;
  private readonly slots = Array.from(document.querySelectorAll<HTMLSpanElement>("#initials-slots .initial-slot"));

  constructor() {
    this.grid.style.setProperty("--kb-cell", `${CELL_PX}px`);
    this.cursor.src = "sprites/bunny-cursor.png";
    this.buildGrid();
  }

  private buildGrid(): void {
    KEYBOARD_LAYOUT.forEach((letter) => {
      const cell = document.createElement("div");
      cell.className = "keyboard-cell";
      cell.textContent = letter === "DEL" ? "⌫" : letter;
      if (letter === "DEL") cell.classList.add("keyboard-cell-del");
      this.grid.appendChild(cell);
    });
  }

  sync(engine: GameEngine): void {
    const { row, col } = engine.keyboardCursor;
    const x = col * (CELL_PX + GRID_GAP_PX) + GRID_PADDING_PX;
    const y = row * (CELL_PX + GRID_GAP_PX) + GRID_PADDING_PX;
    this.cursor.style.transform = `translate(${x}px, ${y}px)`;

    this.slots.forEach((span, i) => {
      span.textContent = engine.initialsBuffer[i] ?? "_";
    });
  }
}
