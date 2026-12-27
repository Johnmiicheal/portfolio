import type { Ground } from "./ground";
import { bench, lamp, planter, tree } from "./kit";
import type { Color, Part } from "./parts";
import { type Opening, Sculpture, sheet } from "./sculpt";

/** The other side of the water. */
export const LONDON = { x: 350, z: 90, w: 94, d: 88 };
/**
 * The bridge runs left to right, and `deck` plates up. The gap in the middle is for two leaves that open for boats, which
 * are in sights.ts because they move.
 */
export const BRIDGE = { x: 292, z: 144, long: 60, wide: 16, deck: 12, gap: 22, open: 16 };
/** How high above the road the chains are, every other stud from the bank to a tower. */
export const CHAIN = [3, 5, 8, 12, 17];
/** The wheel: where its hub is, and how far out its rim. */
export const EYE = { x: 420, y: 17.4, z: 127, r: 12.9 };
export const TOWER = { x: 362, z: 110 };
/** Where its clock faces are, and how big. */
export const CLOCK = { low: 44, size: 8 };

const pane = (side: Opening["side"], at: number, up: number, w: number, high: number, color: Color): Opening => ({ side, at, up, w, high, fill: "window", color });

/** The clock tower. People call it Big Ben, though that is only the bell. */
export function bigBen(): Part[] {
  const s = new Sculpture().solid(0, 1, [0, 0, 12, 12], "sand").floor(3, [0, 0, 12, 12], "tan");
  // Corners and ribs in dark stone, light stone and tall windows between them, tied together every six bricks.
  let y = 4;
  for (let storey = 0; storey < 3; storey++) {
    for (const half of [0, 6]) {
      for (const x of [1, 9]) for (const z of [1, 9]) s.put("brick", "sand", [x, y + half, z], [2, 2, 6]);
      for (const [z, turn] of [[10, 0], [1, 2]] as const) { for (const x of [3, 7]) s.put("brick", "tan", [x, y + half, z], [2, 1, 6]); s.put("window", "sand", [5, y + half, z], [2, 1, 6], { turn }); }
      for (const [x, turn] of [[10, 1], [1, 3]] as const) { for (const z of [3, 7]) s.put("brick", "tan", [x, y + half, z], [1, 2, 6]); s.put("window", "sand", [x, y + half, 5], [1, 2, 6], { turn }); }
    }
    s.floor(y + 12, [storey === 2 ? 0 : 1, storey === 2 ? 0 : 1, storey === 2 ? 12 : 10, storey === 2 ? 12 : 10], "sand");
    y += 13;
  }
  // The four faces.
  s.room(43, 8, [0, 0, 12, 12], "tan");
  const { low, size } = CLOCK, print = { face: "front", art: "dial", ink: "black" } as const;
  for (const [x, z, turn] of [[2, 12, 0], [2, -1, 2], [12, 2, 1], [-1, 2, 3]] as const) s.put("tile", "white", [x, low, z], turn % 2 ? [1, size, 20] : [size, 1, 20], { turn, clip: true, print });
  // Where the bell hangs, then the roof in two goes, with gold on it.
  s.floor(67, [0, 0, 12, 12], "gold");
  for (const x of [1, 3, 5, 6, 8, 10]) for (const z of [1, 10]) s.put("round", "tan", [x, 68, z], [1, 1, 6]);
  for (const z of [3, 5, 6, 8]) for (const x of [1, 10]) s.put("round", "tan", [x, 68, z], [1, 1, 6]);
  s.put("round", "gold", [5, 68, 5], [2, 2, 3]);
  s.floor(74, [0, 0, 12, 12], "sand").hip(75, [0, 0, 12, 12], "slate", 3).floor(84, [3, 3, 6, 6], "gold");
  for (const x of [3, 8]) for (const z of [3, 8]) s.put("round", "tan", [x, 85, z], [1, 1, 5]);
  s.put("round", "glow", [5, 85, 5], [2, 2, 5]).floor(90, [3, 3, 6, 6], "gold").hip(91, [3, 3, 6, 6], "slate", 2);
  return s.put("brick", "slate", [5, 97, 5], [2, 2, 3]).put("cone", "slate", [5, 100, 5], [2, 2, 8]).parts;
}

