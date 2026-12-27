import { Quaternion, Vector3 } from "three";
import { boxOf, BRICK, type Color, dice, type Part, PLATE } from "./parts";
import { type Angle, corners, type Rig, type View } from "./rig";
import type { Town } from "./town";
import type { Brick, World } from "./world";

/** Moves a brick for show. The world still has it where it was. `apart` means it leaves its neighbours, so its studs show. */
export type Shift = { by: Vector3; spin?: Quaternion; apart?: boolean };

/** When things happen, in seconds. */
const COURSE = 0.05, ACROSS = 0.34, FALL = 0.5, EXTRAS = 1.15;
const RELEASE = 2.05, IMPACT = 2.95, DONE = IMPACT + 2.4;
/** Speed the name is thrown up with before it comes down. */
const TOSS = 30;
/** How high and how long each bounce is. */
const BOUNCES = [[13, 0.62], [3.4, 0.32], [0.8, 0.16]] as const;
/** How far apart the courses rattle at the top of a bounce, as a share of its height. */
const RATTLE = 0.55;
/** How fast the thump travels through the town, and how far it lifts things. */
const WAVE = { speed: 190, high: 2.4, fade: 110, hop: 0.36 };
/** Seen from a corner at first, so you see how deep the letters are, swinging round to the front as they come down. */
const CORNER: Angle = { yaw: -0.52, pitch: 0.36 }, SWING = 0.2, FRONT: Angle = { yaw: 0, pitch: 0.32 };
const PAINT: readonly Color[] = ["red", "yellow", "azure", "lime", "magenta", "orange", "blue", "green"];

const UP = new Vector3(0, 1, 0);
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const inOut = (t: number) => t * t * (3 - 2 * t);

/** Bricks nobody found a place for, balanced on top of the letters. */
export function leftovers(name: readonly Part[]): { cell: Part; at: Vector3; turned: number }[] {
  const roll = dice(23), box = boxOf(name), top = new Map<number, number>();
  for (const p of name) for (let x = p.x; x < p.x + p.w; x++) top.set(x, Math.max(top.get(x) ?? 0, p.y + p.h));
  const out: { cell: Part; at: Vector3; turned: number }[] = [];
  for (let tries = 0; out.length < 36 && tries < 2000; tries++) {
    const w = 2 + Math.floor(roll() * 4), h = roll() < 0.85 ? BRICK : 1, x = box.x0 + Math.floor(roll() * (box.x1 - box.x0 - w));
    const under = Array.from({ length: w }, (_, i) => top.get(x + i)), floor = under[0];
    // All on one level, on something, and never more than two high.
    if (floor === undefined || floor > box.y1 + BRICK || under.some((y) => y !== floor)) continue;
    out.push({
      cell: { kind: "brick", color: PAINT[out.length % PAINT.length]!, x: 0, y: 0, z: 0, w, d: roll() < 0.4 ? 3 : 2, h, turn: 0 },
      at: new Vector3(x + w / 2, (floor + h / 2) * PLATE + 0.05, (box.z0 + box.z1) / 2 + (roll() - 0.5)), turned: (roll() - 0.5) * 0.9,
    });
    for (let i = 0; i < w; i++) top.set(x + i, floor + h);
  }
  return out;
}

type Letter = { foot: Vector3; delay: number; lift: number; lean: number };
type Piece = { brick: Brick; letter: Letter; row: number; lands: number; axis: Vector3; angle: number };
type Extra = Piece & { at: Vector3; turned: Quaternion; free: number };

/**
 * How the page opens. The name on the hill comes together brick by brick in the empty blue, high above everything, then
 * drops onto the island and bounces. It is the same name all along: only where it is drawn changes.
 */
export class Opening {
  private t = 0;
  private readonly pieces: Piece[];
  private readonly extras: Extra[];
  private readonly rest: { brick: Brick; delay: number; high: number }[];
  private readonly shifts = new Map<Brick, Shift>();
  private readonly roll = dice(31);
  /** How far above the hill the name comes together, how far above that its bricks start, and how high the camera is now. */
  private high = 100;
  private sky = 100;
  private trail = 100;
  private readonly name: readonly Vector3[];
  /** Everything that has to stay out of the first picture. */
  private readonly around: readonly Vector3[];
  private close: View;
  private landing: View;
  private hit = false;
  /** The middle of the name, wherever it is drawn. */
  readonly centre = new Vector3();

