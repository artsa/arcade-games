export function formatScore(score: number): string {
  return score.toLocaleString("en-US");
}

export function formatCountdown(ms: number): string {
  return Math.max(0, Math.ceil(ms / 1000)).toString();
}
