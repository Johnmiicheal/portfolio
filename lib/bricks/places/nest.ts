import { bush, tree } from "../kit";
import type { Color } from "../parts";
import { Sculpture } from "../sculpt";

/** Two front doors, one roof, and the yellow one who lives on top of it. */
export function nest() {
  const s = new Sculpture().floor(0, [2, 1, 20, 12], "sand");
  const half = (x: number, side: "left" | "right", color: Color, door: Color, at: number, pane: number) => s.room(1, 6, [x, 2, 9, 9], (c): Color => c === 0 ? "slate" : color, [
    { side: "front", at, up: 0, w: 2, high: 4, fill: "door", color: door }, { side: "front", at: pane, up: 1, w: 3, high: 2, fill: "window", color: "white" },
    { side, at: 3, up: 1, w: 3, high: 2, fill: "window", color: "white" },
  ]);
  half(3, "left", "aqua", "coral", 6, 1);
  half(12, "right", "cream", "teal", 1, 5);
  s.floor(19, [2, 1, 20, 11], "white").hip(20, [2, 1, 20, 11], "coral", 2);
  // The nest, and who is in it.
  s.floor(26, [4, 3, 16, 7], "brown").layer(27, [".sKss.sKs.", "sssKssKsss", "Ks......ss", "ss......sK", "sK......ss", "sssKssssKs", ".ssKsKsss."], { x: 7, z: 3, h: 2 });
  const slim = ["..yyyy..", ".yyyyyy.", ".yyyyyy.", ".yyyyyy.", "..yyyy.."], wide = [".yyyyyy.", "yyyyyyyy", "yyyyyyyy", "yyyyyyyy", ".yyyyyy."], eyes = [...wide.slice(0, 4), ".ywyywy."];
  s.layer(27, [".yyyy.", "yyyyyy", ".yyyy."], { x: 9, z: 5 });
  [slim, wide, eyes, eyes, wide, slim].forEach((rows, i) => s.layer(30 + i * 3, rows, { x: 8, z: 4 }));
  s.layer(48, [".yyyy.", ".yyyy.", ".yyyy."], { x: 9, z: 5, h: 1 });
  // Outside: a letterbox each, and a path to each door.
  for (const [x, c] of [[6, "coral"], [17, "teal"]] as const) s.put("bar", "slate", [x, 0, 13], [1, 1, 4]).put("brick", c, [x, 4, 13], [1, 1, 2]);
  for (const x of [9, 13]) for (const z of [13, 15]) s.put("tile", "mist", [x, 0, z], [2, 2, 1]);
  return s.bring(bush(4), 2, 0, 13).bring(bush(9, ["yellow", "white"]), 19, 0, 13).bring(tree(2, 4, ["green", "lime"], 8), 22, 0, 3).parts;
}
