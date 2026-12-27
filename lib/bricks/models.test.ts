import { describe, expect, test } from "bun:test";
import { hullParts } from "./boats";
import { gates, goal, terrace, turned } from "./liverpool";
import { bigBen, eyeLegs, parliament, towerBridge } from "./london";
import { MODELS, nameBricks } from "./models";
import { collide, grip, type Part } from "./parts";
import { engine, wagon } from "./places/braze";
import { boxes, buildTown, type SetId } from "./town";

const name = (p: Part) => `${p.color} ${p.kind} ${p.w}x${p.d}x${p.h} at ${p.x},${p.y},${p.z}`;

/** Anything you could not build on a table: bricks inside each other, or bricks nothing holds. */
function faults(parts: readonly Part[]) {
  const inside: string[] = [], held = new Set(parts.filter((p) => p.y === 0)), queue = [...held];
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) if (collide(parts[i]!, parts[j]!)) inside.push(`${name(parts[i]!)} / ${name(parts[j]!)}`);
  for (let p = queue.pop(); p; p = queue.pop()) for (const q of parts) if (!held.has(q) && grip(p, q)) { held.add(q); queue.push(q); }
  return { inside, floating: parts.filter((p) => !held.has(p)).map(name) };
}

describe("every model can be built", () => {
  const more = { name: nameBricks, "big ben": bigBen, parliament: () => parliament(24), "tower bridge": () => towerBridge(3), "eye legs": eyeLegs, boat: () => hullParts("red"), engine, wagon: () => wagon("red"), terrace: () => terrace(60, "Anfield"), "terrace turned": () => turned(terrace(34), 34, 16, 1), goal, gates };
  for (const [id, make] of Object.entries<() => Part[]>({ ...MODELS, ...more })) {
    const parts = make();
    test(`${id}, ${parts.length} pieces`, () => expect(faults(parts)).toEqual({ inside: [], floating: [] }));
  }
});

describe("the town", () => {
  const town = buildTown(), all = [...boxes(town)];
  test("no place stands in another", () => {
    // Two may share a corner of their boxes, as long as no brick of one is over a brick of the other.
    const over = (a: Part, b: Part) => a.x < b.x + b.w && b.x < a.x + a.w && a.z < b.z + b.d && b.z < a.z + a.d, partsOf = (id: SetId) => town.sets.get(id)!;
    expect(all.flatMap(([a, p], i) => all.slice(i + 1).filter(([b, q]) => p.x0 < q.x1 && q.x0 < p.x1 && p.z0 < q.z1 && q.z0 < p.z1 && partsOf(a).some((x) => partsOf(b).some((y) => over(x, y)))).map(([b]) => `${a} / ${b}`))).toEqual([]);
  });
  test("nothing is sunk in the ground, in the scenery, or off the plate", () => {
    const parts = [...[...town.sets.values()].flat(), ...town.scenery], taken = new Map<string, Part>(), wrong: string[] = [];
    for (const p of parts) for (let x = p.x; x < p.x + p.w; x++) for (let z = p.z; z < p.z + p.d; z++) {
      if (x < 0 || z < 0 || x >= town.w || z >= town.d || p.y < town.ground.level(x, z)) wrong.push(`${name(p)} ground`);
      for (let y = p.y; y < p.y + p.h; y++) { const k = `${x} ${y} ${z}`, other = taken.get(k); if (other && other !== p) wrong.push(`${name(p)} / ${name(other)}`); taken.set(k, p); }
    }
    expect([...new Set(wrong)].slice(0, 12)).toEqual([]);
  });
});
