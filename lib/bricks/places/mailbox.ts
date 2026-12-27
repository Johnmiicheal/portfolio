import { bench, bush, lamp } from "../kit";
import type { Color } from "../parts";
import { Sculpture } from "../sculpt";

/** A British post box, bigger than you, with a bench to wait on. */
export function mailbox() {
  const s = new Sculpture(), cx = 13, cz = 7;
  const round = (y: number, w: number, color: Color, h: number) => s.put("round", color, [cx - w / 2, y, cz - w / 2], [w, w, h]);
  round(0, 8, "black", 3);
  for (let i = 0; i < 6; i++) round(3 + i * 3, 6, "red", 3);
  s.put("tile", "white", [cx - 1, 6, cz + 3], [2, 1, 6], { clip: true, print: { face: "front", art: "envelope", ink: "red" } }).put("tile", "black", [cx - 1, 15, cz + 3], [2, 1, 2], { clip: true });
  round(21, 8, "red", 1); round(22, 6, "red", 1);
  s.put("dome", "red", [cx - 2, 23, cz - 2], [4, 4, 3]);
  // Letters that didn't fit.
  for (const [c, x, z, ink] of [["white", 18, 9, "azure"], ["cream", 5, 11, "magenta"], ["white", 17, 13, "red"], ["cream", 9, 14, "azure"]] as const) s.put("tile", c, [x, 0, z], [3, 2, 1], { print: { face: "top", art: "envelope", ink } });
  return s.bring(bench(), 2, 0, 6).bring(lamp(), 6, 0, 4).bring(bush(2, ["red", "white"]), 20, 0, 3).bring(bush(6, ["yellow", "red"]), 2, 0, 1).parts;
}
