import type { Color, Part } from "../parts";
import { Sculpture } from "../sculpt";

/** How far each line still is from the middle, this many studs in: three at the start, none once they have merged. */
export const apart = (x: number) => { const t = Math.min(1, Math.max(0, (x - 3) / 9)); return 3 - 3 * t * t * (3 - 2 * t); };
/** The middle of the line they merge into, and how long the merge is. */
export const MERGE = { z: 11, long: 26 };
/** Where the lever is. */
export const LEVER = { x: 23, z: 17 };

/** Fixes merge conflicts, so: two lines running into one, and the signal box that makes it work. */
export function braze() {
  const s = new Sculpture();
  const rails = (x: number, z: number, color: Color) => { for (const dz of [0, 3]) s.put("tile", color, [x, 1, z + dz], [2, 1, 1]); };
  // Red comes in at the back, blue at the front, and they leave as one green line.
  for (let x = 0; x < MERGE.long; x += 2) {
    const gap = Math.round(apart(x)) * 2;
    if (!gap) { s.put("brick", "bark", [x, 0, 9], [1, 4, 1]); rails(x, 9, "green"); continue; }
    if (gap >= 4) { for (const [z, c] of [[9 - gap / 2, "red"], [9 + gap / 2, "blue"]] as const) { s.put("brick", "bark", [x, 0, z], [1, 4, 1]); rails(x, z, c); } }
    else { s.put("brick", "bark", [x, 0, 7], [1, 8, 1]); for (const [z, c] of [[8, "red"], [10, "blue"], [11, "red"], [13, "blue"]] as const) s.put("tile", c, [x, 1, z], [2, 1, 1]); }
  }
  // The signal box.
  const pane = (side: "front" | "left" | "right", w: number) => ({ side, at: 1, up: 0, w, high: 2, fill: "window", color: "white" }) as const;
  s.floor(0, [2, 0, 11, 6], "mist").room(1, 3, [3, 0, 9, 5], "maroon").room(10, 3, [3, 0, 9, 5], "white", [pane("front", 3), { ...pane("front", 3), at: 5 }, pane("left", 3), pane("right", 3)]);
  s.floor(19, [2, 0, 11, 6], "maroon").gable(20, [2, 0, 11, 6], "slate", "maroon");
  // Go.
  s.put("round", "slate", [22, 0, 5], [2, 2, 1]).put("bar", "black", [22, 1, 5], [1, 1, 12]).put("bar", "black", [22, 13, 5], [1, 1, 8]).put("brick", "black", [22, 21, 5], [1, 1, 8]);
  s.put("round", "red", [22, 26, 6], [1, 1, 2], { clip: true }).put("round", "lime", [22, 22, 6], [1, 1, 2], { clip: true });
  return s.put("brick", "slate", [LEVER.x - 1, 0, LEVER.z - 1], [2, 2, 3]).put("tile", "yellow", [LEVER.x - 1, 3, LEVER.z - 1], [2, 2, 1]).parts;
}

/** The engine. Its nose is to the right, and it stands on the rails at 0. */
export function engine(): Part[] {
  const s = new Sculpture();
  for (const x of [0, 3, 6]) for (const z of [0, 3]) s.put("wheel", "black", [x, 0, z], [2, 1, 5], { turn: 1, clip: true });
  s.put("brick", "slate", [0, 2, 1], [8, 2, 3]).put("brick", "navy", [0, 5, 0], [8, 2, 1]).put("brick", "navy", [0, 5, 2], [8, 2, 1]);
  s.put("brick", "navy", [0, 6, 0], [3, 4, 3]);
  for (const z of [0, 3]) s.put("brick", "navy", [0, 9, z], [1, 1, 6]).put("window", "navy", [1, 9, z], [2, 1, 6], { turn: z ? 0 : 2 });
  s.floor(15, [-1, -1, 4, 6], "yellow").put("tile", "yellow", [0, 16, 0], [3, 4, 1]);
  for (const x of [3, 5]) s.put("round", "blue", [x, 6, 1], [2, 2, 5]);
  s.put("brick", "gold", [7, 6, 1], [1, 2, 5]).put("round", "gold", [3, 11, 1], [1, 1, 2]);
  s.put("round", "black", [5, 11, 1], [2, 2, 4]).put("cone", "black", [5, 15, 1], [2, 2, 2]).put("dome", "white", [5, 17, 1], [2, 2, 3]);
  return s.put("round", "glow", [8, 8, 1], [1, 1, 1], { clip: true }).parts;
}

/** One side of the conflict, on wheels. */
export function wagon(side: Color): Part[] {
  const s = new Sculpture();
  for (const x of [0, 2]) for (const z of [0, 3]) s.put("wheel", "black", [x, 0, z], [2, 1, 4], { turn: 1, clip: true });
  s.put("brick", "slate", [0, 2, 1], [4, 2, 2]).put("brick", side, [0, 4, 0], [4, 4, 1]).layer(5, ["####", "#..#", "#..#", "####"].map((row) => row.replaceAll("#", side === "red" ? "r" : "b")), { h: 3 });
  return s.put("brick", "white", [1, 5, 1], [2, 2, 3]).put("brick", side, [1, 8, 1], [2, 1, 2]).put("round", "white", [1, 8, 2], [1, 1, 1]).parts;
}
