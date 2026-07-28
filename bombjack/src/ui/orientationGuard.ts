/** Full-viewport "rotate your device" overlay for landscape-only play —
 * the inverse of bomberman/'s guard (this game is landscape-only, §2
 * DESIGN.md, since a wide screen of platforms needs the width). Fallback
 * for browsers/contexts that don't honor the manifest's orientation lock
 * (notably iOS Safari outside standalone mode). */
export class OrientationGuard {
  private readonly mql = window.matchMedia("(orientation: portrait)");

  constructor(private readonly overlay: HTMLElement) {
    this.update();
    this.mql.addEventListener("change", () => this.update());
    window.addEventListener("resize", () => this.update());
  }

  get isBlocking(): boolean {
    return this.mql.matches;
  }

  private update(): void {
    this.overlay.hidden = !this.mql.matches;
  }
}
