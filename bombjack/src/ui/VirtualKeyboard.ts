import type { GameEngine } from "../engine/GameEngine";
import { KEYBOARD_LAYOUT } from "../engine/keyboardLayout";

const CELL_PX = 34;
const GRID_GAP_PX = 4;
const GRID_PADDING_PX = 6;

/** Renders the post-game initials entry screen (DESIGN.md §5.1): a 9×3
 * grid of every letter (+ a DEL tile) drawn from an 8-bit pixel-font
 * sprite sheet, with the Jack sprite standing in as the cursor instead
 * of a generic highlight box or pointer. GameEngine owns the actual
 * cursor position and letter buffer; this class is a pure view over
 * that state, refreshed by sync() every frame the "initials" state is
 * active — the same "engine owns state, UI syncs to it" split
 * bomberman/'s UIController uses for its own screens. */
export class VirtualKeyboard {
  private readonly grid = document.getElementById("keyboard-grid") as HTMLDivElement;
  private readonly cursor = document.getElementById("keyboard-cursor") as HTMLImageElement;
  private readonly slots = Array.from(document.querySelectorAll<HTMLSpanElement>("#initials-slots .initial-slot"));

  constructor() {
    this.grid.style.setProperty("--kb-cell", `${CELL_PX}px`);
    this.cursor.src = "sprites/jack-cursor.png";
    this.buildGrid();
  }

  private buildGrid(): void {
    const sheetWidthPx = KEYBOARD_LAYOUT.length * CELL_PX;
    KEYBOARD_LAYOUT.forEach((_letter, index) => {
      const cell = document.createElement("div");
      cell.className = "keyboard-cell";
      cell.style.backgroundImage = "url(sprites/keyboard-font.png)";
      cell.style.backgroundSize = `${sheetWidthPx}px ${CELL_PX}px`;
      cell.style.backgroundPosition = `-${index * CELL_PX}px 0`;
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
