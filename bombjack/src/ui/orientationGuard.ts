/** Full-viewport "rotate your device" overlay for portrait-only play,
 * matching the original vertical arcade-monitor layout this game is
 * inspired by. Fallback for browsers/contexts that don't honor the
 * manifest's orientation lock (notably iOS Safari outside standalone
 * mode). */
export class OrientationGuard {
  private readonly mql = window.matchMedia("(orientation: landscape)");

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