  constructor(private readonly world: World, private readonly rig: Rig, town: Town, private readonly onHit: (force: number) => void) {
    const { roll } = this, name = town.sets.get("about")!, box = boxOf(name);
    const mine = world.bricks.filter((b) => b.from === "about");

    // Letters are what is left when you cut the name wherever a column is empty.
    const full = new Set(name.flatMap((p) => Array.from({ length: p.w }, (_, i) => p.x + i))), letters: { x0: number; x1: number }[] = [];
    for (let x = box.x0; x < box.x1; x++) if (full.has(x)) { const last = letters.at(-1); if (last?.x1 === x) last.x1++; else letters.push({ x0: x, x1: x + 1 }); }
    const feet = letters.map(({ x0, x1 }, i): Letter & { x0: number; x1: number } => ({
      x0, x1, foot: new Vector3((x0 + x1) / 2, box.y0 * PLATE, (box.z0 + box.z1) / 2),
      delay: Math.abs(i - (letters.length - 1) / 2) * 0.022, lift: 0.75 + roll() * 0.5, lean: (i % 2 ? 1 : -1) * (0.035 + roll() * 0.05),
    }));
    const letterAt = (x: number) => feet.find((l) => x >= l.x0 && x <= l.x1) ?? feet[0]!;
    const piece = (brick: Brick, x: number, row: number, lands: number): Piece => ({
      brick, letter: letterAt(x), row, lands, axis: new Vector3(roll() - 0.5, (roll() - 0.5) * 0.5, roll() - 0.5).normalize(), angle: 0.7 + roll() * 1.6,
    });
    const across = (x: number) => ((x - box.x0) / (box.x1 - box.x0)) * ACROSS;
    this.pieces = mine.map((b) => { const row = (b.cell.y - box.y0) / 3; return piece(b, b.p.x, row, row * COURSE + across(b.p.x) + roll() * 0.05); });

    this.extras = leftovers(name).map(({ cell, at, turned }, i) => {
      const brick = world.addBrick(cell, null, { drop: at.clone() });
      return { ...piece(brick, at.x, 14, EXTRAS + across(at.x) + roll() * 0.3), at, turned: new Quaternion().setFromAxisAngle(UP, turned), free: i % 3 === 2 ? BOUNCES[0][1] : 0 };
    });
    this.rest = world.bricks.filter((b) => b.from !== "about" && !("drop" in b.home)).map((brick) => {
      const far = Math.max(0, brick.p.z - box.z1) + Math.abs(brick.p.x - (box.x0 + box.x1) / 2) * 0.12;
      return { brick, delay: far / WAVE.speed, high: WAVE.high * Math.exp(-far / WAVE.fade) * (0.35 + brick.p.y / 22) };
    });
    this.name = corners(box);
    this.around = corners({ x0: town.sea.x0 - 10, x1: town.sea.x1 + 10, y0: 0, y1: 48 / PLATE, z0: town.sea.z0 - 4, z1: town.sea.z1 });
    this.close = this.landing = { eye: new Vector3(), ...FRONT };
  }

  /** Works out where to look from, for a window this big. */
  aim(width: number, height: number) {
    const { rig } = this, side = width * 0.07;
    this.close = rig.aim(this.name, { ...CORNER, insets: { left: side, right: side, top: height * 0.1, bottom: height * 0.1 } });
    this.landing = rig.aim(this.name, { ...FRONT, insets: { left: width * 0.1, right: width * 0.1, top: height * 0.2, bottom: 0 }, fill: "width" });
    // High enough that the island is below the bottom of the picture, and bricks that haven't fallen yet are above the top.
    this.high = 80;
    while (this.high < 600 && this.around.some((p) => rig.shows(this.close, p.clone().setY(p.y - this.high)))) this.high += 10;
    this.sky = this.close.eye.distanceTo(this.name[0]!) * 0.85;
    if (this.t < RELEASE) this.trail = this.high;
    this.look();
  }
  /** The view of the landing, to draw once in advance. */
  get last() { return this.landing; }

  /** The camera is still following the name. */
  get flying() { return this.t < IMPACT + 0.85; }
  /** The name is too far up for the sun to light it and the island at once. */
  get up() { return this.y > 45; }

  /** Straight to the landing. */
  skip() { this.t = Math.max(this.t, IMPACT - 0.12); }

  /** How far above the hill the name is, before it first touches it. */
  private get y() {
    const s = this.t - RELEASE, whole = IMPACT - RELEASE;
    if (s <= 0) return this.high;
    if (s >= whole) return 0;
    return this.high + TOSS * s - ((this.high + TOSS * whole) / whole ** 2) * s * s;
  }

  /** Where one letter is in its bounces, as a height and how far through that bounce it is. */
  private bounce({ delay, lift }: Letter): { y: number; lean: number } {
    let s = this.t - IMPACT - delay;
    for (const [high, long] of BOUNCES) {
      if (s < 0) break;
      if (s < long) { const k = s / long, arc = 4 * k * (1 - k); return { y: high * lift * arc, lean: arc * (high / BOUNCES[0][0]) }; }
      s -= long;
    }
    return { y: 0, lean: 0 };
  }

