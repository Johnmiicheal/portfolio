import { describe, expect, test } from "bun:test";
import { Vector3 } from "three";
import { Boat } from "./boats";
import { TRACKS, Train } from "./coaster";
import { atTheMatch, type Gaze, homeward, matchShot } from "./director";
import { MIDDLE, PITCH } from "./liverpool";
import { BRIDGE } from "./london";
import { dice } from "./parts";
import { Ride } from "./ride";
import { Sights } from "./sights";
import { lettersOf, OVER, sizeAt, Super } from "./super";
import { buildTown } from "./town";
import { Walker } from "./walker";
import { asked, type Kind, KINDS, MIX, pick, type Season, season, Weather } from "./weather";
import { World } from "./world";

const STEP = 1 / 60, town = buildTown(), turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
function built() { const world = new World(town, { snap() {}, pop() {}, knock() {} }); world.build(() => true, 0); world.hurry(); world.update(STEP); return world; }
const gone = (world: World, which: (x: number, y: number, z: number) => boolean) => { for (const b of world.bricks) if ("cell" in b.home && which(b.home.cell.x, b.home.cell.y, b.home.cell.z) && b.where.at === "set") { world.grab(b); world.release(); } };

describe("the rollercoaster", () => {
  test("comes back on the other line every time, and always leaves on the same one", () => {
    const train = new Train(), ways: string[] = [];
    for (let t = 0, was = true; t < 120; t += STEP) { train.step(STEP); if (train.standing && !was) ways.push(train.way); was = train.standing; }
    expect(ways.length).toBeGreaterThan(3);
    ways.forEach((way, i) => { if (i) expect(way).not.toBe(ways[i - 1]!); });
  });
  test("goes over the top, upside down, and is the right way up everywhere else", () => {
    for (const track of Object.values(TRACKS)) {
      expect(Math.min(...track.rails.map((r) => r.up.y))).toBeLessThan(-0.85);
      for (let far = 0; far < track.length; far++) if (far < track.over[0] - 14 || far > track.over[1] + 4) expect(track.at(far).up.y).toBeGreaterThan(0.25);
    }
  });
  test("stops for somebody on the line", () => {
    const train = new Train(); train.go();
    for (let i = 0; i < 120; i++) train.step(STEP, true);
    expect(train.far).toBeLessThan(21);
  });
  test("comes down with its posts, and goes back up with them", () => {
    const world = built(), ride = new Ride(world, town), run = (seconds: number) => { for (let i = 0; i < seconds * 60; i++) { world.update(STEP); ride.update(STEP, null); } }, whole = () => (ride as unknown as { stretches: { hung: { up: boolean } }[] }).stretches.every((s) => s.hung.up);
    run(0.2); expect(whole()).toBe(true);
    gone(world, (x, y, z) => x > 250 && z < 16 && y < 12);
    run(1); expect(whole()).toBe(false);
    world.build((b) => "cell" in b.home, 0.3);
    run(3); expect(world.astray).toBe(0); expect(whole()).toBe(true);
  }, 30_000);
});

describe("the boats", () => {
  /** Steers through a few buoys the way somebody would, and says how it went. */
  function sail(lift: boolean) {
    const world = built(), sights = new Sights(world, 3), boat = new Boat(town.boats[0]!, (x, z) => world.water(x, z) && !(sights.bridge.blocks(x, z))), buoys = [[200, 232], [280, 228], [318, 208], [322, 152], [322, 112], [322, 86], [320, 20], [250, -30], [60, -30], [-30, -30], [-30, 60], [-30, 180], [60, 232], [140, 232]];
    let bumps = 0, dry = 0, time = 0;
    boat.onHit = () => { bumps++; };
    for (; buoys[0] && time < 150; time += STEP) {
      const [x, z] = buoys[0] as [number, number], off = turn(Math.atan2(x - boat.at.x, z - boat.at.z) - boat.facing);
      if (Math.hypot(x - boat.at.x, z - boat.at.z) < 10) { buoys.shift(); continue; }
      boat.pedals.steer = Math.max(-1, Math.min(1, off * 3)); boat.pedals.gas = Math.abs(off) < 1.4 ? 1 : 0.4;
      boat.step(STEP, true); sights.update(STEP, lift ? boat.at : null);
      if (!world.water(boat.at.x, boat.at.z)) dry++;
    }
    return { left: buoys.length, bumps, dry, time };
  }
  test("can go all the way round the island, under the bridge, without touching anything", () => expect(sail(true)).toMatchObject({ left: 0, bumps: 0, dry: 0 }));
  test("can't get through the bridge while it is shut", () => expect(sail(false).left).toBeGreaterThan(8), 20_000);
});

