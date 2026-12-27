import { type Color, dice, letterOf, type Part } from "./parts";
import { sheet, Sculpture } from "./sculpt";

/** Things a town has more than one of. Each is built around 0, 0 and stands on the ground. */

/** A leafy tree in tiers. */
export function tree(high: number, wide: 4 | 6 | 8, leaves: readonly Color[], seed = 1): Part[] {
  const s = new Sculpture(), roll = dice(seed), c = (wide - 2) / 2;
  for (let i = 0; i < high; i++) s.put("round", i % 2 ? "brown" : "bark", [c, i * 3, c], [2, 2, 3]);
  const tiers = wide === 8 ? [6, 8, 8, 6, 4, 2] : wide === 6 ? [4, 6, 6, 4, 2] : [4, 4, 2];
  tiers.forEach((w, i) => {
    const y = high * 3 + i * 3;
    s.put("leaf", leaves[Math.floor(roll() * leaves.length)]!, [(wide - w) / 2, y, (wide - w) / 2], [w, w, 1]);
    if (i < tiers.length - 1) s.put("round", leaves[i % leaves.length]!, [c, y + 1, c], [2, 2, 2]);
  });
  return s.parts;
}

export function pine(tiers: number): Part[] {
  const s = new Sculpture().put("round", "bark", [2, 0, 2], [2, 2, 3]);
  for (let i = 0; i < tiers; i++) {
    const w = i < tiers / 3 ? 6 : i < (tiers * 2) / 3 ? 4 : 2, y = 3 + i * 3;
    s.put("leaf", i % 2 ? "forest" : "green", [3 - w / 2, y, 3 - w / 2], [w, w, 1]).put("round", "forest", [2, y + 1, 2], [2, 2, 2]);
  }
  return s.put("cone", "forest", [2, 3 + tiers * 3, 2], [2, 2, 3]).parts;
}

export const lamp = (color: Color = "black"): Part[] => new Sculpture()
  .put("round", "slate", [0, 0, 0], [1, 1, 2]).put("bar", color, [0, 2, 0], [1, 1, 11])
  .put("round", "glow", [0, 13, 0], [1, 1, 2]).put("cone", color, [0, 15, 0], [1, 1, 2]).parts;

export const bench = (): Part[] => new Sculpture()
  .put("brick", "slate", [0, 0, 0], [1, 2, 2]).put("brick", "slate", [3, 0, 0], [1, 2, 2])
  .put("brick", "nougat", [0, 2, 0], [4, 1, 1]).put("tile", "nougat", [0, 2, 1], [4, 1, 1]).put("tile", "nougat", [0, 3, 0], [4, 1, 2]).parts;

export function bush(seed: number, bloom: readonly Color[] = ["white", "pink"]): Part[] {
  const roll = dice(seed), s = new Sculpture().put("leaf", "green", [0, 0, 0], [3, 3, 1]);
  for (const [x, z] of [[1, 1], [0, 1], [1, 2], [2, 0]] as const) s.put("flower", bloom[Math.floor(roll() * bloom.length)]!, [x, 1, z], [1, 1, 2 + Math.floor(roll() * 2)]);
  return s.parts;
}

export function planter(w: number, bloom: readonly Color[]): Part[] {
  const s = new Sculpture().put("brick", "sand", [0, 0, 0], [w, 1, 2]);
  for (let i = 0; i < w; i++) s.put("flower", bloom[i % bloom.length]!, [i, 2, 0], [1, 1, i % 2 ? 2 : 3]);
  return s.parts;
}

export function crate(fill: readonly Color[], wood: Color = "nougat"): Part[] {
  const s = new Sculpture().put("brick", wood, [0, 0, 0], [2, 2, 2]);
  for (let i = 0; i < 4; i++) s.put(i % 3 ? "round" : "dome", fill[i % fill.length]!, [i % 2, 2, i >> 1], [1, 1, i % 3 ? 1 : 2]);
  return s.parts;
}

/** Long body, four wheels, windows down the side. The front of it points right. */
export function bus(body: Color, stripe: Color): Part[] {
  const s = new Sculpture(), b = letterOf(body), k = letterOf(stripe);
  for (const x of [1, 7]) for (const z of [0, 3]) s.put("wheel", "black", [x, 0, z], [2, 1, 5], { turn: 1, clip: true });
  s.put("brick", "slate", [0, 2, 1], [8, 2, 1]).put("brick", "slate", [8, 2, 1], [3, 2, 1]).put("brick", "slate", [0, 3, 1], [3, 2, 2]).put("brick", "slate", [3, 3, 1], [8, 2, 2]);
  s.layer(5, sheet(11, 4, body), { h: 1 }).put("tile", stripe, [11, 5, 0], [1, 4, 1], { clip: true });
  for (const z of [0, 3]) {
    for (const x of [0, 5, 10]) s.put("brick", body, [x, 6, z], [1, 1, 6]);
    for (const x of [1, 6]) s.put("window", body, [x, 6, z], [4, 1, 6], { turn: z ? 0 : 2 });
  }
  s.put("window", body, [10, 6, 1], [1, 2, 6], { turn: 1 }).put("brick", body, [0, 6, 1], [1, 2, 6]);
  s.layer(12, [k, b, b, k].map((c) => c.repeat(11)), { h: 1 }).layer(13, sheet(11, 4, body), { h: 1, kind: "tile" });
  for (const z of [0, 3]) s.put("round", "glow", [11, 6, z], [1, 1, 1], { clip: true });
  return s.parts;
}

/** A pole with a cloth on it. */
export function banner(high: number, cloth: Color, w = 4, h = 6): Part[] {
  const s = new Sculpture().put("round", "slate", [0, 0, 0], [1, 1, 1]);
  let y = 1;
  for (let left = high; left > 0; left -= 12) { const l = Math.min(12, left); s.put("bar", "white", [0, y, 0], [1, 1, l]); y += l; }
  return s.put("dome", "gold", [0, y, 0], [1, 1, 1]).put("flag", cloth, [1, y - h - 1, 0], [w, 1, h], { clip: true }).parts;
}
