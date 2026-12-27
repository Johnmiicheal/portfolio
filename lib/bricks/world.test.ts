import { describe, expect, test } from "bun:test";
import { Vector3 } from "three";
import { Gold } from "./extras";
import { Folk } from "./folk";
import { pack, unpack } from "./pack";
import { boxOf, clipped, collide, dice, studsBetween } from "./parts";
import { findPath } from "./path";
import { buildTown, type SetId } from "./town";
import { Walker } from "./walker";
import { type Brick, spares, type Sounds, World } from "./world";

const quiet: Sounds = { snap() {}, pop() {}, knock() {} };
const run = (world: World, seconds: number) => { for (let i = 0; i < seconds * 60; i++) world.update(1 / 60); };
/** What the browser gets: the town after a trip through its file. */
const town = unpack(JSON.parse(JSON.stringify(pack(buildTown()))));

function built() {
  const world = new World(town, quiet);
  for (const { cell, drop } of spares(town.start, 18)) world.addBrick(cell, null, { drop });
  world.build(() => true, 0.5);
  run(world, 2);
  return world;
}

/** Everything that must hold for the bricks on the island, whatever was done to them. */
function broken({ bricks }: World) {
  const set = bricks.filter((b) => b.where.at === "set"), wrong: string[] = [], held = new Set(set.filter((b) => b.plate)), queue = [...held], cells = new Map<string, Brick>();
  for (let b = queue.pop(); b; b = queue.pop()) for (const n of [...b.over.keys(), ...b.under.keys()]) if (!held.has(n)) { held.add(n); queue.push(n); }
  for (const b of set) {
    const c = b.cell;
    if (!held.has(b)) wrong.push(`${b.id} floats`);
    for (const n of b.over.keys()) if (n.where.at !== "set" || !n.under.has(b) || !(studsBetween(c, n.cell) || clipped(c, n.cell))) wrong.push(`${b.id} and ${n.id} disagree`);
    for (let x = c.x; x < c.x + c.w; x++) for (let z = c.z; z < c.z + c.d; z++) {
      if (x < 0 || z < 0 || x >= town.w || z >= town.d || c.y < town.ground.level(x, z)) wrong.push(`${b.id} is in the ground`);
      for (let y = c.y; y < c.y + c.h; y++) { const k = `${x} ${y} ${z}`, other = cells.get(k); if (other && other !== b && collide(other.cell, c)) wrong.push(`${b.id} is inside ${other.id}`); cells.set(k, b); }
    }
  }
  return [...new Set(wrong)];
}

describe("the bricks", () => {
  test("build into the finished island", () => {
    const world = built();
    expect(world.astray).toBe(0);
    expect(broken(world)).toEqual([]);
  });

  test("come down when shaken, and go back exactly", () => {
    const world = built();
    world.shake(new Vector3(town.w / 2, 0, town.d / 2));
    run(world, 4);
    expect(world.astray).toBeGreaterThan(2500);
    expect(broken(world)).toEqual([]);
    world.build((b) => "cell" in b.home, 0.5);
    run(world, 3);
    expect(world.astray).toBe(0);
    expect(broken(world)).toEqual([]);
  }, 60_000);

  test("the oldest job holds up the newer ones", () => {
    const world = built();
    const jobs = world.bricks.filter((b) => b.from === "career" && b.cell.print?.art === "text" && b.cell.print.sub).sort((a, b) => a.cell.y - b.cell.y);
    const newer = jobs.map((job) => { const up = world.lifted(job); return jobs.filter((j) => up.has(j)).length; });
    expect(newer.at(-1)).toBe(1);
    expect(jobs).toHaveLength(6);
  });

  test("a boot loosens what it hits and nothing across the street", () => {
    const world = built(), door = boxOf(town.sets.get("greynote")!);
    world.boot(new Vector3((door.x0 + door.x1) / 2 - 2, 1.6, door.z1 - 7.5), new Vector3(0, 0, -1));
    run(world, 1);
    const loose = world.bricks.filter((b) => b.where.at === "loose" && b.from);
    expect(loose.length).toBeGreaterThan(0);
    expect(new Set(loose.map((b) => b.from))).toEqual(new Set<SetId>(["greynote"]));
    expect(broken(world)).toEqual([]);
  });

  test("two hundred grabs, turns and drops never leave a wrong island", () => {
    const world = built(), roll = dice(99);
    let pressed = 0;
    for (let i = 0; i < 200; i++) {
      const hand = world.grab(world.bricks[Math.floor(roll() * world.bricks.length)]!);
      if (!hand) continue;
      hand.turn = Math.floor(roll() * 4);
      const x = roll() * town.w, z = roll() * town.d;
      hand.target.set(x, 24, z);
      run(world, 0.05);
      const spot = world.findSpot(hand, x, roll() * 6, z);
      if (spot) { world.press(spot); pressed++; } else world.release(new Vector3((roll() - 0.5) * 80, 10, (roll() - 0.5) * 80));
      run(world, 0.12);
    }
    expect(pressed).toBeGreaterThan(120);
    expect(broken(world)).toEqual([]);
    world.build((b) => "cell" in b.home, 0.3);
    run(world, 3);
    expect(world.astray).toBe(0);
  }, 90_000);
});

