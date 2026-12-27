import { describe, expect, test } from "bun:test";
import { Vector3 } from "three";
import { CORD, type Cord, type CordPlace, createCord } from "./cord";

// The phone box's own numbers, as lib/contact/phonebox.ts lays it out.
const HALF = 3, FLOOR = 0.9, TOP = 0.9 + 14.4, AJAR = 0.62, DOOR = 5;
const hinge = new Vector3(DOOR / 2, 0, HALF);
const place = (): CordPlace => ({
  phone: new Vector3(-1.4, FLOOR + 6.9, -HALF + 0.7),
  clip: new Vector3(-DOOR - 0.75, FLOOR + 5.2, 0).applyAxisAngle(new Vector3(0, 1, 0), AJAR).add(hinge),
  inside: 9.1, hanging: 1.8, handset: 2.4, half: HALF, top: TOP, ground: 0, floor: FLOOR, hinge, ajar: AJAR, door: DOOR,
});
/** The box turned by scrolling, as the page does it: it follows where it was sent, and left alone, turns back. */
const SPIN = { perPixel: 0.0026, follow: 9, back: 3, wait: 0.9 };
function rig() {
  const cord = createCord(place()), spin = { at: 0, to: 0, idle: 99 };
  cord.settle();
  let time = 0;
  return {
    cord, spin,
    wheel(pixels: number) { spin.to += pixels * SPIN.perPixel; spin.idle = 0; },
    frame(dt: number, breeze = 1) {
      time += dt; spin.idle += dt;
      if (spin.idle > SPIN.wait) spin.to = Math.round(spin.to / (Math.PI * 2)) * Math.PI * 2;
      spin.at += (spin.to - spin.at) * (1 - Math.exp(-(spin.idle > SPIN.wait ? SPIN.back : SPIN.follow) * dt));
      cord.step(dt, spin.at, time, breeze);
    },
  };
}
/** What must hold at every moment, whatever is done to it. */
function sound(cord: Cord) {
  const { top, bottom, held } = cord.counts, p = place();
  for (const b of cord.beads) for (const n of [b.p.x, b.p.y, b.p.z, b.v.x, b.v.y, b.v.z]) expect(Number.isFinite(n)).toBe(true);
  // The cord never stretches past its limit, and the handset keeps its length.
  for (let i = 0; i < top; i++) expect(cord.beads[i]!.p.distanceTo(cord.beads[i + 1]!.p)).toBeLessThan(CORD.length * CORD.most * 1.15);
  expect(Math.abs(cord.top.distanceTo(cord.bottom) - p.handset)).toBeLessThan(0.08);
  // Nothing under the ground; the hanging part and the handset never inside the box.
  for (const b of cord.beads) expect(b.p.y).toBeGreaterThan(-0.01);
  for (let i = held + 2; i <= bottom; i++) {
    const b = cord.beads[i]!.p;
    expect(b.y < p.top && Math.abs(b.x) < p.half + 0.5 && Math.abs(b.z) < p.half + 0.5).toBe(false);
  }
  // The clip keeps hold: the held bead stays near it.
  expect(cord.beads[held]!.p.distanceTo(p.clip)).toBeLessThan(CORD.clipSlip + 0.02);
}
const run = (r: ReturnType<typeof rig>, seconds: number, dt: () => number, each?: (t: number) => void) => {
  let fastest = 0;
  for (let t = 0; t < seconds;) { const d = dt(); t += d; each?.(t); r.frame(d); sound(r.cord); fastest = Math.max(fastest, r.cord.speed()); }
  return fastest;
};
const sixty = () => 1 / 60;
/** The same every time. */
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

