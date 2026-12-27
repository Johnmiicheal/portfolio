import type { Part } from "../parts";
import { Sculpture } from "../sculpt";

function duck(): Part[] {
  const s = new Sculpture();
  s.layer(0, ["..yy..", ".yyyy.", "yyyyyy", "yyyyyy", "yyyyyy", ".yyyy."]).layer(3, [".yyyy.", "yyyyyy", "yyyyyy", "yyyyyy", "yyyyyy", ".yyyy."]);
  s.layer(6, ["..yy..", ".yyyy.", ".yyyy.", ".yyyy.", ".yyyy.", ".yyyy."]).put("curve", "yellow", [2, 9, 0], [2, 2, 3], { turn: 2 });
  s.layer(9, [".yyyy.", ".yyyy.", ".yyyy."], { z: 3 }).put("brick", "orange", [2, 9, 6], [2, 1, 1], { clip: true }).put("tile", "orange", [2, 10, 6], [2, 1, 1]);
  s.layer(12, [".yyyy.", ".yyyy.", ".kyyk."], { z: 3, h: 2 }).layer(14, [".yyyy.", ".yyyy.", ".yyyy."], { z: 3, h: 1 });
  for (const x of [0, 5]) s.put("slope", "amber", [x, 6, 2], [1, 3, 2], { turn: 2 });
  return s.put("curve", "yellow", [2, 15, 4], [2, 2, 2]).parts;
}

/** The hedges, seen from above, with paths three studs wide. In at the front, right, up, over the top, and back down to face the duck. */
const HEDGE = [
  "GGGGGGGGGGGGGGGGGGGGG",
  "G...G.......G.......G",
  "G...G.......G.......G",
  "G...G.......G.......G",
  "G...G.......G...G...G",
  "G...G.......G...G...G",
  "G...G.......G...G...G",
  "G...G.......G...G...G",
  "G...G.......G...G...G",
  "G...G...........G...G",
  "G...G...........G...G",
  "G...G...........G...G",
  "G...GGGGGGGGGGGGG...G",
  "G...................G",
  "G...................G",
  "G...................G",
  "GGGGGGGGG...GGGGGGGGG",
];
const FRONT = 18;

/** A campus you can get lost in, with the duck from the hackathon it won in the middle. */
export function mazebox() {
  const at = { x: 1, z: FRONT - HEDGE.length + 1 }, s = new Sculpture().layer(0, HEDGE, at).layer(3, HEDGE, at);
  // Clipped tops in a lighter green, and a few blooms.
  s.layer(6, HEDGE.map((row, z) => [...row].map((c, x) => c === "G" && (x * 7 + z * 3) % 11 ? "g" : c).join("")), { ...at, h: 1 });
  HEDGE.forEach((row, z) => [...row].forEach((c, x) => { if (c === "G" && at.z + z < FRONT && (x * 5 + z * 11) % 17 === 0) s.put("flower", x % 2 ? "white" : "pink", [at.x + x, 7, at.z + z], [1, 1, 2]); }));
  s.put("arch", "mist", [at.x + 8, 7, FRONT], [5, 1, 9]).bring(duck(), at.x + 5, 0, at.z + 1);
  // You are here.
  return s.put("cone", "red", [24, 0, 14], [1, 1, 3]).put("round", "red", [23, 3, 13], [2, 2, 3]).put("dome", "red", [23, 6, 13], [2, 2, 2]).parts;
}