/** The end of Parliament that stands beside it. */
export function parliament(w: number): Part[] {
  const s = new Sculpture().floor(0, [0, 0, w, 10], "sand"), windows: Opening[] = [];
  for (let at = 2; at < w - 3; at += 4) for (const up of [0, 3]) windows.push(pane("front", at, up, 2, up ? 2 : 3, "sand"));
  s.room(1, 5, [0, 1, w, 8], "tan", windows).floor(16, [0, 0, w, 10], "sand");
  s.hip(17, [0, 1, w, 8], "slate", 2);
  for (let x = 0; x < w; x += 4) s.put("round", "tan", [x, 1, 9], [1, 1, 6]).put("round", "tan", [x, 7, 9], [1, 1, 9]).put("round", "tan", [x, 17, 9], [1, 1, 3]).put("cone", "gold", [x, 20, 9], [1, 1, 3]);
  return s.parts;
}

/** Two towers and what hangs between them. Heights count from the water, since it stands in it. */
export function towerBridge(land: number): Part[] {
  const s = new Sculpture(), { long, wide, deck, gap, open } = BRIDGE, flip = (x: number, w: number, right: boolean) => right ? long - x - w : x;
  for (const right of [false, true]) {
    const at = (x: number, w: number) => flip(x, w, right);
    // Up from the bank in three steps.
    s.bring(new Sculpture().floor(0, [0, 0, 8, 8], "silver").parts.map((p) => ({ ...p, h: 3 })), at(0, 8), land, 4);
    s.bring(new Sculpture().solid(0, 1, [0, 0, 6, 8], "mist").parts, at(2, 6), land + 3, 4);
    s.layer(land + 6, sheet(4, 8, "silver"), { x: at(4, 4), z: 4, h: 2 });
    // The pier it stands on, and the road.
    s.solid(0, 3, [at(14, 8), 0, 8, wide], "mist").layer(9, sheet(8, wide, "silver"), { x: at(14, 8), h: 2 });
    s.put("brick", "slate", [at(4, 12), deck - 1, 4], [12, 8, 1]).put("brick", "slate", [at(16, 6), deck - 1, 4], [6, 8, 1]);
    // What the chains hang on to the road with. The chains themselves are in sights.ts, because they curve.
    CHAIN.forEach((high, i) => { for (const z of [4, 11]) s.put("bar", "white", [at(4 + i * 2, 1), deck, z], [1, 1, high]).put("fence", "white", [at(5 + i * 2, 1), deck, z], [1, 1, 3]); });
    // The tower: an arch to walk through, then rooms nobody has ever seen the inside of.
    const t = at(14, 8);
    for (let y = deck - 1; y < 50; y += 6) for (const x of [0, 6]) for (const z of [0, 14]) s.put("round", "cream", [t + x, y, z], [2, 2, y > 45 ? 4 : 6]);
    for (const y of [11, 17]) {
      for (const x of [0, 6]) for (const z of [2, 12]) s.put("brick", "tan", [t + x, y, z], [2, 2, 6]);
      for (const z of [0, 15]) s.put(y === 17 ? "window" : "brick", "tan", [t + 2, y, z], [4, 1, 6], { turn: z ? 0 : 2 });
    }
    for (const x of [0, 6]) s.put("arch", "tan", [t + x, 23, 2], [2, 12, 9], { turn: 1 });
    for (const z of [0, 15]) s.put("brick", "tan", [t + 2, 23, z], [4, 1, 9]);
    s.put("brick", "azure", [t + 2, 32, 0], [4, 16, 1]);
    for (const x of [0, 6]) s.put("brick", "azure", [t + x, 32, 2], [2, 12, 1]);
    for (const y of [33, 39]) {
      for (const z of [0, 15]) s.put("window", y === 33 ? "white" : "tan", [t + 2, y, z], [4, 1, 6], { turn: z ? 0 : 2 });
      for (const x of [0, 7]) { for (const z of [2, 10]) s.put("brick", "tan", [t + x, y, z], [1, 4, 6]); s.put("window", "white", [t + x, y, 6], [1, 4, 6], { turn: x ? 1 : 3 }); }
    }
    for (const x of [0, 7]) s.put("brick", "cream", [t + x, 45, 2], [1, 12, 6]);
    for (const z of [0, 15]) s.put("brick", "cream", [t + 2, 45, z], [4, 1, 6]);
    s.layer(51, sheet(8, wide, "white"), { x: t, h: 1 });
    for (const x of [0, 6]) for (const z of [0, 14]) s.put("cone", "steel", [t + x, 52, z], [2, 2, 7]);
    s.hip(52, [t + 1, 2, 6, 12], "steel", 2).put("brick", "steel", [t + 3, 58, 4], [2, 8, 1]);
    for (const z of [4, 10]) s.put("cone", "steel", [t + 3, 59, z], [2, 2, 8]);
    s.put("ridge", "gold", [t + 3, 59, 6], [2, 4, 3], { turn: 1 });
  }
  // The two walkways high above the road.
  for (const z of [3, 11]) {
    s.put("brick", "azure", [gap, 39, z], [open, 2, 2], { clip: true });
    for (let x = gap; x < gap + open; x += 4) s.put("fence", "white", [x, 41, z + 1], [4, 1, 4]).put("fence", "white", [x, 41, z], [4, 1, 4]);
    s.put("brick", "azure", [gap, 45, z], [open, 2, 2], { clip: true });
  }
  return s.parts;
}

