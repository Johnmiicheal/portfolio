import type { Color } from "../parts";
import { type Opening, Sculpture } from "../sculpt";

const LOGO = ["..VVVV..", ".VVVVVV.", "VVV..VVV", "VV....VV", "VV....VV", "VVV..VVV", ".VVVVVV.", "..VVVV.."];

/** A bank you talk to. */
export function quasar() {
  const s = new Sculpture().floor(0, [2, 1, 22, 14], "mist").floor(1, [3, 1, 20, 13], "white").floor(2, [4, 1, 18, 12], "mist");
  const tall = (side: Opening["side"], at: number, w: number): Opening => ({ side, at, up: 2, w, high: 3, fill: "window", color: "white" });
  s.room(3, 7, [5, 2, 16, 8], (c): Color => c === 0 ? "navy" : c === 6 ? "white" : "lavender", [
    { side: "front", at: 6, up: 0, w: 4, high: 5, fill: "door", color: "purple" }, tall("front", 1, 3), tall("front", 12, 3), tall("left", 3, 2), tall("right", 3, 2),
  ]);
  for (const x of [4, 9, 15, 20]) {
    s.put("brick", "white", [x, 3, 11], [2, 2, 1]);
    for (let i = 0; i < 6; i++) s.put("round", "white", [x, 4 + i * 3, 11], [2, 2, 3]);
    s.put("brick", "white", [x, 22, 11], [2, 2, 2]);
  }
  s.floor(24, [4, 1, 18, 12], "white").room(25, 1, [4, 1, 18, 12], "purple").floor(28, [4, 1, 18, 12], "white");
  s.put("tile", "purple", [7, 25, 13], [12, 1, 3], { clip: true, print: { face: "front", art: "text", text: "Quasar", ink: "white" } });
  // The logo on the roof: a ring and one dot.
  s.wall(29, LOGO, 1, { x: 9, z: 8, h: 2 }).put("brick", "magenta", [17, 29, 8], [2, 1, 4]);
  // Coins, stacked by someone careful, and the microphone you bank with.
  for (const [x, z, n] of [[24, 6, 7], [24, 9, 4], [0, 9, 5]] as const) for (let i = 0; i < n; i++) s.put("round", i % 2 ? "gold" : "yellow", [x, i, z], [2, 2, 1]);
  return s.put("round", "slate", [1, 0, 15], [2, 2, 1]).put("bar", "silver", [1, 1, 15], [1, 1, 9]).put("round", "slate", [1, 10, 15], [1, 1, 1]).put("dome", "black", [1, 11, 15], [1, 1, 3]).parts;
}
