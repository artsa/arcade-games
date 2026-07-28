// "Game mode" per DESIGN.md §2: prefer the standalone home-screen app
// (zero browser chrome); fall back to the Fullscreen API when running in
// a regular browser tab. Identical to bomberman/'s gameMode.ts.

interface NavigatorStandalone extends Navigator {
  standalone?: boolean;
}

export function isStandalone(): boolean {
  if (window.matchMedia("(display-mode: standalone)").matches) return true;
  return (navigator as NavigatorStandalone).standalone === true;
}

/** Call from within a user-gesture handler (e.g. "Tap to Play"). */
export function requestFullscreenIfNeeded(el: HTMLElement): void {
  if (isStandalone()) return;
  if (document.fullscreenElement) return;
  el.requestFullscreen?.().catch(() => {
    // Best-effort — some browsers/contexts refuse; gameplay still works
    // inside the regular tab.
  });
}
