import { bus, tree } from "../kit";
import type { Color } from "../parts";
import { type Opening, Sculpture } from "../sculpt";

/** Seven apps that run a school, so: a school, with seven coloured windows. */
export function greynote() {
  const s = new Sculpture().floor(0, [1, 1, 24, 13], "mist");
  const wall = (c: number): Color => c === 0 ? "slate" : c === 5 || c === 9 ? "white" : "tan";
  const plain = (side: "left" | "right", at: number, up: number): Opening => ({ side, at, up, w: 2, high: 2, fill: "window", color: "white" });
  s.room(1, 10, [2, 2, 22, 11], wall, [
    { side: "front", at: 9, up: 0, w: 4, high: 4, fill: "door", color: "navy" },
    { side: "front", at: 3, up: 1, w: 3, high: 3, fill: "window", color: "purple" },
    { side: "front", at: 16, up: 1, w: 3, high: 3, fill: "window", color: "lime" },
    ...(["red", "orange", "yellow", "azure", "magenta"] as const).map((color, i): Opening => ({ side: "front", at: 2 + i * 4, up: 6, w: 2, high: 2, fill: "window", color })),
    ...[2, 6].flatMap((at) => [1, 6].flatMap((up) => [plain("left", at, up), plain("right", at, up)])),
  ]);
  s.floor(31, [1, 1, 24, 13], "white").hip(32, [1, 1, 24, 13], "teal", 4);
  // The way in.
  for (const x of [9, 16]) for (let i = 0; i < 4; i++) s.put("round", "white", [x, 1 + i * 3, 13], [1, 1, 3]);
  s.put("brick", "white", [9, 13, 13], [8, 1, 1]).put("slope", "teal", [9, 14, 13], [8, 1, 2]);
  // Clock tower.
  s.floor(44, [5, 5, 16, 5], "teal").room(45, 4, [10, 4, 6, 6], "tan");
  s.put("tile", "white", [11, 47, 10], [4, 1, 9], { clip: true, print: { face: "front", art: "clock", ink: "black" } });
  s.floor(57, [9, 3, 8, 8], "white").hip(58, [9, 3, 8, 8], "teal", 3).put("brick", "teal", [12, 67, 6], [2, 2, 1]);
  s.put("bar", "white", [12, 68, 6], [1, 1, 12]).put("dome", "gold", [12, 80, 6], [1, 1, 1]).put("flag", "yellow", [13, 74, 6], [4, 1, 5], { clip: true });
  // The yard.
  s.put("fence", "white", [0, 0, 18], [4, 1, 4]).put("fence", "white", [4, 0, 18], [3, 1, 4]);
  return s.bring(bus("amber", "black"), 13, 0, 15).bring(tree(2, 4, ["lime", "green"], 3), 1, 0, 14).parts;
}