describe("the phone box's cord", () => {
  test("hangs still when nothing is done to it: only the breeze moves it, and gently", () => {
    const r = rig(), rest = r.cord.bottom.clone();
    const fastest = run(r, 8, sixty);
    expect(fastest).toBeLessThan(1.2);
    expect(r.cord.bottom.distanceTo(rest)).toBeLessThan(0.6);
    // It hangs down from the clip, not out sideways.
    expect(r.cord.bottom.y).toBeLessThan(r.cord.top.y - 2);
  });

  test("a gentle scroll sets it swinging, not flying, and it comes to rest again", () => {
    const r = rig(), rest = r.cord.bottom.clone();
    let far = 0, fired = 0;
    run(r, 3, sixty, (t) => { if (fired < 4 && t > 0.1 + fired * 0.04) { r.wheel(60); fired++; } far = Math.max(far, r.cord.bottom.distanceTo(rest)); });
    expect(far).toBeGreaterThan(0.25);
    expect(far).toBeLessThan(2.6);
    run(r, 6, sixty);
    expect(r.cord.speed()).toBeLessThan(1.2);
    expect(r.cord.bottom.distanceTo(rest)).toBeLessThan(0.6);
  });

  test("a hard flick swings it wide, and it still settles", () => {
    const r = rig(), rest = r.cord.bottom.clone();
    let far = 0, fired = false;
    const fastest = run(r, 3, sixty, (t) => { if (!fired && t > 0.1) { r.wheel(1400); fired = true; } far = Math.max(far, r.cord.bottom.distanceTo(rest)); });
    expect(far).toBeGreaterThan(1);
    expect(fastest).toBeLessThan(45);
    run(r, 8, sixty);
    expect(r.cord.speed()).toBeLessThan(1.2);
    expect(r.cord.bottom.distanceTo(rest)).toBeLessThan(0.6);
  });

  test("scrolling wildly back and forth for a long while never breaks it", () => {
    const r = rig(), rand = seeded(5);
    let next = 0;
    const fastest = run(r, 30, sixty, (t) => { if (t > next) { r.wheel((rand() - 0.5) * 2400); next = t + 0.02 + rand() * 0.3; } });
    expect(fastest).toBeLessThan(60);
    run(r, 8, sixty);
    expect(r.cord.speed()).toBeLessThan(1.2);
  });

  test("uneven frames, long ones and short ones, change nothing", () => {
    const r = rig(), rand = seeded(9);
    let next = 0;
    const fastest = run(r, 20, () => (rand() < 0.1 ? 0.05 : 0.004 + rand() * 0.03), (t) => { if (t > next) { r.wheel((rand() - 0.5) * 1600); next = t + 0.05 + rand() * 0.6; } });
    expect(fastest).toBeLessThan(60);
    run(r, 8, sixty);
    expect(r.cord.speed()).toBeLessThan(1.2);
  });

  test("the whole cord moves with it, the part inside the box as well", () => {
    const r = rig(), { held } = r.cord.counts, middle = r.cord.beads[Math.round(held / 2)]!.p, rest = middle.clone();
    let far = 0, fired = false;
    run(r, 2, sixty, (t) => { if (!fired && t > 0.1) { r.wheel(900); fired = true; } far = Math.max(far, middle.distanceTo(rest)); });
    expect(far).toBeGreaterThan(0.08);
  });

  test("dropped in with the box, turning as it falls, it is thrown about, stays whole and settles", () => {
    // The box's entrance: it falls for half a second, a quarter-turn round, stops short on landing, and turns home.
    const cord = createCord(place()), FALL = 0.5, HIGH = 26;
    cord.settle(-1.5);
    const rest = createCord(place()); rest.settle();
    let turned = -1.5, fastest = 0;
    for (let f = 0; f < 60 * 8; f++) {
      const t = f / 60, falling = t < FALL;
      turned += (0 - turned) * (1 - Math.exp(-5 / 60));
      // Falling, the box drops out from under it; in the frame it lands, it is stopped from full speed.
      const heave = falling ? (-2 * HIGH) / (FALL * FALL) : f === Math.round(FALL * 60) ? ((2 * HIGH) / FALL) * 60 : 0;
      cord.step(1 / 60, turned, t, falling ? 0 : 1, heave);
      sound(cord); fastest = Math.max(fastest, cord.speed());
    }
    expect(fastest).toBeLessThan(60);
    expect(cord.speed()).toBeLessThan(1.2);
    expect(cord.bottom.distanceTo(rest.bottom)).toBeLessThan(0.6);
  });

  test("lifted away with the box, and for as long as the page takes to turn after, it stays whole", () => {
    // The box's exit: it goes straight up, slowly and then fast, turning a little, and may be kept waiting out of sight.
    const cord = createCord(place()), TIME = 0.4, HIGH = 48;
    cord.settle(0);
    // On even frames, and on the uneven ones of a browser busy fetching the next page: long, short, and none at all.
    for (const frames of [[1 / 60], [0.05, 0.004, 0.033, 0.05, 0.008, 0.05, 0.016], [0.05], [0.001, 0.05, 0.0005]]) {
      const cord = createCord(place());
      cord.settle(0);
      let t = 0;
      for (let f = 0; t < 8; f++) {
        const dt = frames[f % frames.length]!, k = Math.min(1, (t += dt) / TIME);
        cord.step(dt, 0.7 * k * k, t, 0, (2 * HIGH) / (TIME * TIME));
        for (const b of cord.beads) for (const n of [b.p.x, b.p.y, b.p.z, b.v.x, b.v.y, b.v.z]) expect(Number.isFinite(n)).toBe(true);
        for (const p of cord.line) for (const n of [p.x, p.y, p.z]) expect(Number.isFinite(n)).toBe(true);
      }
    }
  });

  test("knocked, it swings and comes back", () => {
    const r = rig(), rest = r.cord.bottom.clone();
    r.cord.knock(new Vector3(5, 0, 0));
    let far = 0;
    run(r, 1.5, sixty, () => { far = Math.max(far, r.cord.bottom.distanceTo(rest)); });
    expect(far).toBeGreaterThan(0.3);
    run(r, 7, sixty);
    expect(r.cord.bottom.distanceTo(rest)).toBeLessThan(0.6);
  });
});
