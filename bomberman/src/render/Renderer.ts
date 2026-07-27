import { BOMB_FUSE_MS } from "../entities/Bomb";
import { EXPLOSION_DURATION_MS } from "../entities/Explosion";
import { PowerUpType } from "../entities/PowerUp";
import type { GameEngine, GameEvent } from "../engine/GameEngine";
import { DIFFICULTY } from "../engine/difficulty";
import { formatCountdown } from "../engine/scoring";
import { COLS, ROWS, TileType, type GridPos } from "../maze/types";
import { SpriteSheet } from "./SpriteSheet";

const SHEET_NAMES = [
  "player",
  "enemy",
  "bomb",
  "explosion",
  "tile-indestructible",
  "tile-breakable",
  "tile-floor",
  "powerup-bomb",
  "powerup-fire",
  "powerup-speed",
  "powerup-jump",
] as const;

const POWERUP_SHEET: Record<PowerUpType, string> = {
  [PowerUpType.BombUp]: "powerup-bomb",
  [PowerUpType.FireUp]: "powerup-fire",
  [PowerUpType.SpeedUp]: "powerup-speed",
  [PowerUpType.Jump]: "powerup-jump",
};

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  lifeMs: number;
  maxLifeMs: number;
  color: string;
}

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private tileSize = 32;
  private offsetX = 0;
  private offsetY = 0;
  private totalMs = 0;
  private shakeMs = 0;
  private shakeMagnitude = 0;
  private particles: Particle[] = [];

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly sheets: Record<(typeof SHEET_NAMES)[number], SpriteSheet>,
  ) {
    this.ctx = canvas.getContext("2d")!;
    this.ctx.imageSmoothingEnabled = false;
    this.resize();
  }

  static async create(canvas: HTMLCanvasElement): Promise<Renderer> {
    const entries = await Promise.all(
      SHEET_NAMES.map(async (name) => [name, await SpriteSheet.load(`sprites/${name}.png`, `sprites/${name}.json`)] as const),
    );
    const sheets = Object.fromEntries(entries) as Record<(typeof SHEET_NAMES)[number], SpriteSheet>;
    return new Renderer(canvas, sheets);
  }

  resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssWidth = this.canvas.clientWidth || window.innerWidth;
    const cssHeight = this.canvas.clientHeight || window.innerHeight;
    this.canvas.width = Math.floor(cssWidth * dpr);
    this.canvas.height = Math.floor(cssHeight * dpr);
    this.tileSize = Math.floor(Math.min(this.canvas.width / COLS, this.canvas.height / ROWS));
    this.offsetX = Math.floor((this.canvas.width - this.tileSize * COLS) / 2);
    this.offsetY = Math.floor((this.canvas.height - this.tileSize * ROWS) / 2);
  }

  handleEvents(events: GameEvent[], engine: GameEngine): void {
    for (const event of events) {
      switch (event.type) {
        case "explosion":
          this.shakeMs = 220;
          this.shakeMagnitude = 6;
          for (const tile of event.tiles) this.burst(tile, "#ffb84d", 4);
          break;
        case "wall-broken":
          this.burst(event.pos, "#c08a4e", 5);
          break;
        case "enemy-killed":
          this.burst(event.pos, "#de4644", 6);
          break;
        case "powerup-collected":
          this.burst(engine.player.pos, "#ffffff", 6);
          break;
        default:
          break;
      }
    }
  }

  private burst(tile: GridPos, color: string, count: number): void {
    const cx = this.tileToPxX(tile.col) + this.tileSize / 2;
    const cy = this.tileToPxY(tile.row) + this.tileSize / 2;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const speed = 60 + Math.random() * 60;
      this.particles.push({
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        lifeMs: 450,
        maxLifeMs: 450,
        color,
      });
    }
  }

  render(engine: GameEngine, dtMs: number): void {
    this.totalMs += dtMs;
    this.tick(dtMs);

    const { ctx } = this;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = "#101418";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    ctx.save();
    if (this.shakeMs > 0) {
      const s = this.shakeMagnitude * (this.shakeMs / 220);
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }

    this.drawTiles(engine);
    this.drawPowerUps(engine);
    this.drawBombs(engine);
    this.drawExplosions(engine);
    this.drawEnemies(engine);
    this.drawPlayer(engine);
    this.drawParticles();

    ctx.restore();

    this.drawHud(engine);
  }

  private tick(dtMs: number): void {
    if (this.shakeMs > 0) this.shakeMs = Math.max(0, this.shakeMs - dtMs);
    for (const p of this.particles) {
      p.x += p.vx * (dtMs / 1000);
      p.y += p.vy * (dtMs / 1000);
      p.lifeMs -= dtMs;
    }
    this.particles = this.particles.filter((p) => p.lifeMs > 0);
  }

  private tileToPxX(col: number): number {
    return this.offsetX + col * this.tileSize;
  }

  private tileToPxY(row: number): number {
    return this.offsetY + row * this.tileSize;
  }

  private drawSprite(sheetName: (typeof SHEET_NAMES)[number], clip: string, elapsedMs: number, x: number, y: number, size: number): void {
    const sheet = this.sheets[sheetName];
    const frameIndex = sheet.frameForClip(clip, elapsedMs);
    this.drawFrame(sheetName, frameIndex, x, y, size);
  }

  private drawFrame(sheetName: (typeof SHEET_NAMES)[number], frameIndex: number, x: number, y: number, size: number): void {
    const sheet = this.sheets[sheetName];
    const { sx, sy } = sheet.frameRect(frameIndex);
    this.ctx.drawImage(sheet.image, sx, sy, sheet.data.frameWidth, sheet.data.frameHeight, x, y, size, size);
  }

  private drawTiles(engine: GameEngine): void {
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const x = this.tileToPxX(col);
        const y = this.tileToPxY(row);
        const floorVariant = (col + row) % 2;
        this.drawFrame("tile-floor", floorVariant, x, y, this.tileSize);

        const tile = engine.arena.grid.tileAt({ col, row });
        if (tile === TileType.Indestructible) {
          this.drawSprite("tile-indestructible", "idle", 0, x, y, this.tileSize);
        } else if (tile === TileType.Breakable) {
          this.drawSprite("tile-breakable", "idle", 0, x, y, this.tileSize);
        }
      }
    }
  }

  private drawPowerUps(engine: GameEngine): void {
    for (const powerUp of engine.powerUps) {
      const x = this.tileToPxX(powerUp.pos.col);
      const y = this.tileToPxY(powerUp.pos.row);
      this.drawSprite(POWERUP_SHEET[powerUp.type] as (typeof SHEET_NAMES)[number], "idle", this.totalMs, x, y, this.tileSize);
    }
  }

  private drawBombs(engine: GameEngine): void {
    for (const bomb of engine.bombs) {
      const x = this.tileToPxX(bomb.pos.col);
      const y = this.tileToPxY(bomb.pos.row);
      const elapsed = BOMB_FUSE_MS - bomb.fuseRemainingMs;
      this.drawSprite("bomb", "fuse-tick", elapsed, x, y, this.tileSize);
    }
  }

  private drawExplosions(engine: GameEngine): void {
    for (const explosion of engine.explosions) {
      const elapsed = EXPLOSION_DURATION_MS - explosion.remainingMs;
      for (const tile of explosion.tiles) {
        const x = this.tileToPxX(tile.col);
        const y = this.tileToPxY(tile.row);
        this.drawSprite("explosion", "burst", elapsed, x, y, this.tileSize);
      }
    }
  }

  private drawEnemies(engine: GameEngine): void {
    for (const enemy of engine.enemies) {
      const visual = enemy.mover.visualPos();
      const x = this.tileToPxX(visual.col);
      const y = this.tileToPxY(visual.row);
      this.drawSprite("enemy", enemy.clipName(), enemy.animElapsedMs, x, y, this.tileSize);
    }
  }

  private drawPlayer(engine: GameEngine): void {
    const { player } = engine;
    const visual = player.mover.visualPos();
    const x = this.tileToPxX(visual.col);
    const y = this.tileToPxY(visual.row);
    this.drawSprite("player", player.clipName(), player.animElapsedMs, x, y, this.tileSize);
  }

  private drawParticles(): void {
    const { ctx } = this;
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.lifeMs / p.maxLifeMs);
      ctx.fillStyle = p.color;
      const r = 3;
      ctx.fillRect(p.x - r / 2, p.y - r / 2, r, r);
    }
    ctx.globalAlpha = 1;
  }

  private drawHud(engine: GameEngine): void {
    if (engine.state !== "countdown" && engine.state !== "playing") return;

    const { ctx } = this;
    const pad = Math.floor(this.tileSize * 0.25);
    ctx.save();
    ctx.font = `${Math.floor(this.tileSize * 0.6)}px monospace`;
    ctx.textBaseline = "top";
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(0, 0, this.canvas.width, this.tileSize * 0.9);

    ctx.fillStyle = "#ffe08a";
    const timeLeftMs = Math.max(0, DIFFICULTY.timeLimitMs - engine.elapsedPlayMs);
    ctx.fillText(`⏱ ${formatCountdown(timeLeftMs)}s`, pad, pad);

    const enemiesLeft = engine.enemies.filter((e) => e.alive).length;
    ctx.fillStyle = "#ff9d9d";
    ctx.textAlign = "right";
    ctx.fillText(`👾 ${enemiesLeft}`, this.canvas.width - pad, pad);
    ctx.textAlign = "left";

    if (engine.state === "countdown") {
      ctx.textAlign = "center";
      ctx.font = `${Math.floor(this.tileSize * 2.5)}px monospace`;
      ctx.fillStyle = "#ffffff";
      ctx.fillText(formatCountdown(engine.countdownRemainingMs), this.canvas.width / 2, this.canvas.height / 2 - this.tileSize);
      ctx.textAlign = "left";
    }
    ctx.restore();
  }
}
