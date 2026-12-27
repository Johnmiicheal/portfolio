import type { Color } from "../parts";
import { disc, Sculpture } from "../sculpt";

/** An observatory that looks at brands, and the ranking it came back with. */
export function brandscope() {
  const s = new Sculpture();
  const wall = (y: number, r: number, ink: string) => { const n = Math.ceil(r); s.layer(y, disc(r, (_x, _z, out) => out > r - 1.6 ? ink : "."), { x: 9 - n, z: 8 - n }); };
  s.layer(0, disc(8, () => "f"), { x: 1, h: 1 }).layer(1, disc(7, () => "u"), { x: 2, z: 1 });
  for (let c = 1; c < 5; c++) wall(1 + c * 3, 6.2, c === 4 ? "B" : "w");
  s.layer(16, disc(7, () => "f"), { x: 2, z: 1, h: 1 });
  wall(17, 6.2, "L");
  // The dome, one ring at a time, open where the telescope looks out.
  for (const [y, r] of [[20, 6.2], [23, 5.7], [26, 4.9], [29, 3.6]] as const) {
    const n = Math.ceil(r);
    s.layer(y, disc(r, (x, z, out) => (x === n - 1 || x === n) && z >= n ? "." : out > r - 2.4 ? "u" : "."), { x: 9 - n, z: 8 - n });
  }
  s.layer(32, disc(2, () => "u"), { x: 7, z: 6, h: 1 }).shed();
  // The telescope: a stand inside, the tube through the gap.
  s.put("brick", "slate", [8, 17, 7], [2, 2, 3]).put("brick", "slate", [8, 20, 7], [2, 2, 3]);
  s.put("brick", "white", [8, 23, 6], [2, 6, 3]).put("brick", "white", [8, 26, 9], [2, 6, 2]).put("round", "navy", [8, 28, 13], [2, 2, 2]);
  s.put("tile", "azure", [8, 25, 15], [2, 1, 4], { clip: true });
  s.put("door", "navy", [8, 1, 15], [2, 1, 12], { clip: true });
  // Where each brand came.
  const bars: [Color, number][] = [["lime", 2], ["green", 4], ["forest", 6], ["green", 5], ["lime", 3]];
  bars.forEach(([color, high], i) => {
    const z = 2 + i * 3;
    for (let c = 0; c < high; c++) s.put("brick", color, [20, c * 3, z], [3, 2, 3]);
    if (high === 6) s.put("tile", "yellow", [20, high * 3, z], [3, 2, 1], { print: { face: "top", art: "star", ink: "red" } });
  });
  return s.parts;
}
