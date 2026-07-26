/** Simple placeholder intermission animations (DESIGN.md §3.7, §8 non-goals
 * — these stand in for the original's 6 hand-animated cartoons). Drawn
 * with plain canvas shapes, independent of the sprite sheets, and picked
 * in rotation. Returns a stop function to cancel the animation loop. */

type Skit = (ctx: CanvasRenderingContext2D, t: number, w: number, h: number) => void;

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * Math.min(1, Math.max(0, t));
}

const skitChaseAcrossScreen: Skit = (ctx, t, w, h) => {
  const cycle = (t / 2200) % 1;
  const pengoX = lerp(-20, w + 20, cycle);
  const beeX = lerp(-50, w - 10, cycle);
  const groundY = h * 0.72;

  drawPengoBlob(ctx, pengoX, groundY);
  drawBeeBlob(ctx, beeX, groundY - 6 + Math.sin(t / 120) * 3);
};

const skitBounceIceBlock: Skit = (ctx, t, w, h) => {
  const groundY = h * 0.72;
  const bounce = Math.abs(Math.sin(t / 380)) * 14;
  const iceX = w * 0.55;

  ctx.fillStyle = "#bfe3ff";
  ctx.strokeStyle = "#6ea3d6";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(iceX - 12, groundY - 24 - bounce, 24, 24, 4);
  ctx.fill();
  ctx.stroke();

  drawPengoBlob(ctx, w * 0.3 + Math.sin(t / 500) * 6, groundY);
};

const skitEggHatch: Skit = (ctx, t, w, h) => {
  const groundY = h * 0.72;
  const wobble = Math.sin(t / 160) * (t % 2000 > 1500 ? 4 : 1);

  ctx.fillStyle = "#eef3ff";
  ctx.strokeStyle = "#12101c";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(w * 0.5 + wobble, groundY - 14, 16, 20, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  drawPengoBlob(ctx, w * 0.2, groundY);
};

const SKITS: Skit[] = [skitChaseAcrossScreen, skitBounceIceBlock, skitEggHatch];

function drawPengoBlob(ctx: CanvasRenderingContext2D, x: number, groundY: number): void {
  ctx.fillStyle = "#407ac9";
  ctx.strokeStyle = "#0c101c";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, groundY - 14, 14, 18, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#eef3ff";
  ctx.beginPath();
  ctx.ellipse(x, groundY - 8, 8, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffb03b";
  ctx.fillRect(x - 6, groundY - 1, 5, 3);
  ctx.fillRect(x + 1, groundY - 1, 5, 3);
}

function drawBeeBlob(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = "#ffd64f";
  ctx.strokeStyle = "#0c101c";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, y, 12, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(x - 12, y - 2, 24, 3);
}

export function runIntermission(canvas: HTMLCanvasElement): () => void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};

  const skit = SKITS[Math.floor(Math.random() * SKITS.length)]!;
  let raf = 0;
  const start = performance.now();

  const frame = (now: number) => {
    const t = now - start;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#05070f";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    skit(ctx, t, canvas.width, canvas.height);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  return () => cancelAnimationFrame(raf);
}
