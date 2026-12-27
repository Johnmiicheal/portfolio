import { sheet, Sculpture } from "../sculpt";

/** The page you draw on by walking. Kept bare, so the feet have somewhere to go. */
export const PAGE = { x: 2, z: 3, w: 16, d: 13, high: 2 };

/** A desk seen from the pencil's side: a pad to draw on, and a camera that judges what you drew. */
export function drawly() {
  const s = new Sculpture();
  s.layer(0, sheet(PAGE.w + 2, PAGE.d + 2, "brown"), { x: 1, z: 2, h: 1 }).layer(1, sheet(PAGE.w, PAGE.d, "white"), { x: PAGE.x, z: PAGE.z, h: 1, kind: "tile" });
  for (let x = 2; x < 18; x += 2) s.put("round", "silver", [x, 1, 2], [1, 1, 2]);
  s.put("cone", "nougat", [20, 0, 3], [2, 2, 3]);
  for (let i = 0; i < 7; i++) s.put("brick", "coral", [20, 3 + i * 3, 3], [2, 2, 3]);
  s.put("round", "gold", [20, 24, 3], [2, 2, 1]).put("round", "gold", [20, 25, 3], [2, 2, 1]).put("round", "pink", [20, 26, 3], [2, 2, 3]);
  // Pots of colour, and crayons, one worn down.
  s.put("round", "white", [23, 0, 6], [2, 2, 3]).put("round", "coral", [23, 3, 6], [2, 2, 1]).put("round", "white", [23, 0, 9], [2, 2, 3]).put("round", "azure", [23, 3, 9], [2, 2, 1]);
  (["azure", "yellow", "lime"] as const).forEach((c, i) => s.put("round", c, [24, 0, 12 + i * 2], [1, 1, i === 1 ? 3 : 5]).put("cone", c, [24, i === 1 ? 3 : 5, 12 + i * 2], [1, 1, 2]));
  // The judge: a camera on three legs, with its light on.
  for (const [x, z] of [[19, 12], [21, 12], [20, 15]] as const) s.put("bar", "black", [x, 0, z], [1, 1, 9]);
  s.put("brick", "slate", [19, 9, 12], [3, 4, 1]).put("brick", "black", [19, 10, 12], [3, 3, 3]).put("brick", "black", [19, 13, 12], [3, 3, 2]);
  s.put("round", "azure", [18, 11, 13], [1, 1, 2], { clip: true }).put("round", "red", [21, 15, 12], [1, 1, 1]).put("tile", "slate", [19, 15, 13], [2, 1, 2]);
  return s.parts;
}