describe("what moves in London", () => {
  test("the bridge holds you when it is shut", () => {
    const world = built(), sights = new Sights(world, 3), at = { x: BRIDGE.x + BRIDGE.long / 2 - 3, z: BRIDGE.z + 8 }, person = new Walker(world, town, { ...at, y: 6 });
    world.onStep = (s) => person.step(s);
    for (let i = 0; i < 60; i++) { sights.update(STEP, null); world.update(STEP); }
    expect(person.grounded).toBe(true); expect(person.at.y).toBeGreaterThan(4);
  });
  test("nobody walks through the wheel", () => {
    const world = built(), sights = new Sights(world, 3), person = new Walker(world, town, { x: 420, y: 1.5, z: 137 });
    person.want.set(0, 0, -1); world.onStep = (s) => person.step(s);
    for (let i = 0; i < 180; i++) { sights.update(STEP, null); world.update(STEP); }
    expect(person.at.z).toBeGreaterThan(128);
  });
});

describe("knocking the name down", () => {
  const knock = (world: World, bricks: readonly { where: { at: string } }[]) => { for (const b of bricks as Parameters<World["grab"]>[0][]) if (b.where.at === "set") { world.grab(b); world.release(); } };

  test("the name is eleven letters", () => expect(lettersOf(built().bricks).length).toBe(11));

  test("ten letters down is not enough, the last one does it, and only once", () => {
    const world = built(), big = new Super(world.bricks), letters = lettersOf(world.bricks);
    let started = 0;
    big.onStart = () => started++;
    knock(world, letters.slice(0, -1).flat());
    big.look(true); expect(started).toBe(0);
    knock(world, letters.at(-1)!);
    // Not while he is in the car or on a bench.
    big.look(false); expect(started).toBe(0);
    big.look(true); expect(started).toBe(1);
    for (let t = 0; t < OVER + 1; t += STEP) big.update(STEP);
    big.look(true); expect(started).toBe(1);
  });

  test("he grows the way a mushroom does it, stays big for eight seconds, lit up, and goes back to his own size", () => {
    expect(sizeAt(0)).toBe(1); expect(sizeAt(0.5)).toBeGreaterThan(2); expect(sizeAt(1)).toBe(5); expect(sizeAt(7.9)).toBe(5);
    // Up, a little back, further up.
    const steps = Array.from({ length: 9 }, (_, i) => sizeAt(i * 0.11 + 0.05));
    expect(steps.some((s, i) => i > 0 && s < steps[i - 1]!)).toBe(true); expect(steps.at(-1)).toBe(5);
    expect(sizeAt(OVER)).toBe(1); expect(OVER).toBeLessThan(9.5);
    const big = new Super([]);
    big.go();
    let lit = 0, last = { size: 0, lit: 0 };
    for (let t = 0; t < OVER + 0.5; t += STEP) { last = big.update(STEP); if (t > 2 && t < 7) lit = Math.min(lit || 1, last.lit); }
    expect(lit).toBeGreaterThan(0.7); expect(last).toEqual({ size: 1, lit: 0 }); expect(big.on).toBe(false);
  });
});

