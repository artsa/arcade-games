import { COLS, ROWS } from "../maze/types";
import { SCORE_POPUP_LIFETIME_MS, type GameEngine } from "../engine/GameEngine";
import { SpriteSheet } from "./SpriteSheet";

export const TILE_PX = 28;
/** Thin, fixed-thickness outer wall border — independent of tile size, so
 * shrinking it doesn't touch the logical grid, only how much canvas space
 * is spent on the border vs. the actual play tiles (DESIGN.md §3.1). */
export const WALL_BORDER_PX = 8;
const WALL_VIBRATION_FLASH_PX = 12;

const SHEET_NAMES = ["pengo", "snobee", "blob", "egg", "ice", "diamond"] as const;
type SheetName = (typeof SHEET_NAMES)[number];

interface AnimClock {
  clip: string;
  elapsedMs: number;
}

const EGG_BLINK_INTERVAL_MS = 140;

/** Draws the maze/entities to a canvas from a GameEngine's live state.
 * Sprite sheets are loaded once up front; per-object animation clocks are
 * tracked in a WeakMap so entities themselves stay render-agnostic. All
 * grid-space coordinates passed to the draw* helpers are in tile units
 * (0-based); the wall-border offset is applied once, internally. */
export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sheets: Record<SheetName, SpriteSheet>;
  private readonly clocks = new WeakMap<object, AnimClock>();
  private globalElapsedMs = 0;

  private constructor(private readonly canvas: HTMLCanvasElement, sheets: Record<SheetName, SpriteSheet>) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;
    this.sheets = sheets;

    canvas.width = COLS * TILE_PX + WALL_BORDER_PX * 2;
    canvas.height = ROWS * TILE_PX + WALL_BORDER_PX * 2;
  }

  static async create(canvas: HTMLCanvasElement): Promise<Renderer> {
    const base = import.meta.env.BASE_URL;
    const entries = await Promise.all(
      SHEET_NAMES.map(
        async (name) => [name, await SpriteSheet.load(`${base}sprites/${name}.png`, `${base}sprites/${name}.json`)] as const,
      ),
    );
    const sheets = Object.fromEntries(entries) as Record<SheetName, SpriteSheet>;
    return new Renderer(canvas, sheets);
  }

  render(engine: GameEngine, dtMs: number): void {
    this.globalElapsedMs += dtMs;
    const { ctx } = this;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // Outer wall border (implicit, DESIGN.md §3.1) — thin fixed-width strip.
    ctx.fillStyle = "#1c3866";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = "#05070f";
    ctx.fillRect(WALL_BORDER_PX, WALL_BORDER_PX, COLS * TILE_PX, ROWS * TILE_PX);

    if (engine.state === "title" || engine.state === "loading") return;

    this.drawWallVibration(engine);
    this.drawGrid(engine, dtMs);
    this.drawSlides(engine, dtMs);
    this.drawEnemies(engine, dtMs);
    this.drawPengo(engine, dtMs);
    this.drawDeathEffects(engine, dtMs);
    this.drawScorePopups(engine);
  }

  private drawWallVibration(engine: GameEngine): void {
    if (!engine.wallVibration) return;
    const { ctx } = this;
    const jitter = (Math.random() - 0.5) * 3;
    ctx.fillStyle = "#ffe9a8";
    const { edge } = engine.wallVibration;
    const t = WALL_VIBRATION_FLASH_PX;
    if (edge === "up") ctx.fillRect(0, jitter, this.canvas.width, t);
    if (edge === "down") ctx.fillRect(0, this.canvas.height - t + jitter, this.canvas.width, t);
    if (edge === "left") ctx.fillRect(jitter, 0, t, this.canvas.height);
    if (edge === "right") ctx.fillRect(this.canvas.width - t + jitter, 0, t, this.canvas.height);
  }

  private drawGrid(engine: GameEngine, dtMs: number): void {
    const skip = new Set(engine.activeSlides.map((s) => `${s.mover.x},${s.mover.y}`));
    // How many rows from the top the curtain-reveal wipe has uncovered —
    // stays at ROWS (fully revealed) outside the `curtain` state, since
    // engine.curtainProgress is pinned to 1 everywhere else (DESIGN.md §3.8).
    const revealedRows = Math.floor(engine.curtainProgress * ROWS);
    const hatching = engine.state === "hatching";
    const blinkEggsHidden = hatching && Math.floor(this.globalElapsedMs / EGG_BLINK_INTERVAL_MS) % 2 === 0;

    engine.grid.forEachCell((x, y, block) => {
      if (skip.has(`${x},${y}`)) return;
      const hiddenByCurtain = y >= revealedRows;

      if (!block) {
        // Open floor: normally nothing to draw, but the curtain hasn't
        // lifted here yet, so show the "still ice" placeholder.
        if (hiddenByCurtain) this.drawStaticFrame("ice", 0, x, y);
        return;
      }
      if (hiddenByCurtain) {
        // Ice/egg tiles already look like plain ice pre-reveal, so only
        // diamonds need a placeholder swap.
        this.drawStaticFrame("ice", 0, x, y);
        return;
      }
      if (block.kind === "diamond") {
        this.drawSprite("diamond", block, "idle", dtMs, x, y);
        return;
      }
      if (block.egg) {
        // Eggs only ever look different from plain ice during the
        // hatching blink (DESIGN.md §3.4/§3.8) — once that's done, a
        // latent egg block is visually indistinguishable from ice again,
        // same as the original arcade.
        if (hatching) {
          if (blinkEggsHidden) return; // blink "off" frame
          this.drawSprite("egg", block, "idle", dtMs, x, y);
          return;
        }
        this.drawSprite("ice", block, "idle", dtMs, x, y);
        return;
      }
      this.drawSprite("ice", block, "idle", dtMs, x, y);
    });
  }

  private drawSlides(engine: GameEngine, dtMs: number): void {
    for (const slide of engine.activeSlides) {
      const sheetName: SheetName = slide.kind === "diamond" ? "diamond" : slide.hasEgg ? "egg" : "ice";
      this.drawSpriteAt(sheetName, slide, "idle", dtMs, slide.mover.renderX, slide.mover.renderY);
    }
  }

  private drawEnemies(engine: GameEngine, dtMs: number): void {
    for (const enemy of engine.enemies) {
      if (!enemy.alive) continue;
      const sheetName: SheetName = enemy.kind;
      const clip = enemy.kind === "snobee" ? (enemy.isStunned ? "stunned" : "fly") : "move";
      this.drawSpriteAt(sheetName, enemy, clip, dtMs, enemy.mover.renderX, enemy.mover.renderY);
    }
  }

  private drawPengo(engine: GameEngine, dtMs: number): void {
    const { pengo } = engine;
    if (!pengo?.alive) return;
    if (pengo.invulnerableMs > 0 && Math.floor(pengo.invulnerableMs / 120) % 2 === 0) return;
    const clip = pengo.mover.isMoving ? `walk-${pengo.facing}` : `idle-${pengo.facing}`;
    this.drawSpriteAt("pengo", pengo, clip, dtMs, pengo.mover.renderX, pengo.mover.renderY);
  }

  private drawDeathEffects(engine: GameEngine, dtMs: number): void {
    for (const effect of engine.deathEffects) {
      this.drawSpriteAt(effect.kind, effect, "death", dtMs, effect.x, effect.y);
    }
  }

  private drawScorePopups(engine: GameEngine): void {
    const { ctx } = this;
    ctx.save();
    ctx.font = "bold 11px ui-monospace, monospace";
    ctx.textAlign = "center";
    for (const popup of engine.scorePopups) {
      const t = popup.elapsedMs / SCORE_POPUP_LIFETIME_MS;
      const rise = t * TILE_PX * 1.1;
      const alpha = 1 - t;
      const px = WALL_BORDER_PX + (popup.x + 0.5) * TILE_PX;
      const py = WALL_BORDER_PX + popup.y * TILE_PX - rise;
      ctx.fillStyle = `rgba(12, 16, 28, ${alpha * 0.6})`;
      ctx.fillText(popup.text, px + 1, py + 1);
      ctx.fillStyle = `rgba(255, 207, 77, ${alpha})`;
      ctx.fillText(popup.text, px, py);
    }
    ctx.restore();
  }

  private drawSprite(sheetName: SheetName, key: object, clip: string, dtMs: number, gridX: number, gridY: number): void {
    this.drawSpriteAt(sheetName, key, clip, dtMs, gridX, gridY);
  }

  private drawStaticFrame(sheetName: SheetName, frameIndex: number, gridX: number, gridY: number): void {
    const sheet = this.sheets[sheetName];
    const { sx, sy } = sheet.frameRect(frameIndex);
    const { frameWidth, frameHeight } = sheet.data;
    this.ctx.drawImage(
      sheet.image,
      sx,
      sy,
      frameWidth,
      frameHeight,
      WALL_BORDER_PX + gridX * TILE_PX,
      WALL_BORDER_PX + gridY * TILE_PX,
      TILE_PX,
      TILE_PX,
    );
  }

  private drawSpriteAt(sheetName: SheetName, key: object, clip: string, dtMs: number, gridX: number, gridY: number): void {
    const sheet = this.sheets[sheetName];
    let clock = this.clocks.get(key);
    if (!clock || clock.clip !== clip) {
      clock = { clip, elapsedMs: 0 };
    } else {
      clock.elapsedMs += dtMs;
    }
    this.clocks.set(key, clock);

    const frameIndex = sheet.frameForClip(clip, clock.elapsedMs);
    const { sx, sy } = sheet.frameRect(frameIndex);
    const { frameWidth, frameHeight } = sheet.data;
    this.ctx.drawImage(
      sheet.image,
      sx,
      sy,
      frameWidth,
      frameHeight,
      WALL_BORDER_PX + gridX * TILE_PX,
      WALL_BORDER_PX + gridY * TILE_PX,
      TILE_PX,
      TILE_PX,
    );
  }
}
