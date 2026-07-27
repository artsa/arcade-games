export function formatClearTime(ms: number): string {
  const totalCentiseconds = Math.round(ms / 10);
  const minutes = Math.floor(totalCentiseconds / 6000);
  const seconds = Math.floor((totalCentiseconds % 6000) / 100);
  const centiseconds = totalCentiseconds % 100;
  const pad = (n: number, width = 2) => n.toString().padStart(width, "0");
  return `${pad(minutes, 1)}:${pad(seconds)}.${pad(centiseconds)}`;
}

export function formatCountdown(ms: number): string {
  return Math.max(0, Math.ceil(ms / 1000)).toString();
}