/** Two legs leaning together, with the axle on top. The wheel hangs in front of them. */
export function eyeLegs(): Part[] {
  const s = new Sculpture();
  for (let c = 0; c < 13; c++) { const off = Math.round(9 * (1 - c / 12)); s.put("brick", "white", [12 - 3 - off, c * 3, 0], [3, 2, 3]).put("brick", "white", [12 + off, c * 3, 0], [3, 2, 3]); }
  return s.put("brick", "white", [9, 39, 0], [6, 2, 3]).parts;
}

function phoneBox(): Part[] {
  const s = new Sculpture().put("brick", "red", [0, 0, 0], [3, 3, 1]);
  for (const x of [0, 2]) for (const z of [0, 2]) s.put("brick", "red", [x, 1, z], [1, 1, 12]);
  for (const [x, z, turn] of [[1, 2, 0], [2, 1, 1], [1, 0, 2], [0, 1, 3]] as const) s.put("window", "red", [x, 1, z], [1, 1, 12], { turn });
  return s.put("brick", "white", [0, 13, 0], [3, 3, 1]).put("brick", "red", [0, 14, 0], [3, 3, 1]).put("tile", "red", [1, 15, 1], [1, 1, 1]).parts;
}
const postBox = (): Part[] => new Sculpture().put("round", "black", [0, 0, 0], [2, 2, 1]).put("round", "red", [0, 1, 0], [2, 2, 9]).put("dome", "red", [0, 10, 0], [2, 2, 2]).parts;

