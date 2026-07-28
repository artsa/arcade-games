export interface SpriteClip {
  frames: number[];
  fps: number;
}

export interface SpriteSheetData {
  frameWidth: number;
  frameHeight: number;
  clips: Record<string, SpriteClip>;
}

/** Loads a pixel-art sprite sheet PNG + its JSON frame/clip metadata
 * (see CONTRIBUTING.md for the on-disk format). Identical loader to
 * bomberman/'s — no format changes needed for this game. */
export class SpriteSheet {
  private readonly columns: number;

  private constructor(
    readonly image: HTMLImageElement,
    readonly data: SpriteSheetData,
  ) {
    this.columns = Math.max(1, Math.floor(image.width / data.frameWidth));
  }

  static async load(pngUrl: string, jsonUrl: string): Promise<SpriteSheet> {
    const [image, data] = await Promise.all([loadImage(pngUrl), loadJson<SpriteSheetData>(jsonUrl)]);
    return new SpriteSheet(image, data);
  }

  frameRect(frameIndex: number): { sx: number; sy: number } {
    const col = frameIndex % this.columns;
    const row = Math.floor(frameIndex / this.columns);
    return { sx: col * this.data.frameWidth, sy: row * this.data.frameHeight };
  }

  frameForClip(clipName: string, elapsedMs: number): number {
    const clip = this.data.clips[clipName];
    if (!clip || clip.frames.length === 0) return 0;
    const frameDurationMs = 1000 / Math.max(1, clip.fps);
    const idx = Math.floor(elapsedMs / frameDurationMs) % clip.frames.length;
    return clip.frames[idx]!;
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load sprite image: ${url}`));
    img.src = url;
  });
}

async function loadJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to load sprite metadata: ${url}`);
  return (await response.json()) as T;
}