describe("the camera", () => {
  const swing = (gaze: Gaze, seconds: number, doing: { moving: boolean; calling: boolean }) => { for (let t = 0; t < seconds; t += STEP) homeward(gaze, STEP, { ...doing, pitch: 0.33 }); return gaze; };

  test("leaves your view alone while you look around, and comes back when you walk on", () => {
    expect(swing({ yaw: 1.4, pitch: 0.9, since: 0 }, 20, { moving: false, calling: false })).toMatchObject({ yaw: 1.4, pitch: 0.9 });
    expect(swing({ yaw: 1.4, pitch: 0.9, since: 0 }, 1, { moving: true, calling: false }).yaw).toBe(1.4);
    const back = swing({ yaw: 1.4, pitch: 0.9, since: 0 }, 5, { moving: true, calling: false });
    expect(back.yaw).toBeCloseTo(0, 1); expect(back.pitch).toBeCloseTo(0.33, 1);
  });

  test("comes back the short way round, however often you turned it", () => {
    const full = Math.PI * 2;
    expect(swing({ yaw: full * 3 - 1, pitch: 0.33, since: 0 }, 8, { moving: true, calling: false }).yaw).toBeCloseTo(full * 3, 1);
    expect(swing({ yaw: -full - 0.8, pitch: 0.33, since: 0 }, 8, { moving: false, calling: true }).yaw).toBeCloseTo(-full, 1);
  });

  test("knows when you are at the match, and keeps you and the goal in the picture", () => {
    expect(atTheMatch(MIDDLE, false)).toBe(true); expect(atTheMatch(town.start, false)).toBe(false);
    // On the edge it doesn't change its mind with every step.
    const edge = { x: MIDDLE.x, z: PITCH.z + PITCH.d + 11 };
    expect([atTheMatch(edge, false), atTheMatch(edge, true)]).toEqual([false, true]);
    for (let x = PITCH.x; x <= PITCH.x + PITCH.w; x += 4) for (const ball of [PITCH.x + 3, MIDDLE.x, PITCH.x + PITCH.w - 3]) for (const aspect of [1.3, 1.6, 2.2]) {
      const shot = matchShot({ x, z: MIDDLE.z }, { x: ball, z: MIDDLE.z }, aspect), half = shot.reach * Math.tan((18 * Math.PI) / 180) * aspect;
      expect(Math.abs(x - shot.x)).toBeLessThan(half); expect(Math.min(Math.abs(PITCH.x - shot.x), Math.abs(PITCH.x + PITCH.w - shot.x))).toBeLessThan(half);
    }
  });
});

