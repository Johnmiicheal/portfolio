import { tree } from "../kit";
import type { Color } from "../parts";
import { disc, Sculpture } from "../sculpt";

/** A ramen shop, with the dish it is known for on the roof. */
export function tabetai() {
  const s = new Sculpture().floor(0, [2, 2, 20, 12], "sand");
  const wall = (c: number): Color => c < 2 || c === 7 ? "bark" : "cream";
  s.room(1, 8, [3, 3, 18, 9], wall, [
    { side: "front", at: 2, up: 2, w: 8, high: 4 }, { side: "front", at: 12, up: 0, w: 4, high: 6, fill: "door", color: "brown" },
    { side: "left", at: 3, up: 3, w: 3, high: 3, fill: "window", color: "bark" }, { side: "right", at: 3, up: 3, w: 3, high: 3, fill: "window", color: "bark" },
  ]);
  // The counter, what is on it, and somewhere to sit.
  s.put("tile", "nougat", [4, 6, 12], [10, 1, 1], { clip: true });
  for (const [x, c] of [[5, "red"], [8, "white"], [11, "red"]] as const) s.put("round", c, [x, 7, 11], [1, 1, 2]);
  for (const x of [5, 8, 11]) s.put("bar", "slate", [x, 1, 13], [1, 1, 3]).put("round", "red", [x, 4, 13], [1, 1, 1]);
  // Cloth over the counter, lanterns either side.
  for (let i = 0; i < 4; i++) s.put("flag", i % 2 ? "white" : "magenta", [5 + i * 2, 15, 12], [2, 1, 5], { clip: true });
  for (const x of [3, 14, 20]) s.put("round", "black", [x, 20, 12], [1, 1, 1], { clip: true }).put("round", "red", [x, 16, 12], [1, 1, 4]).put("round", "black", [x, 15, 12], [1, 1, 1]);
  s.floor(25, [2, 2, 20, 12], "bark").hip(26, [2, 2, 20, 12], "navy", 2).floor(32, [4, 4, 16, 8], "bark");
  // The bowl.
  s.put("round", "white", [10, 33, 6], [4, 4, 1]).put("round", "red", [8, 34, 4], [8, 8, 3]).put("round", "red", [7, 37, 3], [10, 10, 3]).put("round", "white", [7, 40, 3], [10, 10, 1]);
  s.layer(41, disc(5, (x, z, out) => out > 4.2 ? "r" : (x + z) % 5 ? "y" : "h"), { x: 7, z: 3, h: 1 });
  s.put("round", "white", [13, 42, 8], [2, 2, 1], { print: { face: "top", art: "swirl", ink: "magenta" } }).put("round", "white", [9, 42, 9], [2, 2, 1]).put("dome", "orange", [9, 43, 9], [1, 1, 1]);
  s.put("tile", "forest", [9, 42, 5], [4, 1, 7]).put("leaf", "green", [11, 42, 7], [2, 2, 1]).put("grille", "nougat", [13, 42, 6], [2, 1, 1]);
  s.put("tile", "brown", [15, 42, 2], [1, 10, 1]);
  return s.bring(tree(2, 4, ["pink", "white"], 5), 22, 0, 13).parts;
}
