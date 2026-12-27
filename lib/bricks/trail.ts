import type { Ground } from "./ground";
import type { Color } from "./parts";
import type { Spot } from "./town";

/** Spots about a stud apart along a line, the way a hand would draw it through a few points. */
export function curve(points: readonly (readonly [number, number])[], closed = false): Spot[] {
  const n = points.length, at = (i: number) => closed ? points[(i + n) % n]! : points[Math.max(0, Math.min(n - 1, i))]!, out: Spot[] = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], steps = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) * 1.4);
    const mix = (k: 0 | 1, t: number) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3);
    for (let s = 0; s < steps; s++) out.push({ x: mix(0, s / steps), z: mix(1, s / steps) });
  }
  if (!closed) out.push({ x: at(n - 1)[0], z: at(n - 1)[1] });
  return out;
}

/** Paves a line this many studs wide, wherever the land is at `level`. The paint knows how far along it is and how far off the middle. */
export function pave(ground: Ground, line: readonly Spot[], wide: number, level: number, paint: (along: number, off: number) => Color) {
  const near = new Map<number, { far: number; along: number; off: number }>(), r = wide / 2;
  let along = 0;
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)]!, b = line[Math.min(line.length - 1, i + 1)]!, long = Math.hypot(b.x - a.x, b.z - a.z) || 1, tx = (b.x - a.x) / long, tz = (b.z - a.z) / long;
    if (i) along += Math.hypot(p.x - a.x, p.z - a.z);
    for (let z = Math.floor(p.z - r - 1); z <= p.z + r + 1; z++) for (let x = Math.floor(p.x - r - 1); x <= p.x + r + 1; x++) {
      const dx = x + 0.5 - p.x, dz = z + 0.5 - p.z, far = Math.hypot(dx, dz), key = z * ground.w + x;
      if (far <= r && far < (near.get(key)?.far ?? Infinity) && ground.at(x, z)?.level === level) near.set(key, { far, along: along + dx * tx + dz * tz, off: dx * tz - dz * tx });
    }
  });
  for (const [key, { along, off }] of near) ground.set(key % ground.w, Math.floor(key / ground.w), { level, color: paint(along, off), smooth: true });
}

/** The spot on some lines that is nearest to one place, among those that pass the test. */
export function nearest(lines: readonly (readonly Spot[])[], to: Spot, fits: (spot: Spot) => boolean = () => true): Spot {
  let best = lines[0]![0]!, least = Infinity;
  for (const line of lines) for (const p of line) { const far = Math.hypot(p.x - to.x, p.z - to.z); if (far < least && fits(p)) { least = far; best = p; } }
  return best;
}
