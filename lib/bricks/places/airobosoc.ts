import { dice, type Part } from "../parts";
import { disc, Sculpture } from "../sculpt";

/** The society's ram. Half robot, all wool. */
export function ramboo(): Part[] {
  const s = new Sculpture();
  for (const [x, z] of [[0, 1], [3, 1], [0, 4], [3, 4]] as const) s.put("round", "slate", [x, 0, z], [1, 1, 3]);
  s.layer(3, [".ww.", "wwww", "wwww", "wwww", "wwww"], { z: 1 }).layer(6, ["wwww", "wwww", "wAAw", "wwww"], { z: 1 }).put("leaf", "white", [0, 9, 1], [4, 4, 1]);
  // Head, looking at you.
  s.put("brick", "mist", [1, 6, 5], [2, 2, 3], { clip: true }).put("brick", "mist", [1, 9, 5], [2, 2, 3]);
  s.put("round", "azure", [1, 12, 6], [1, 1, 1]).put("round", "azure", [2, 12, 6], [1, 1, 1]);
  s.put("tile", "black", [1, 9, 7], [2, 1, 2], { clip: true, print: { face: "front", art: "shades", ink: "azure" } });
  for (const x of [0, 3]) s.put("round", "gold", [x, 10, 5], [1, 1, 2], { clip: true }).put("round", "gold", [x, 8, 6], [1, 1, 2], { clip: true });
  return s.put("tile", "red", [1, 5, 6], [2, 1, 1], { clip: true }).parts;
}

const PETALS = 34;

/** The cherry tree from the society's home page, with its petals on the ground. */
export function airobosoc() {
  const s = new Sculpture(), roll = dice(11);
  s.layer(0, [".ss..ss.", "ssssssss", ".ssKKss.", ".sKKKKs.", "ssKKKKss", ".ssKKss.", ".ssssss.", "ss....ss"], { x: 8, z: 3, h: 1 });
  for (let c = 0; c < 6; c++) s.layer(1 + c * 3, c < 2 ? [".KK.", "KssK", "KssK", ".KK."] : ["KK", "KK"], c < 2 ? { x: 10, z: 5 } : { x: 11, z: 6 });
  // Two arms, then the cloud of blossom.
  s.put("brick", "bark", [6, 19, 6], [6, 2, 3]).put("brick", "bark", [12, 19, 6], [6, 2, 3]).put("brick", "bark", [11, 22, 2], [2, 6, 2]).put("brick", "bark", [11, 22, 8], [2, 5, 2]);
  const patch = new Map<string, string>();
  const blot = (x: number, z: number) => {
    const spot = `${x >> 1} ${z >> 1}`, n = roll(), c = patch.get(spot) ?? (n < 0.55 ? "p" : n < 0.8 ? "P" : "w");
    patch.set(spot, c);
    return c;
  };
  for (const [y, r] of [[24, 6], [27, 7], [30, 7.5], [33, 7], [36, 5.5], [39, 3.6]] as const) { patch.clear(); const n = Math.ceil(r); s.layer(y, disc(r, blot), { x: 12 - n, z: 8 - n }); }
  s.shed();
  // Sprigs on top of whatever is there, so the edge is soft.
  for (let i = 0; i < 30; i++) {
    const a = roll() * Math.PI * 2, r = 2 + roll() * 5, x = Math.round(11 + Math.cos(a) * r), z = Math.round(7 + Math.sin(a) * r);
    const top = Math.max(0, ...s.parts.filter((p) => p.x < x + 2 && p.x + p.w > x && p.z < z + 2 && p.z + p.d > z).map((p) => p.y + p.h));
    if (top > 24) s.put("leaf", roll() < 0.6 ? "pink" : "magenta", [x, top, z], [2, 2, 1]);
  }
  s.bring(ramboo(), 19, 0, 9);
  // Its workbench, with an arm that is still being put together.
  s.put("brick", "slate", [2, 0, 12], [1, 2, 4]).put("brick", "slate", [6, 0, 12], [1, 2, 4]).put("brick", "silver", [2, 4, 12], [5, 2, 1]);
  s.put("round", "orange", [3, 5, 12], [2, 2, 2]).put("brick", "orange", [3, 7, 12], [1, 1, 5]).put("brick", "slate", [3, 12, 12], [4, 1, 1]).put("round", "black", [6, 10, 12], [1, 1, 2]).put("round", "azure", [6, 5, 13], [1, 1, 1]);
  const taken = new Set(s.parts.filter((p) => p.y < 1).flatMap((p) => Array.from({ length: p.w * p.d }, (_, i) => `${p.x + (i % p.w)} ${p.z + Math.floor(i / p.w)}`)));
  for (let i = 0; i < PETALS; i++) {
    const x = Math.floor(roll() * 25), z = Math.floor(roll() * 17);
    if (taken.has(`${x} ${z}`)) continue;
    taken.add(`${x} ${z}`);
    s.put("round", roll() < 0.7 ? "pink" : "magenta", [x, 0, z], [1, 1, 1]);
  }
  return s.parts;
}
