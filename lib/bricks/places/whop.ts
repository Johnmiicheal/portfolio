import { banner } from "../kit";
import type { Color } from "../parts";
import { disc, Sculpture } from "../sculpt";

/** The top step. Standing on it is a win. */
export const PODIUM = { x: 10, z: 12, w: 6, d: 4, high: 9 };

/** The wall of wins, as a cup and a podium you can stand on. */
export function whop() {
  const s = new Sculpture();
  s.layer(0, disc(5, () => "k"), { x: 8 }).layer(3, disc(4, () => "d"), { x: 9, z: 1, h: 1 });
  s.put("tile", "gold", [10, 0, 10], [6, 1, 3], { clip: true, print: { face: "front", art: "text", text: "16k winners", ink: "black" } });
  for (const [y, w, h, c] of [[4, 4, 1, "orange"], [5, 2, 6, "amber"], [11, 4, 1, "orange"], [12, 6, 3, "orange"], [15, 8, 6, "orange"], [21, 8, 1, "amber"], [22, 6, 1, "yellow"]] as const) s.put("round", c, [13 - w / 2, y, 5 - w / 2], [w, w, h]);
  // Handles.
  for (const [x, inner] of [[6, 7], [19, 17]] as const) {
    s.put("brick", "amber", [Math.min(x, inner), 20, 4], [3, 2, 1], { clip: true }).put("round", "amber", [x, 17, 4], [1, 1, 3]).put("round", "amber", [x, 14, 4], [1, 1, 3]);
    s.put("brick", "amber", [Math.min(x, inner), 13, 4], [3, 1, 1], { clip: true });
  }
  s.put("tile", "yellow", [12, 16, 9], [2, 1, 5], { clip: true, print: { face: "front", art: "star", ink: "red" } });
  const step = (x: number, courses: number, c: Color, place: string) => {
    for (let i = 0; i < courses; i++) s.put("brick", c, [x, i * 3, PODIUM.z], [6, 2, 3]).put("brick", c, [x, i * 3, PODIUM.z + 2], [6, 1, 3]);
    s.put("tile", c, [x, 0, PODIUM.z + 3], [6, 1, courses * 3], { clip: true, print: { face: "front", art: "text", text: place, ink: "white" } });
  };
  step(4, 2, "slate", "2"); step(10, 3, "orange", "1"); step(16, 1, "maroon", "3");
  s.bring(banner(22, "orange", 3, 8), 2, 0, 3).bring(banner(22, "amber", 3, 8), 22, 0, 3);
  // What is left of the last party.
  for (const [c, x, z] of [["yellow", 1, 15], ["azure", 3, 17], ["pink", 24, 15], ["lime", 23, 12], ["red", 1, 9], ["azure", 23, 17]] as const) s.put("round", c, [x, 0, z], [1, 1, 1]);
  return s.parts;
}