describe("walking", () => {
  const put = (x: number, z: number) => {
    const world = built(), person = new Walker(world, town, { x, y: town.ground.level(Math.floor(x), Math.floor(z)) * 0.4 + 0.3, z });
    world.onStep = (s) => person.step(s);
    run(world, 0.3);
    return { world, person };
  };
  /** Follows a path the way the page does, and says how near it got. */
  function follow({ world, person }: ReturnType<typeof put>, to: { x: number; z: number }, seconds: number) {
    const way = findPath({ w: town.w, d: town.d, tall: world.tall, level: town.ground.level }, person.at, to);
    for (let i = 0; i < seconds * 60 && way[0]; i++) {
      const dx = way[0].x - person.at.x, dz = way[0].z - person.at.z, far = Math.hypot(dx, dz);
      if (far < 0.8) { way.shift(); continue; }
      person.want.set(dx / far, 0, dz / far);
      world.update(1 / 60);
    }
    return Math.hypot(to.x - person.at.x, to.z - person.at.z);
  }

  test("the feet stay on the ground", () => {
    const { person } = put(town.start.x, town.start.z);
    expect(person.grounded).toBe(true);
    expect(person.at.y).toBeCloseTo(1.25, 0);
  });

  test("a jump clears two bricks and comes back down", () => {
    const { world, person } = put(town.start.x, town.start.z), from = person.at.y;
    person.jump();
    let top = 0;
    for (let i = 0; i < 90; i++) { world.update(1 / 60); top = Math.max(top, person.at.y - from); }
    expect(top).toBeGreaterThan(2.6);
    expect(person.grounded).toBe(true);
  });

  test("the career can be climbed without jumping", () => {
    const steps = boxOf(town.sets.get("career")!.filter((p) => p.color === "mist")), { world, person } = put((steps.x0 + steps.x1) / 2, steps.z1 + 3);
    person.want.set(0, 0, -1);
    let top = 0;
    for (let i = 0; i < 60 * 3; i++) { world.update(1 / 60); top = Math.max(top, person.at.y); }
    expect(top).toBeGreaterThan(14);
  });

  test("there is a way from the start to every place", () => {
    const start = put(town.start.x, town.start.z);
    for (const [id, door] of town.doors) { start.person.teleport({ ...town.start, y: 1.6 }); expect(`${id} ${follow(start, door, 20) < 3}`).toBe(`${id} true`); }
  }, 60_000);

  test("every gold brick can be reached", () => {
    const at = put(town.start.x, town.start.z), gold = new Gold(town.gold, new Set());
    // These three take more than walking: up the career, up the bars at BrandScope, and onto the podium.
    const climbs = new Set(["career", "brandscope", "whop"]);
    for (const [id, spot] of town.gold) {
      at.person.teleport({ ...town.start, y: 1.6 });
      if (climbs.has(id)) { at.person.teleport({ x: spot.x, y: spot.y * 0.4 + 1, z: spot.z }); at.person.want.set(0, 0, 0); run(at.world, 0.5); expect(at.person.grounded).toBe(true); }
      else follow(at, spot, 25);
      expect(`${id} ${gold.touch(at.person.at) !== null}`).toBe(`${id} true`);
    }
    expect(gold.count).toBe(gold.all);
  }, 60_000);

  test("the maze lets you in as far as the duck", () => {
    const duck = boxOf(town.sets.get("mazebox")!.filter((p) => p.color === "yellow")), at = put(town.start.x, town.start.z);
    expect(follow(at, { x: (duck.x0 + duck.x1) / 2, z: duck.z1 + 2 }, 20)).toBeLessThan(3);
  }, 60_000);
});

describe("everybody else", () => {
  test("goes about town without walking into anything", () => {
    const world = built(), folk = new Folk(town, { tall: world.tall, level: town.ground.level }, () => 0), wanderers = folk.people.filter((p) => "area" in p.part);
    const from = wanderers.map((p) => ({ ...p.at })), moved = new Set<number>();
    for (let i = 0; i < 60 * 20; i++) {
      folk.update(1 / 60, null);
      wanderers.forEach(({ at }, n) => {
        if (world.tall(Math.floor(at.x), Math.floor(at.z))) throw new Error(`Number ${n} is inside something at ${at.x.toFixed(1)}, ${at.z.toFixed(1)}`);
        if (Math.hypot(at.x - from[n]!.x, at.z - from[n]!.z) > 3) moved.add(n);
      });
    }
    expect(moved.size).toBe(wanderers.length);
  }, 30_000);

  test("stops to say hello, then carries on", () => {
    const world = built(), folk = new Folk(town, { tall: world.tall, level: town.ground.level }, () => 0), child = folk.people[0]!;
    folk.update(1 / 60, null);
    const beside = new Vector3(child.at.x + 3, 0, child.at.z);
    for (let i = 0; i < 40; i++) folk.update(1 / 60, beside);
    expect(child.facing).toBeCloseTo(Math.PI / 2, 0);
    expect(child.pose(0).limbs.armR[2]).toBeGreaterThan(1.5);
    for (let i = 0; i < 180; i++) folk.update(1 / 60, beside);
    expect(child.pose(0).limbs.armR[2]).toBeLessThan(1.5);
  });
});
