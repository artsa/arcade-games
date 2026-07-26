import { COLS, ROWS, type RoundMapData } from "./types";

const TOTAL_ROUNDS = 16;

function roundFile(round: number): string {
  // Rounds loop indefinitely past 16 (DESIGN.md §3.7 "endless mode").
  const wrapped = ((round - 1) % TOTAL_ROUNDS) + 1;
  // Files live in public/maps/ — resolve against Vite's configured base so
  // this works both in dev (served from "/") and once deployed under a
  // subpath (e.g. GitHub Pages' "/pengo/").
  return `${import.meta.env.BASE_URL}maps/round-${String(wrapped).padStart(2, "0")}.json`;
}

function assertValidShape(data: RoundMapData, round: number): void {
  if (data.cols !== COLS || data.rows !== ROWS) {
    throw new Error(
      `Map for round ${round} has wrong dimensions: ${data.cols}x${data.rows}, expected ${COLS}x${ROWS}`,
    );
  }
  if (data.tiles.length !== ROWS || data.tiles.some((row) => row.length !== COLS)) {
    throw new Error(`Map for round ${round} tiles array does not match ${COLS}x${ROWS}`);
  }
}

const cache = new Map<number, RoundMapData>();

export async function loadRoundMap(round: number): Promise<RoundMapData> {
  const wrapped = ((round - 1) % TOTAL_ROUNDS) + 1;
  const cached = cache.get(wrapped);
  if (cached) return cached;

  const response = await fetch(roundFile(round));
  if (!response.ok) {
    throw new Error(`Failed to load map for round ${round}: ${response.status}`);
  }
  const data = (await response.json()) as RoundMapData;
  assertValidShape(data, round);
  cache.set(wrapped, data);
  return data;
}

/** How many "loops" through the 16 base rounds have completed — used to
 * scale difficulty further in endless mode (DESIGN.md §3.7). */
export function loopIndexForRound(round: number): number {
  return Math.floor((round - 1) / TOTAL_ROUNDS);
}

export { TOTAL_ROUNDS };
