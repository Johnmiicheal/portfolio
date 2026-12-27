import { CatmullRomCurve3, Vector3 } from "three";
import { PLATE } from "./parts";
import { apart, MERGE } from "./places/braze";

/** Where the track is, which way it runs, and which way is up for something standing on it. */
export type Rail = { p: Vector3; along: Vector3; up: Vector3 };
/** Which of the two lines it comes in on. */
export type Way = "red" | "blue";
type Point = readonly [x: number, y: number, z: number];

/** The corner of the land it stands on. The town puts Braze there. */
export const YARD = { x: 224, z: 32 };
/** How far apart the measured points are, and how high the middle of a rail is where the track lies on the ground. */
const EVERY = 0.5, LOW = 5 * PLATE - 0.24;
/** How hard things fall here. Slower than the bricks do, so there is time to watch. */
const PULL = 21;

const RIGHT = YARD.x + MERGE.long, FRONT = YARD.z + MERGE.z;
/** All the way over, heading left, landing nearer the front than it started. It stands behind the signal box, taller than its roof. */
const LOOP = { x: 236, low: 5.4, z: 15, wide: 7.8, over: 7.5 };
const loop: readonly Point[] = Array.from({ length: 13 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return [LOOP.x - Math.sin(a) * LOOP.wide, LOOP.low + (1 - Math.cos(a)) * LOOP.wide, LOOP.z + (i / 12) * LOOP.over]; });

/** Off the merge to the right, up the hill at the back, down, over, and round to the left, where it has to choose a line. */
const round = (way: Way): Point[] => {
  const side = way === "red" ? -1 : 1, enter = FRONT + side * apart(0), from = 24.5, r = (enter - from) / 2;
  return [
    ...Array.from({ length: MERGE.long / 2 + 1 }, (_, i): Point => [YARD.x + i * 2, LOW, FRONT + side * apart(i * 2)]),
    [256, LOW + 0.3, 42.4], [261.5, 3.4, 39.4], [265, 6.2, 34.6], [266, 10.2, 29], [266, 14.8, 23], [265, 19.4, 17], [261.6, 23, 12.4], [256.4, 24.2, 10.6], [251.4, 21, 10.8], [247.4, 13.8, 12], [243, 7.4, 13.6],
    ...loop,
    [228.6, 5.8, 23.4], [222, 7, from],
    ...[7, 5.2, 3.2, LOW + 0.15].map((y, i): Point => { const a = ((i + 1) / 5) * Math.PI; return [222 - Math.sin(a) * r, y, from + r - Math.cos(a) * r]; }),
  ];
};

export class Track {
  readonly rails: readonly Rail[];
  readonly length: number;
  /** The end of the part that lies on the ground, the top of the hill, and where red and blue part. */
  readonly ground: number;
  readonly crest: number;
  readonly fork: number;
  /** The upside down part, so nobody puts a post under it. */
  readonly over: readonly [from: number, to: number];

  constructor(readonly way: Way) {
    const curve = new CatmullRomCurve3(round(way).map((p) => new Vector3(...p)), true, "centripetal");
    curve.arcLengthDivisions = 3000;
    this.length = curve.getLength();
    const n = Math.round(this.length / EVERY), spots = curve.getSpacedPoints(n).slice(0, n), at = (i: number) => spots[((i % n) + n) % n]!, far = (i: number) => (i / n) * this.length;
    const nearest = (to: Point) => { const p = new Vector3(...to); return spots.reduce((best, s, i) => s.distanceTo(p) < spots[best]!.distanceTo(p) ? i : best, 0); };
    const top = spots.reduce((best, p, i) => p.y > spots[best]!.y ? i : best, 0), from = nearest(loop[0]!), to = nearest(loop[12]!);
    this.ground = far(spots.findIndex((p) => p.x >= RIGHT - 0.2));
    this.crest = far(top); this.over = [far(from), far(to)];
    this.fork = far(spots.findIndex((p, i) => i > to && p.x <= 223));
    // Up is the way it is pushed: into the corners, and in the loop towards the middle of it. Hills don't count, or every crest would turn it over.
    const lean = spots.map((p, i) => {
      const push = at(i + 4).clone().addScaledVector(p, -2).add(at(i - 4)).divideScalar((4 * EVERY) ** 2), inside = Math.max(0, Math.min(1, (i - from) / 6 + 0.5, (to - i) / 6 + 0.5));
      return new Vector3(push.x, 0, push.z).multiplyScalar(p.y < LOW + 0.4 ? 0 : i < top ? 40 : 110).setY(PULL).normalize().lerp(push.normalize(), inside);
    });
    this.rails = spots.map((p, i) => {
      const along = at(i + 1).clone().sub(at(i - 1)).normalize(), up = new Vector3();
      for (let k = -5; k <= 5; k++) up.add(lean[(i + k + n) % n]!);
      return { p, along, up: up.addScaledVector(along, -up.dot(along)).normalize() };
    });
  }

