import { describe, expect, test } from "bun:test";
import { Car } from "./car";
import { GRID, HALF, LENGTH, placeAt, trackAt } from "./circuit";
import { LAPS, line } from "./race";
import { buildTown } from "./town";
import { ACROSS, type Driver, drive, gapTo, LONG, type Spotted } from "./traffic";
import { World } from "./world";

const STEP = 1 / 60, town = buildTown(), parts = [...[...town.sets.values()].flat(), ...town.scenery];
/** Two of them in one place, with a hand's width of tolerance. */
const mashed = (a: Spotted, b: Spotted) => Math.abs(gapTo(a.along, b.along)) < LONG - 1.4 && Math.abs(a.right - b.right) < ACROSS - 0.9;
const worst = (all: readonly Spotted[]) => all.some((a, i) => all.slice(i + 1).some((b) => mashed(a, b)));

describe("the other cars", () => {
  test("race for two minutes without ever being in the same place", () => {
    const drivers = line();
    for (let i = 0; i < 120 / STEP; i++) { drive(drivers, null, STEP, true, null); if (worst(drivers)) throw new Error(`Two in one place after ${(i * STEP).toFixed(1)}s: ${drivers.map((d) => `${d.along.toFixed(0)}/${d.right.toFixed(1)}`).join(" ")}`); }
    expect(Math.min(...drivers.map((d) => d.along))).toBeGreaterThan(LENGTH * 6);
  });

  test("never drive off the road", () => {
    const drivers = line();
    let widest = 0;
    for (let i = 0; i < 60 / STEP; i++) { drive(drivers, null, STEP, true, null); widest = Math.max(widest, ...drivers.map((d) => Math.abs(d.right))); }
    expect(widest + ACROSS / 2).toBeLessThanOrEqual(HALF + 0.1);
  });

  test("a quick one gets past a slow one", () => {
    const [quick, slow] = line() as [Driver, Driver];
    Object.assign(quick, { along: 0, right: -3.1, lane: -1 }); Object.assign(slow, { along: 30, right: -3.1, lane: -1, top: 30 });
    for (let i = 0; i < 12 / STEP; i++) { drive([quick, slow], null, STEP, true, null); expect(mashed(quick, slow)).toBe(false); }
    expect(quick.along).toBeGreaterThan(slow.along);
  });

  test("wait behind you when you block the road, and go round when you leave room", () => {
    for (const [right, passes] of [[0, false], [3.1, true]] as const) {
      const drivers = line(), you = { along: 120, right, speed: 0 };
      for (let i = 0; i < 14 / STEP; i++) { drive(drivers, you, STEP, true, null); expect(drivers.some((d) => mashed(d, you))).toBe(false); }
      expect(drivers.some((d) => d.along > you.along)).toBe(passes);
    }
  });

  test("stop for somebody crossing", () => {
    const drivers = line();
    for (let i = 0; i < 10 / STEP; i++) drive(drivers, null, STEP, true, 90);
    for (const d of drivers) { expect(d.along).toBeLessThan(84); expect(d.speed).toBeLessThan(1); }
  });
});

describe("the track", () => {
  test("nothing stands on it", () => {
    const wrong = parts.filter((p) => p.y < 20 && trackAt({ x: p.x + p.w / 2, z: p.z + p.d / 2 }).far < HALF);
    expect(wrong.map((p) => `${p.color} ${p.kind} at ${p.x}, ${p.z}`)).toEqual([]);
  });
  test("is level all the way round", () => {
    const levels = new Set<number>();
    for (let at = 0; at < LENGTH; at += 1) for (const right of [-6, 0, 6]) { const p = placeAt(at, right); levels.add(town.ground.level(Math.floor(p.x), Math.floor(p.z))); }
    expect([...levels]).toEqual([3]);
  });
});

/** Somebody at the wheel who looks ahead and lifts for corners. Above 1 they are braver than they should be. */
function lapped(skill: number, laps: number) {
  const world = new World(town, { snap() {}, pop() {}, knock() {} }), box = GRID.at(-1)!, car = new Car(world, placeAt(box.along, box.right), town), turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
  world.build(() => true, 0); world.hurry(); world.update(STEP);
  let along = box.along - LENGTH, time = 0, hits = 0, widest = 0;
  car.onHit = () => { hits++; };
  world.onStep = (s) => car.step(s, true);
  while (along < LENGTH * laps && time < 200) {
    along += gapTo(along, trackAt(car.at, along).along);
    const v = Math.max(0, car.speed), to = placeAt(along + 7 + v * 0.22), off = turn(Math.atan2(to.x - car.at.x, to.z - car.at.z) - car.facing);
    let want = 66;
    for (let look = 4; look < 6 + v * 0.6; look += 3) { const bend = Math.abs(placeAt(along + look).bend); if (bend > 0.006) want = Math.min(want, skill * Math.sqrt(64 / bend + look * 50)); }
    car.pedals.steer = Math.max(-1, Math.min(1, off * 6)); car.pedals.gas = v < want ? 1 : v > want + 4 ? -1 : 0;
    world.update(STEP); time += STEP; widest = Math.max(widest, car.far);
  }
  return { time, hits, widest };
}
const theirs = () => { const drivers = line(), done = drivers.map(() => 0); for (let t = 0; done.some((d) => !d); t += STEP) { drive(drivers, null, STEP, true, null); drivers.forEach((d, i) => { if (!done[i] && d.along >= LENGTH * LAPS) done[i] = t; }); } return done; };

describe("your car", () => {
  test("gets round an empty track without hitting anything", () => expect(lapped(0.9, LAPS)).toMatchObject({ hits: 0 }));
  test("can win if you drive well, and doesn't have to if you don't", () => {
    const others = theirs(), good = lapped(1.05, LAPS), careful = lapped(0.72, LAPS);
    expect(good.time).toBeLessThan(Math.min(...others));
    expect(careful.time).toBeGreaterThan(Math.min(...others));
    expect(careful.time).toBeLessThan(Math.max(...others) * 1.25);
  });
});

describe("the seats", () => {
  test("are all there, with something under them", () => {
    const top = (x: number, z: number) => Math.max(0, ...parts.filter((p) => p.x <= x && p.x + p.w > x && p.z <= z && p.z + p.d > z && p.y < 14).map((p) => p.y + p.h));
    expect(town.seats.map((s) => top(s.x, s.z) - s.y)).toEqual(town.seats.map(() => 0));
    expect(town.seats.length).toBeGreaterThan(10);
  });
});