/** Two decks, and nobody has ever got the front seat upstairs. */
function doubleDecker(): Part[] {
  const s = new Sculpture();
  for (const x of [1, 9]) for (const z of [0, 4]) s.put("wheel", "black", [x, 0, z], [2, 1, 5], { turn: 1, clip: true });
  s.put("brick", "slate", [0, 2, 1], [13, 3, 3]).put("brick", "red", [0, 5, 0], [13, 5, 1]);
  for (const y of [6, 14]) {
    for (const z of [0, 4]) { for (const x of [0, 6, 12]) s.put("brick", "red", [x, y, z], [1, 1, 6]); for (const x of [1, 7]) s.put("window", "red", [x, y, z], [5, 1, 6], { turn: z ? 0 : 2 }); }
    s.put("window", "red", [12, y, 1], [1, 3, 6], { turn: 1 }).put("brick", "red", [0, y, 1], [1, 3, 6]);
    s.put("brick", y === 6 ? "cream" : "red", [0, y + 6, 0], [13, 5, 1]).put(y === 6 ? "brick" : "tile", y === 6 ? "red" : "white", [0, y + 7, 0], [13, 5, 1]);
  }
  for (const z of [0, 4]) s.put("round", "glow", [13, 6, z], [1, 1, 1], { clip: true });
  return s.parts;
}

/** Lays the land and says what stands on it. Everything here is measured from the corner of the map. */
export function london(ground: Ground, land: number, name: (text: string, w: number) => readonly Part[]) {
  const { x: x0, z: z0, w, d } = LONDON, cx = x0 + w / 2, cz = z0 + d / 2;
  const edge = (x: number, z: number) => { const dx = Math.abs(x + 0.5 - cx) / (w / 2), dz = Math.abs(z + 0.5 - cz) / (d / 2); return (dx ** 5 + dz ** 5) ** 0.2; };
  ground.fill(x0, z0, w, d, (x, z) => { const out = edge(x, z); return out > 1 ? undefined : out > 0.93 ? { level: land, color: (x + z) % 7 ? "mist" : "silver", smooth: true } : { level: land, color: Math.sin(x * 0.19) + Math.sin(z * 0.23) > 0.8 ? "meadow" : "green", smooth: false }; });
  const path = (x: number, z: number, pw: number, pd: number) => ground.fill(x, z, pw, pd, (i, j) => ground.level(i, j) ? { level: land, color: (Math.floor(i / 2) + Math.floor(j / 2)) % 5 ? "mist" : "silver", smooth: true } : undefined);
  // The way off the bridge, on to the wheel, and up to the tower.
  ground.fill(BRIDGE.x + BRIDGE.long - 9, BRIDGE.z + 2, 12, 12, { level: land, color: "mist", smooth: true });
  path(BRIDGE.x + BRIDGE.long, 147, 78, 10); path(364, 122, 8, 26); path(410, 118, 20, 30);
  ground.fill(352, 132, 88, 9, (x, z) => ground.level(x, z) ? { level: land, color: z === 136 && x % 6 < 3 ? "white" : z === 132 || z === 140 ? "mist" : "slate", smooth: true } : undefined);

  const things: { parts: readonly Part[]; x: number; z: number }[] = [
    { parts: bigBen().map((p) => ({ ...p, x: p.x })), x: TOWER.x, z: TOWER.z }, { parts: parliament(24), x: TOWER.x + 14, z: TOWER.z + 1 },
    { parts: eyeLegs(), x: EYE.x - 12, z: EYE.z - 5 }, { parts: doubleDecker(), x: 384, z: 134 },
    { parts: phoneBox(), x: 376, z: 143 }, { parts: phoneBox(), x: 380, z: 143 }, { parts: postBox(), x: 386, z: 144 }, { parts: name("London", 8), x: 358, z: 158 },
    ...[357, 392, 434].map((x) => ({ parts: lamp(), x, z: 145 })), ...[372, 404, 428].map((x) => ({ parts: lamp(), x, z: 157 })),
    ...[[354, 124], [374, 100], [390, 104], [402, 102], [436, 146], [355, 104], [434, 104]].map(([x, z], i) => ({ parts: tree(3, 6, ["green", "forest", "lime"], i + 90), x: x!, z: z! })),
    ...[372, 392, 412].map((x) => ({ parts: planter(4, ["coral", "white", "azure"]), x: x + 8, z: 159 })), ...[370, 390, 410].map((x) => ({ parts: bench(), x: x + 2, z: 163 })),
  ];
  return { things, benches: [372, 392, 412].map((x) => ({ x, z: 163 })) };
}
