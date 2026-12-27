import { planter } from "../kit";
import type { Color } from "../parts";
import { type Opening, Sculpture } from "../sculpt";

/** One of the three agents, holding what it does. */
const agent = (body: Color, holds: "envelope" | "clock" | "check") => new Sculpture()
  .put("round", "slate", [0, 0, 0], [2, 2, 1]).put("brick", body, [0, 1, 0], [2, 2, 3]).put("brick", body, [0, 4, 0], [2, 2, 2])
  .put("round", "slate", [0, 6, 0], [1, 1, 1]).put("brick", "white", [0, 7, 0], [2, 2, 3])
  .put("tile", "black", [0, 7, 2], [2, 1, 2], { clip: true, print: { face: "front", art: "shades", ink: "azure" } })
  .put("round", body, [0, 10, 0], [2, 2, 1]).put("bar", "slate", [0, 11, 0], [1, 1, 2]).put("round", "red", [0, 13, 0], [1, 1, 1])
  .put("tile", "white", [0, 2, 2], [2, 1, 4], { clip: true, print: { face: "front", art: holds, ink: "black" } }).parts;

/** Column and row of the rooms that are taken. */
const TAKEN = new Set(["1 0", "3 0", "0 1", "2 1", "4 1"]);

/** A hotel that fills itself. Its windows are the calendar, and the green ones are booked. */
export function flowdeck() {
  const s = new Sculpture().floor(0, [2, 1, 22, 11], "mist");
  const wall = (c: number): Color => c === 0 ? "navy" : c < 4 ? "purple" : c < 7 ? "magenta" : "red";
  const open: Opening[] = [
    { side: "front", at: 8, up: 0, w: 4, high: 3, fill: "door", color: "navy" },
    ...[2, 14].map((at): Opening => ({ side: "front", at, up: 1, w: 4, high: 2, fill: "window", color: "gold" })),
    ...[1, 4, 7].flatMap((up) => (["left", "right"] as const).map((side): Opening => ({ side, at: 3, up, w: 3, high: 2, fill: "window", color: "white" }))),
  ];
  for (let row = 0; row < 2; row++) for (let i = 0; i < 5; i++) open.push({ side: "front", at: 2 + i * 3 + (i > 2 ? 2 : i > 1 ? 1 : 0), up: 4 + row * 3, w: 2, high: 2, fill: "window", color: TAKEN.has(`${i} ${row}`) ? "lime" : "white" });
  s.room(1, 10, [3, 2, 20, 9], wall, open).floor(31, [2, 1, 22, 11], "white").room(32, 1, [3, 2, 20, 9], "white");
  // Awning, carpet, name.
  s.eave("curve", ["gold"], [10, 10, 11], 6, [2, 2, 3]);
  for (const z of [12, 14, 16]) s.put("tile", "red", [11, 0, z], [4, 2, 1]);
  s.put("tile", "navy", [7, 35, 10], [12, 1, 7], { print: { face: "front", art: "text", text: "Flowdeck", ink: "white" } });
  // The roof has a pool, somewhere to lie, and shade.
  s.put("brick", "white", [6, 32, 4], [8, 1, 2]).put("brick", "white", [6, 32, 8], [8, 1, 2]).put("brick", "white", [6, 32, 5], [1, 3, 2]).put("brick", "white", [13, 32, 5], [1, 3, 2]);
  s.layer(32, ["aaaLaa", "aLaaaa", "aaaaLa"], { x: 7, z: 5, h: 1, kind: "tile" });
  for (const [x, c] of [[15, "magenta"], [18, "coral"]] as const) s.put("tile", c, [x, 32, 6], [2, 2, 1]).put("slope", c, [x, 32, 4], [2, 2, 2]);
  s.put("bar", "white", [17, 32, 5], [1, 1, 8]).put("cone", "yellow", [15, 40, 3], [4, 4, 2]);
  s.bring(agent("purple", "envelope"), 3, 0, 14).bring(agent("magenta", "clock"), 7, 0, 14).bring(agent("coral", "check"), 17, 0, 14);
  return s.bring(planter(3, ["magenta", "lavender"]), 21, 0, 13).parts;
}
