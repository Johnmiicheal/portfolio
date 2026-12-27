import { HALF, LANE, LENGTH, placeAt } from "./circuit";

/** Nose to tail and wheel to wheel, with a hand's width to spare. */
export const LONG = 12.6, ACROSS = 5.9;

export type Spotted = { along: number; /** Right of the middle. */ right: number; speed: number };
export type Driver = Spotted & {
  /** Its best on the straight, and how much corner it dares to take. */
  readonly top: number; readonly nerve: number;
  /** The speed it would like, for the brake lights and the nose going down. */
  want: number;
  /** Which of the two lanes it keeps to when there are others about: -1 left, 1 right. */
  lane: -1 | 1;
};

/** How far ahead of `from` something is, or behind if below 0, the short way round. */
export const gapTo = (from: number, to: number) => { const d = (((to - from) % LENGTH) + LENGTH) % LENGTH; return d > LENGTH / 2 ? d - LENGTH : d; };
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));
const EDGE = HALF - ACROSS / 2;

/** As fast as every corner within braking distance allows. */
function nerveAt({ along, top, nerve }: Driver): number {
  let want = top;
  for (let look = 0; look < 48; look += 4) { const bend = Math.abs(placeAt(along + look).bend); if (bend > 0.004) want = Math.min(want, Math.sqrt((nerve * 0.62) / bend + look * 62)); }
  return want;
}

/**
 * Moves everybody on. Alone, a driver takes the racing line. With others about they keep to two lanes, change over to get past
 * somebody slower when the other lane is clear, and otherwise sit behind and wait. `stopAt` is a person on the road.
 */
export function drive(drivers: readonly Driver[], you: Spotted | null, seconds: number, go: boolean, stopAt: number | null) {
  const everybody: readonly Spotted[] = you ? [...drivers, you] : drivers;
  for (const d of drivers) {
    const others = everybody.filter((o) => o !== d).map((o) => ({ o, gap: gapTo(d.along, o.along) })), company = others.some(({ gap }) => Math.abs(gap) < 34);
    let want = go ? nerveAt(d) : 0, line = clamp(-placeAt(d.along + 16).bend * 60, -2.6, 2.6);
    if (stopAt !== null) { const gap = gapTo(d.along, stopAt); if (gap > 0 && gap < 34) want = Math.min(want, Math.max(0, (gap - 12) * 3)); }

    if (company) {
      const clear = (right: number, from: number, to: number) => !others.some(({ o, gap }) => Math.abs(o.right - right) < ACROSS - 0.1 && gap > from && gap < to);
      const reach = LONG + 6 + Math.max(0, d.speed) * 0.35, here = LANE * d.lane, there = -here;
      if (!clear(here, 0, reach) && clear(there, -LONG - 3, reach)) d.lane = d.lane === 1 ? -1 : 1;
      line = LANE * d.lane;
      for (const { o, gap } of others) {
        const apart = Math.abs(o.right - d.right);
        // Somebody in front, either now or by the time you have changed lanes.
        if (gap > 0 && gap < reach + 8 && (apart < ACROSS || Math.abs(o.right - line) < ACROSS - 0.1)) want = Math.min(want, Math.max(0, o.speed + (gap - LONG - 2) * 1.7));
        // Somebody alongside who is not keeping to a lane. Give them room, and let them go if there isn't any.
        if (Math.abs(gap) < LONG + 1 && Math.abs(o.right - line) < ACROSS) { line = clamp(o.right + (d.right >= o.right ? ACROSS : -ACROSS), -EDGE, EDGE); if (Math.abs(line - o.right) < ACROSS - 0.3 && gap > -3) want = Math.min(want, Math.max(0, o.speed - 8)); }
      }
    }
    d.want = want;
    d.speed = Math.max(0, d.speed + clamp(want - d.speed, -96 * seconds, 30 * seconds));
    d.along += d.speed * seconds;
    const sideways = 8.5 * Math.min(1, d.speed / 18) * seconds;
    d.right += clamp(line - d.right, -sideways, sideways);
  }
  // Whatever else happens, no two of them are ever in the same place: whoever is behind gives way.
  for (const a of drivers) for (const b of drivers) {
    const gap = gapTo(a.along, b.along);
    if (a === b || gap < 0 || gap >= LONG || Math.abs(a.right - b.right) >= ACROSS - 0.2) continue;
    a.along -= Math.min(LONG - gap, 26 * seconds); a.speed = Math.min(a.speed, b.speed * 0.92);
  }
}
