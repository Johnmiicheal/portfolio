import { crate } from "../kit";
import type { Color } from "../parts";
import { Sculpture } from "../sculpt";

function stall(cloth: readonly [Color, Color], goods: readonly [Color, Color, Color]) {
  const s = new Sculpture();
  s.put("brick", "bark", [0, 0, 5], [7, 2, 3]).put("brick", "nougat", [0, 3, 5], [7, 1, 3]).put("slope", "nougat", [0, 3, 6], [7, 1, 3]);
  for (const x of [0, 6]) for (const z of [0, 5]) for (let y = z ? 6 : 0; y < 15; y += 3) s.put("round", "white", [x, y, z], [1, 1, 3]);
  for (let i = 0; i < 5; i++) s.put(i % 2 ? "dome" : "round", goods[i % 3]!, [1 + i, 6, 5], [1, 1, i % 2 ? 2 : 1]);
  s.put("brick", "bark", [1, 0, 0], [5, 2, 3]).put("round", goods[0], [1, 3, 0], [2, 2, 2]).put("round", goods[1], [3, 3, 0], [2, 2, 1]);
  s.floor(15, [0, 0, 7, 6], cloth[1]);
  for (let i = 0; i < 7; i++) {
    const c = cloth[i % 2]!;
    s.put("slope", c, [i, 16, 4], [1, 2, 3]).put("slope", c, [i, 16, 0], [1, 2, 3], { turn: 2 }).put("brick", c, [i, 16, 2], [1, 2, 3]).put("ridge", c, [i, 19, 2], [1, 2, 2]);
    s.put("curve", c, [i, 13, 6], [1, 1, 3], { clip: true });
  }
  return s.parts;
}

/** "My market", so: the market, on a good day. */
export function ojami() {
  const s = new Sculpture();
  s.bring(stall(["orange", "white"], ["red", "lime", "amber"]), 1, 0, 3).bring(stall(["teal", "yellow"], ["purple", "magenta", "azure"]), 10, 0, 1).bring(stall(["magenta", "white"], ["yellow", "orange", "green"]), 18, 0, 4);
  for (const [x, z, a, b, wood] of [[1, 13, "red", "coral", "nougat"], [4, 14, "amber", "orange", "bark"], [9, 11, "lime", "green", "nougat"], [14, 11, "purple", "magenta", "sand"], [22, 14, "yellow", "lime", "nougat"]] as const) s.bring(crate([a, b], wood), x, 0, z);
  // An umbrella, a drum, and cloth sold by the length.
  s.put("round", "slate", [11, 0, 14], [2, 2, 1]).put("round", "white", [11, 1, 14], [2, 2, 3]).put("bar", "white", [11, 4, 14], [1, 1, 9]).put("cone", "coral", [10, 13, 13], [4, 4, 3]).put("round", "yellow", [11, 16, 14], [2, 2, 1]);
  s.put("round", "maroon", [17, 0, 13], [2, 2, 3]).put("round", "tan", [17, 3, 13], [2, 2, 1]);
  (["azure", "orange", "purple"] as const).forEach((c, i) => s.put("round", c, [7, 0, 13 + i], [1, 1, 4 + (i % 2) * 2]));
  return s.parts;
}
