import type { Spot } from "./town";
import { curve } from "./trail";

/** The road round the town, which is also a race track. It starts at the line, heading right. */
export const ROAD: readonly Spot[] = curve([
  [150, 125], [178, 125], [206, 125], [232, 125], [247, 119], [252, 105], [247, 90], [234, 79], [218, 75], [203, 79], [187, 74], [168, 67], [150, 69], [132, 68], [114, 72], [97, 74], [80, 75], [66, 79], [57, 89], [58, 102], [63, 112], [67, 119], [79, 125], [102, 125], [126, 125],
], true);
/** Half as wide as it is, kerbs and all. */
export const HALF = 7;
/** Two cars fit side by side, this far either side of the middle. */
export const LANE = 3.1;

const N = ROAD.length, wrap = (i: number) => ((i % N) + N) % N;
/** How far along the track every spot is. */
const ALONG = ROAD.reduce<number[]>((out, p, i) => { const q = ROAD[wrap(i - 1)]!; out.push(i ? out[i - 1]! + Math.hypot(p.x - q.x, p.z - q.z) : 0); return out; }, []);
export const LENGTH = ALONG[N - 1]! + Math.hypot(ROAD[0]!.x - ROAD[N - 1]!.x, ROAD[0]!.z - ROAD[N - 1]!.z);

export type Place = Spot & { /** Which way the track runs here. */ facing: number; /** How sharply it bends, to the left if above 0. */ bend: number };
/** A spot this far round, and this far to the right of the middle. */
export function placeAt(along: number, right = 0): Place {
  const want = ((along % LENGTH) + LENGTH) % LENGTH;
  let lo = 0, hi = N - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (ALONG[mid]! <= want) lo = mid; else hi = mid - 1; }
  const p = ROAD[lo]!, q = ROAD[wrap(lo + 1)]!, long = (lo === N - 1 ? LENGTH : ALONG[lo + 1]!) - ALONG[lo]!, t = long ? (want - ALONG[lo]!) / long : 0;
  const way = (i: number) => { const a = ROAD[wrap(i - 3)]!, b = ROAD[wrap(i + 3)]!; return Math.atan2(b.x - a.x, b.z - a.z); }, facing = way(lo), off = way(lo + 4) - way(lo - 4), bend = Math.atan2(Math.sin(off), Math.cos(off)) / 6;
  return { x: p.x + (q.x - p.x) * t - Math.cos(facing) * right, z: p.z + (q.z - p.z) * t + Math.sin(facing) * right, facing, bend };
}

/** Where on the track a spot is: how far round, and how far from the middle. `near` is a guess from last time, which saves looking everywhere. */
export function trackAt({ x, z }: Spot, near?: number): { along: number; far: number } {
  let best = 0, least = Infinity;
  const look = (i: number) => { const p = ROAD[wrap(i)]!, far = (p.x - x) ** 2 + (p.z - z) ** 2; if (far < least) { least = far; best = wrap(i); } };
  if (near !== undefined) { const i = Math.round((near / LENGTH) * N); for (let k = -26; k <= 26; k++) look(i + k); }
  if (least > 400) for (let i = 0; i < N; i++) look(i);
  return { along: ALONG[best]!, far: Math.sqrt(least) };
}

/** Where the cars line up, in the order they start. The last one is yours. */
export const GRID = [9, 18, 27, 36].map((back, i) => ({ along: LENGTH - back, right: i % 2 ? LANE : -LANE }));
