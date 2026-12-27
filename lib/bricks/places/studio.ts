import type { Part } from "../parts";
import { Sculpture } from "../sculpt";

const light = (): Part[] => new Sculpture().put("round", "black", [0, 0, 0], [2, 2, 1]).put("bar", "slate", [0, 1, 0], [1, 1, 11])
  .put("brick", "black", [0, 12, 0], [2, 1, 4]).put("tile", "glow", [0, 12, 1], [2, 1, 4], { clip: true }).put("tile", "black", [0, 16, 0], [2, 2, 1]).parts;

const SCREEN = [
  "kkkkkkkkkkkkkkkk", "keeeeeeeeeeeeeek", "keeeeewweeeeeeek", "keeeeewwwweeeeek", "keeeeewwwwwweeek",
  "keeeeewwwweeeeek", "keeeeewweeeeeeek", "keeeeeeeeeeeeeek", "krrrrrwllllllllk", "kkkkkkkkkkkkkkkk",
];

/** Where tutors film their lessons: a set, a camera on rails, and a clapperboard. */
export function studio() {
  const s = new Sculpture().floor(0, [4, 1, 18, 9], "slate").solid(1, 1, [6, 2, 14, 2], "black").wall(4, SCREEN, 2, { x: 5, z: 2, h: 2 });
  for (const x of [5, 13]) s.put("tile", "black", [x, 24, 2], [8, 2, 1]);
  // Desk, laptop, books, tea.
  s.put("brick", "nougat", [9, 1, 7], [1, 2, 4]).put("brick", "nougat", [15, 1, 7], [1, 2, 4]).put("brick", "tan", [9, 5, 7], [7, 2, 1]);
  s.put("tile", "silver", [11, 6, 7], [2, 1, 3], { print: { face: "front", art: "star", ink: "teal" } }).put("tile", "red", [14, 6, 7], [2, 1, 1]).put("round", "white", [9, 6, 8], [1, 1, 2]);
  // Camera on rails.
  for (let x = 6; x < 20; x += 3) s.put("brick", "bark", [x, 0, 12], [1, 4, 1]);
  for (const z of [12, 15]) s.put("tile", "silver", [6, 1, z], [6, 1, 1]).put("tile", "silver", [12, 1, z], [7, 1, 1]);
  s.put("brick", "black", [9, 1, 13], [4, 2, 2]).put("round", "slate", [10, 3, 13], [2, 2, 3]).put("round", "slate", [10, 6, 13], [2, 2, 3]).put("brick", "teal", [9, 9, 12], [4, 3, 3]);
  s.put("round", "slate", [9, 12, 12], [2, 2, 2]).put("round", "slate", [11, 12, 12], [2, 2, 2]).put("round", "azure", [10, 9, 11], [1, 1, 2], { clip: true });
  s.bring(light(), 1, 0, 9).bring(light(), 23, 0, 9);
  s.put("tile", "white", [20, 0, 15], [5, 1, 6], { print: { face: "front", art: "text", text: "Take 1", ink: "black" } }).put("brick", "black", [20, 0, 14], [5, 1, 7]).layer(7, ["kwkwk"], { x: 20, z: 14, h: 2 });
  // The director's chair.
  for (const [x, z] of [[2, 14], [4, 14], [2, 16], [4, 16]] as const) s.put("bar", "black", [x, 0, z], [1, 1, 5]);
  return s.put("brick", "teal", [2, 5, 14], [3, 3, 1]).put("tile", "teal", [2, 6, 16], [3, 1, 4]).parts;
}