  /** The track this far from where the merge begins. */
  at(far: number): Rail {
    const n = this.rails.length, x = ((((far % this.length) + this.length) % this.length) / this.length) * n, i = Math.floor(x) % n, t = x - Math.floor(x), a = this.rails[i]!, b = this.rails[(i + 1) % n]!;
    return { p: a.p.clone().lerp(b.p, t), along: a.along.clone().lerp(b.along, t).normalize(), up: a.up.clone().lerp(b.up, t).normalize() };
  }
}
export const TRACKS: Readonly<Record<Way, Track>> = { red: new Track("red"), blue: new Track("blue") };

/** A stack of round bricks under the track. `far` is where along it, `top` how many plates up it ends. */
export type Post = { way: Way; far: number; x: number; z: number; foot: number; top: number };
/** How far below the middle of the rails the underside is, and how far apart posts like to be. */
const UNDER = 1.1, SPACED = 7.5;

/** Puts posts wherever there is ground to stand on and no other track in between. What both lines use only gets them once. */
export function posts(level: (x: number, z: number) => number, taken: (x: number, z: number) => boolean): Post[] {
  const out: Post[] = [], every = Object.values(TRACKS).flatMap((t) => t.rails.map((r) => r.p));
  for (const track of Object.values(TRACKS)) {
    let last = -SPACED;
    for (let far = track.way === "red" ? track.ground + 3 : track.fork + 9; far < track.length - 1; far += EVERY) {
      if (far - last < SPACED || (far > track.over[0] - 1 && far < track.over[1] + 1)) continue;
      const { p, up } = track.at(far), x = Math.round(p.x - 1), z = Math.round(p.z - 1), feet = [0, 1].flatMap((i) => [0, 1].map((j) => level(x + i, z + j))), foot = feet[0]!, top = Math.floor((p.y - UNDER) / PLATE);
      if (up.y < 0.6 || top - foot < 1 || !foot || feet.some((f) => f !== foot) || [0, 1].some((i) => [0, 1].some((j) => taken(x + i, z + j)))) continue;
      if (every.some((q) => q.y < p.y - 2.4 && Math.hypot(q.x - x - 1, q.z - z - 1) < 3.4) || out.some((o) => Math.abs(o.x - x) < 3 && Math.abs(o.z - z) < 3)) continue;
      out.push({ way: track.way, far, x, z, foot, top });
      last = far;
    }
  }
  return out;
}

/** Whether a spot on the ground is under the track, or right beside it. */
export const underTrack = (x: number, z: number, room = 3) => x > 200 && x < 276 && z < 60 && Object.values(TRACKS).some((t) => t.rails.some(({ p }) => Math.hypot(p.x - x, p.z - z) < room));

/** Where the engine stands between rounds: just past the merge, on the green. */
const REST = 20, WAIT = 6, CLIMB = 8;

/** One train. It goes round, comes back on the other line than last time, and always leaves on the same one. */
export class Train {
  way: Way = "red";
  /** Where the middle of its engine is. */
  far = REST;
  speed = 0;
  standing = true;
  private since = 0;
  /** It has already picked its line for this round. */
  private chosen = false;

  /** Off it goes, without waiting any longer. */
  go() { if (this.standing) this.since = WAIT; }

  /** `blocked` is somebody on the line in front of it. */
  step(seconds: number, blocked = false) {
    const track = TRACKS[this.way], before = this.far;
    this.since += seconds;
    if (this.standing) { if (this.since < WAIT || blocked) return; this.standing = false; }
    const left = (before < REST ? REST : track.length + REST) - before;
    if (blocked) this.speed = Math.max(0, this.speed - 30 * seconds);
    else if (before >= REST && before < track.crest) this.speed += (CLIMB - this.speed) * (1 - Math.exp(-1.6 * seconds));
    // Down by itself, and never so slow that it could stop halfway round.
    else this.speed = Math.min(Math.max(5, this.speed - (PULL * track.at(before).along.y + this.speed * 0.04) * seconds), Math.sqrt(2 * 11 * Math.max(0, left)) + 0.4);
    this.far += this.speed * seconds;
    // On the way down there is only one line, so nobody sees it make up its mind.
    if (before < track.over[0] && this.far >= track.over[0] && !this.chosen) { this.way = this.way === "red" ? "blue" : "red"; this.chosen = true; }
    const { length } = TRACKS[this.way];
    if (this.far >= length) { this.far -= length; this.chosen = false; }
    if (before < REST && this.far >= REST) { this.far = REST; this.speed = 0; this.standing = true; this.since = 0; }
  }
}
