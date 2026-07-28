import type { GameEngine, GameEvent } from "../engine/GameEngine";
import { formatScore, formatCountdown } from "../engine/scoring";
import { BUNNY_HEIGHT } from "../entities/Bunny";
import { PLATFORMS } from "../level/level";
import { LEVEL_WIDTH, LEVEL_HEIGHT } from "../level/types";
import { SpriteSheet } from "./SpriteSheet";

const SHEET_NAMES = ["bunny", "enemy", "carrot", "platform"] as const;
const HUD_FONT = "'Sixtyfour', monospace";

const BUNNY_DRAW_SIZE = 22;
const ENEMY_DRAW_SIZE = 18;
const CARROT_DRAW_SIZE = 11;
const PLATFORM_TILE = 16;
const PLATFORM_THICKNESS = 8;

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  lifeMs: number;
  maxLifeMs: number;
  color: string;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  lifeMs: number;
  maxLifeMs: number;
}

export class Renderer {
  private readonly ctx: CanvasRenderingContext2D;
  private scale = 1;
  private offsetX = 0;
  private offsetY = 0;
  private totalMs = 0;
  private shakeMs = 0;
  private shakeMagnitude = 0;
  private goldPulseMs = 0;
  private particles: Particle[] = [];
  private floatingTexts: FloatingText[] = [];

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
    this.scale = Math.min(this.canvas.width / LEVEL_WIDTH, this.canvas.height / LEVEL_HEIGHT);
    this.offsetX = Math.floor((this.canvas.width - LEVEL_WIDTH * this.scale) / 2);
    this.offsetY = Math.floor((this.canvas.height - LEVEL_HEIGHT * this.scale) / 2);
  }

  handleEvents(events: GameEvent[]): void {
    for (const event of events) {
      switch (event.type) {
        case "carrot-collected":
          this.burst(event.x, event.y, event.gold ? "#ffd23f" : "#ff9f5a", event.gold ? 10 : 5);
          this.floatText(event.x, event.y, `+${event.points}`, event.gold ? "#ffd23f" : "#eef3ff");
          if (event.gold) {
            this.goldPulseMs = 500;
            this.shakeMs = 180;
            this.shakeMagnitude = 3;
          }
          break;
        case "robot-defeated":
          this.burst(event.x, event.y, "#ff9d9d", 6);
          this.floatText(event.x, event.y, "+300", "#ff9d9d");
          break;
        case "life-lost":
          this.shakeMs = 260;
          this.shakeMagnitude = 5;
          break;
        default:
          break;
      }
    }
  }

  private burst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const speed = 40 + Math.random() * 40;
      this.particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, lifeMs: 420, maxLifeMs: 420, color });
    }
  }

  private floatText(x: number, y: number, text: string, color: string): void {
    this.floatingTexts.push({ x, y, text, color, lifeMs: 700, maxLifeMs: 700 });
  }

  render(engine: GameEngine, dtMs: number): void {
    this.totalMs += dtMs;
    this.tick(dtMs);

    const { ctx } = this;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.fillStyle = "#0b0e1a";
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    if (this.goldPulseMs > 0) {
      ctx.fillStyle = `rgba(255, 210, 63, ${0.25 * (this.goldPulseMs / 500)})`;
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
    }

    ctx.save();
    if (this.shakeMs > 0) {
      const s = this.shakeMagnitude * (this.shakeMs / 260);
      ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
    }

    this.drawPlatforms();
    this.drawCarrots(engine);
    this.drawEnemies(engine);
    this.drawBunny(engine);
    this.drawParticles();
    this.drawFloatingTexts();

    ctx.restore();

    this.drawHud(engine);
  }

  private tick(dtMs: number): void {
    if (this.shakeMs > 0) this.shakeMs = Math.max(0, this.shakeMs - dtMs);
    if (this.goldPulseMs > 0) this.goldPulseMs = Math.max(0, this.goldPulseMs - dtMs);
    for (const p of this.particles) {
      p.x += p.vx * (dtMs / 1000);
      p.y += p.vy * (dtMs / 1000);
      p.lifeMs -= dtMs;
    }
    this.particles = this.particles.filter((p) => p.lifeMs > 0);
    for (const t of this.floatingTexts) {
      t.y -= 12 * (dtMs / 1000);
      t.lifeMs -= dtMs;
    }
    this.floatingTexts = this.floatingTexts.filter((t) => t.lifeMs > 0);
  }

  private worldToPx(x: number, y: number): { px: number; py: number } {
    return { px: this.offsetX + x * this.scale, py: this.offsetY + y * this.scale };
  }

  private drawSprite(sheetName: (typeof SHEET_NAMES)[number], clip: string, elapsedMs: number, worldX: number, worldY: number, worldSize: number): void {
    const sheet = this.sheets[sheetName];
    const frameIndex = sheet.frameForClip(clip, elapsedMs);
    const { sx, sy } = sheet.frameRect(frameIndex);
    const { px, py } = this.worldToPx(worldX, worldY);
    const size = worldSize * this.scale;
    this.ctx.drawImage(sheet.image, sx, sy, sheet.data.frameWidth, sheet.data.frameHeight, px, py, size, size);
  }

  private drawPlatforms(): void {
    for (const platform of PLATFORMS) {
      const tiles = Math.max(1, Math.round(platform.width / PLATFORM_TILE));
      for (let i = 0; i < tiles; i++) {
        const tx = platform.x + i * PLATFORM_TILE;
        const { px, py } = this.worldToPx(tx, platform.y);
        const w = PLATFORM_TILE * this.scale;
        const h = PLATFORM_THICKNESS * this.scale;
        const sheet = this.sheets.platform;
        const frameIndex = sheet.frameForClip("idle", 0);
        const { sx, sy } = sheet.frameRect(frameIndex);
        this.ctx.drawImage(sheet.image, sx, sy, sheet.data.frameWidth, sheet.data.frameHeight, px, py, w, h);
      }
    }
  }

  private drawCarrots(engine: GameEngine): void {
    for (const carrot of engine.carrots) {
      if (carrot.collected) continue;
      const x = carrot.x - CARROT_DRAW_SIZE / 2;
      const y = carrot.y - CARROT_DRAW_SIZE / 2;
      this.drawSprite("carrot", carrot.clipName(), this.totalMs, x, y, CARROT_DRAW_SIZE);
    }
  }

  private drawEnemies(engine: GameEngine): void {
    for (const enemy of engine.enemies) {
      if (!enemy.alive) continue;
      const x = enemy.x - ENEMY_DRAW_SIZE / 2;
      const y = enemy.y - ENEMY_DRAW_SIZE / 2;
      this.drawSprite("enemy", enemy.clipName(), enemy.animElapsedMs, x, y, ENEMY_DRAW_SIZE);
    }
  }

  private drawBunny(engine: GameEngine): void {
    const { bunny } = engine;
    if (bunny.invulnerableMs > 0 && Math.floor(this.totalMs / 90) % 2 === 0) return;
    const x = bunny.x - BUNNY_DRAW_SIZE / 2;
    const y = bunny.y - BUNNY_HEIGHT * 1.3;
    this.drawSprite("bunny", bunny.clipName(), bunny.animElapsedMs, x, y, BUNNY_DRAW_SIZE);
  }

  private drawParticles(): void {
    const { ctx } = this;
    for (const p of this.particles) {
      ctx.globalAlpha = Math.max(0, p.lifeMs / p.maxLifeMs);
      ctx.fillStyle = p.color;
      const { px, py } = this.worldToPx(p.x, p.y);
      const r = Math.max(1, 2 * this.scale);
      ctx.fillRect(px - r / 2, py - r / 2, r, r);
    }
    ctx.globalAlpha = 1;
  }

  private drawFloatingTexts(): void {
    const { ctx } = this;
    ctx.textAlign = "center";
    for (const t of this.floatingTexts) {
      ctx.globalAlpha = Math.max(0, t.lifeMs / t.maxLifeMs);
      ctx.fillStyle = t.color;
      ctx.font = `${Math.max(8, Math.floor(9 * this.scale))}px ${HUD_FONT}`;
      const { px, py } = this.worldToPx(t.x, t.y);
      ctx.fillText(t.text, px, py);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = "left";
  }

  private drawHud(engine: GameEngine): void {
    if (engine.state !== "countdown" && engine.state !== "playing") return;

    const { ctx } = this;
    const pad = Math.floor(8 * this.scale);
    ctx.save();
    ctx.font = `${Math.max(10, Math.floor(11 * this.scale))}px ${HUD_FONT}`;
    ctx.textBaseline = "top";
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillRect(0, 0, this.canvas.width, Math.floor(16 * this.scale));

    ctx.fillStyle = "#ffe08a";
    ctx.fillText(`★ ${formatScore(engine.score)}`, pad, pad);

    ctx.fillStyle = "#ff9f5a";
    ctx.textAlign = "center";
    ctx.fillText(`🥕 ${engine.carrotsRemaining} left`, this.canvas.width / 2, pad);

    ctx.fillStyle = "#ff9d9d";
    ctx.textAlign = "right";
    ctx.fillText(`♥ ${engine.lives}`, this.canvas.width - pad, pad);
    ctx.textAlign = "left";

    if (engine.state === "countdown") {
      ctx.textAlign = "center";
      ctx.font = `${Math.floor(28 * this.scale)}px ${HUD_FONT}`;
      ctx.fillStyle = "#ffffff";
      ctx.fillText(formatCountdown(engine.countdownRemainingMs), this.canvas.width / 2, this.canvas.height / 2 - 20 * this.scale);
      ctx.textAlign = "left";
    }
    ctx.restore();
  }
}