  private shiftOf(p: Piece, home: Vector3): Shift {
    const { letter } = p, by = new Vector3(0, this.y, 0);
    if (this.t < RELEASE) {
      const k = clamp((this.t - p.lands) / FALL), after = this.t - p.lands - FALL;
      if (k < 1) return { by: by.setY(this.y + this.sky * (1 - k * k)), spin: new Quaternion().setFromAxisAngle(p.axis, p.angle * (1 - k)) };
      // Hits, gives a little, and sits.
      return { by: by.setY(this.y + (after < 0.14 ? 0.55 * Math.sin((Math.PI * after) / 0.14) : 0)) };
    }
    if (this.t < IMPACT) return { by };
    const { y, lean } = this.bounce(letter);
    if (!y) return { by };
    const spin = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), letter.lean * lean), arm = home.clone().sub(letter.foot);
    by.copy(arm).applyQuaternion(spin).sub(arm);
    by.y += y * (1 + (RATTLE * p.row) / 14);
    return { by, spin };
  }

  private look() {
    const { rig, close, landing } = this, mix = (a: number, b: number, k: number) => a + (b - a) * k;
    const s = inOut(clamp((this.t - RELEASE - 0.06) / (IMPACT - RELEASE)));
    // Circles the name slowly while it comes together, so you see round the sides of it, then falls after it.
    const turn = -SWING * (1 - clamp(this.t / RELEASE)), middle = this.name[0]!.clone().add(this.name.at(-1)!).multiplyScalar(0.5);
    const away = close.eye.clone().sub(middle).applyAxisAngle(UP, turn), front = landing.eye.clone().sub(middle);
    const round = mix(Math.atan2(away.x, away.z), Math.atan2(front.x, front.z), s), out = mix(Math.hypot(away.x, away.z), Math.hypot(front.x, front.z), s);
    const eye = new Vector3(Math.sin(round) * out, mix(away.y, front.y, s) + this.trail, Math.cos(round) * out).add(middle);
    rig.go({ eye, yaw: mix(close.yaw + turn, landing.yaw, s), pitch: mix(close.pitch, landing.pitch, s) });
    rig.jump();
    this.centre.set((this.name[0]!.x + this.name.at(-1)!.x) / 2, this.y + 10, this.name[0]!.z);
  }

  shift = (b: Brick) => this.shifts.get(b);
  /** One of the leftovers, which stays out of the world until it is shaken off. */
  holds = (b: Brick) => this.extras.some((e) => e.brick === b);

  /** Moves the opening on. Says whether it is over. */
  update(seconds: number): boolean {
    this.t += seconds;
    // The camera drops with the name, a little behind it, so the name is always in the picture and you still feel it go.
    this.trail += (this.y - this.trail) * (1 - Math.exp(-15 * seconds));
    if (this.flying) this.look();
    const { t, shifts, world } = this;

    if (t >= IMPACT && !this.hit) { this.hit = true; world.calm(6); this.rig.jolt(1.5); this.onHit(1); }

    for (const b of shifts.keys()) b.moved = true;
    shifts.clear();
    if (t > DONE) return true;

    if (t < IMPACT + 1.3) for (const p of this.pieces) { shifts.set(p.brick, { ...this.shiftOf(p, p.brick.p), apart: true }); p.brick.moved = true; }
    for (const e of this.extras) {
      if (e.brick.where.at !== "air") continue;
      const { by, spin } = this.shiftOf(e, e.at);
      e.brick.p.copy(e.at).add(by);
      e.brick.q.copy(e.turned); if (spin) e.brick.q.premultiply(spin);
      e.brick.moved = true;
      if (t >= IMPACT + e.letter.delay + e.free) this.letGo(e);
    }
    if (t >= IMPACT) for (const { brick, delay, high } of this.rest) {
      const s = t - IMPACT - delay, k = s / WAVE.hop, again = (s - WAVE.hop) / (WAVE.hop * 0.5);
      const y = k > 0 && k < 1 ? high * Math.sin(Math.PI * k) : again > 0 && again < 1 ? high * 0.2 * Math.sin(Math.PI * again) : 0;
      if (y) { shifts.set(brick, { by: new Vector3(0, y, 0) }); brick.moved = true; }
    }
    return false;
  }

  /** Shakes one off, up and out over the town. From here on it is a loose brick like any other. */
  private letGo({ brick }: Extra) {
    const { roll } = this;
    this.world.toss(brick, new Vector3((roll() - 0.5) * 44, 20 + roll() * 28, 14 + roll() * 46), new Vector3((roll() - 0.3) * 14, (roll() - 0.5) * 12, (roll() - 0.5) * 14));
  }
}