describe("the weather", () => {
  const run = (sky: Weather, seconds: number, each?: () => void) => { const at = new Vector3(); for (let t = 0; t < seconds; t += STEP) { sky.update(STEP, at, 56, true); each?.(); } };
  type Inside = { flakes: { span: { value: number }; size: { value: number } }; drops: { size: { value: number } } };

  test("goes by the season in London", () => {
    const on = (day: string) => season(new Date(day));
    expect(["2026-12-01T00:00:00Z", "2027-01-15T12:00:00Z", "2027-02-28T23:30:00Z"].map(on)).toEqual(["winter", "winter", "winter"]);
    expect(["2027-03-01T00:30:00Z", "2027-07-01T12:00:00Z", "2026-11-30T23:30:00Z"].map(on)).toEqual(["spring", "summer", "autumn"]);
  });
  test("every season has its own mix, and every kind of weather turns up somewhere", () => {
    for (const mix of Object.values(MIX)) expect(mix.reduce((sum, [, chance]) => sum + chance, 0)).toBeCloseTo(1, 6);
    const share = (of: Season, kind: Kind) => Array.from({ length: 1000 }, (_, i) => pick(of, (i + 0.5) / 1000)).filter((k) => k === kind).length / 1000;
    expect(share("winter", "snow")).toBeGreaterThan(0.5); expect(share("summer", "clear")).toBeGreaterThan(0.5); expect(share("summer", "snow")).toBe(0);
    expect(new Set((Object.keys(MIX) as Season[]).flatMap((s) => MIX[s].map(([k]) => k)))).toEqual(new Set(KINDS));
  });
  test("the address can ask for any of them", () => {
    expect(KINDS.map((k) => asked(`?weather=${k}`))).toEqual([...KINDS]);
    expect(asked("?weather=hail")).toBeNull(); expect(asked("")).toBeNull();
  });
  test("what falls stays where it is in the world while the camera moves, and only changes size out of sight", () => {
    const sky = new Weather(false, "winter", "snow"), { flakes } = sky as unknown as Inside, at = new Vector3();
    sky.count = 1000;
    let seen = new Set<number>();
    // Walking about, zooming in and out a little: never a different box.
    for (let t = 0; t < 20; t += STEP) { at.set(t * 9, 0, Math.sin(t) * 30); sky.update(STEP, at, 56 + Math.sin(t * 3) * 40, true); seen.add(flakes.span.value); }
    expect([...seen]).toEqual([1]);
    // Off to the map: it fades out first, then the box changes, then it comes back.
    seen = new Set();
    let hiddenWhenChanged = true, was = flakes.span.value;
    for (let t = 0; t < 4; t += STEP) { sky.update(STEP, at, 320, true); if (flakes.span.value !== was) { hiddenWhenChanged &&= flakes.size.value < 0.02; was = flakes.span.value; } }
    expect(was).toBeGreaterThan(4); expect(hiddenWhenChanged).toBe(true); expect(flakes.size.value).toBeGreaterThan(0.9);
    sky.dispose();
  });
  test("rain soaks the ground and it dries again, and only rain comes down in the rain", () => {
    const sky = new Weather(false, "spring", "clear"), { flakes, drops } = sky as unknown as Inside;
    expect(sky.wet.value).toBe(0);
    sky.tuning.kind = "rain"; run(sky, 25);
    expect(sky.wet.value).toBe(1); expect(drops.size.value).toBeGreaterThan(0.9); expect(flakes.size.value).toBeLessThan(0.01); expect(sky.look.overcast).toBeGreaterThan(0.45);
    sky.tuning.kind = "clear"; run(sky, 90);
    expect(sky.wet.value).toBe(0); expect(drops.size.value).toBeLessThan(0.01); expect(sky.look.overcast).toBeLessThan(0.05);
  });
  test("snow lies all winter, but not out of season", () => {
    const winter = new Weather(false, "winter", "fog"), spring = new Weather(false, "spring", "snow");
    expect(winter.depth.value).toBeGreaterThan(0.8); run(winter, 120); expect(winter.depth.value).toBeGreaterThan(0.8);
    run(spring, 30); expect(spring.depth.value).toBeGreaterThan(0.8);
    spring.tuning.kind = "clear"; run(spring, 200); expect(spring.depth.value).toBe(0);
  });
  test("a storm has lightning in it, and thunder after the flash", () => {
    const sky = new Weather(false, "summer", "storm", () => 0.5), thunder: number[] = [];
    sky.onThunder = (delay) => thunder.push(delay);
    let brightest = 0;
    run(sky, 30, () => { brightest = Math.max(brightest, sky.look.flash); });
    expect(thunder.length).toBeGreaterThan(1); expect(brightest).toBe(1); expect(Math.min(...thunder)).toBeGreaterThan(0);
  });
  test("it changes every few minutes, unless it was asked for", () => {
    const changing = new Weather(false, "autumn", null, dice(12)), held = new Weather(false, "autumn", "fog");
    const kinds = new Set<string>();
    run(changing, 700, () => kinds.add(changing.tuning.kind)); run(held, 700, () => kinds.add(`held ${held.tuning.kind}`));
    expect([...kinds].filter((k) => !k.startsWith("held")).length).toBeGreaterThan(1);
    expect([...kinds].filter((k) => k.startsWith("held"))).toEqual(["held fog"]);
  });
});
