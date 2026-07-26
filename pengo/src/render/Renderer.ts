import { COLS, ROWS } from "../maze/types";
import type { GameEngine } from "../engine/GameEngine";
import { SpriteSheet } from "./SpriteSheet";

export const TILE_PX = 28;

const SHEET_NAMES = ["pengo", "snobee", "blob", "egg", "ice", "diamond"] as const;
type SheetName = (typeof SHEET_NAMES)[number];

interface AnimClock {
  clip: string;
  elapsedMs: number;
}

/** Draws the maze/entities to a canvas from a GameEngine's live state.
 * Sprite sheets are loaded once up front; per-object animation clocks are
 * tracked in a WeakMap so entities themselves stay render-agnostic. */
export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sheets: Record<SheetName, SpriteSheet>;
  private readonly clocks = new WeakMap<object, AnimClock>();

  private constructor(private readonly canvas: HTMLCanvasElement, sheets: Record<SheetName, SpriteSheet>) {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable");
    this.ctx = ctx;
    this.ctx.imageSmoothingEnabled = false;
    this.sheets = sheets;

    canvas.width = (COLS + 2) * TILE_PX;
    canvas.height = (ROWS + 2) * TILE_PX;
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
    const { ctx } = this;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    // Outer wall border (implicit, DESIGN.md §3.1).
    ctx.fillStyle = "#1c3866";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = "#05070f";
    ctx.fillRect(TILE_PX, TILE_PX, COLS * TILE_PX, ROWS * TILE_PX);

    if (engine.state === "title" || engine.state === "loading") return;

    this.drawWallVibration(engine);
    this.drawGrid(engine, dtMs);
    this.drawSlides(engine, dtMs);
    this.drawEnemies(engine, dtMs);
    this.drawPengo(engine, dtMs);
  }

  private drawWallVibration(engine: GameEngine): void {
    if (!engine.wallVibration) return;
    const { ctx } = this;
    const jitter = (Math.random() - 0.5) * 3;
    ctx.fillStyle = "#ffe9a8";
    const { edge } = engine.wallVibration;
    if (edge === "up") ctx.fillRect(0, jitter, this.canvas.width, TILE_PX * 0.35);
    if (edge === "down") ctx.fillRect(0, this.canvas.height - TILE_PX * 0.35 + jitter, this.canvas.width, TILE_PX * 0.35);
    if (edge === "left") ctx.fillRect(jitter, 0, TILE_PX * 0.35, this.canvas.height);
    if (edge === "right") ctx.fillRect(this.canvas.width - TILE_PX * 0.35 + jitter, 0, TILE_PX * 0.35, this.canvas.height);
  }

  private drawGrid(engine: GameEngine, dtMs: number): void {
    const skip = new Set(engine.activeSlides.map((s) => `${s.mover.x},${s.mover.y}`));
    engine.grid.forEachCell((x, y, block) => {
      if (!block || skip.has(`${x},${y}`)) return;
      const sheetName: SheetName = block.kind === "diamond" ? "diamond" : block.egg ? "egg" : "ice";
      this.drawSprite(sheetName, block, "idle", dtMs, x + 1, y + 1);
    });
  }

  private drawSlides(engine: GameEngine, dtMs: number): void {
    for (const slide of engine.activeSlides) {
      const sheetName: SheetName = slide.kind === "diamond" ? "diamond" : slide.hasEgg ? "egg" : "ice";
      this.drawSpriteAt(sheetName, slide, "idle", dtMs, slide.mover.renderX + 1, slide.mover.renderY + 1);
    }
  }

  private drawEnemies(engine: GameEngine, dtMs: number): void {
    for (const enemy of engine.enemies) {
      if (!enemy.alive) continue;
      const sheetName: SheetName = enemy.kind;
      const clip = enemy.kind === "snobee" ? (enemy.isStunned ? "stunned" : "fly") : "move";
      this.drawSpriteAt(sheetName, enemy, clip, dtMs, enemy.mover.renderX + 1, enemy.mover.renderY + 1);
    }
  }

  private drawPengo(engine: GameEngine, dtMs: number): void {
    const { pengo } = engine;
    if (!pengo?.alive) return;
    if (pengo.invulnerableMs > 0 && Math.floor(pengo.invulnerableMs / 120) % 2 === 0) return;
    const clip = pengo.mover.isMoving ? `walk-${pengo.facing}` : `idle-${pengo.facing}`;
    this.drawSpriteAt("pengo", pengo, clip, dtMs, pengo.mover.renderX + 1, pengo.mover.renderY + 1);
  }

  private drawSprite(sheetName: SheetName, key: object, clip: string, dtMs: number, tileX: number, tileY: number): void {
    this.drawSpriteAt(sheetName, key, clip, dtMs, tileX, tileY);
  }

  private drawSpriteAt(sheetName: SheetName, key: object, clip: string, dtMs: number, tileX: number, tileY: number): void {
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
      tileX * TILE_PX,
      tileY * TILE_PX,
      TILE_PX,
      TILE_PX,
    );
  }
}
