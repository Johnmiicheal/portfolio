import { LABELS } from "@/content/book";
import { GRID, HALF, LENGTH, placeAt, ROAD } from "./circuit";
import { posts, underTrack, YARD } from "./coaster";
import { Ground } from "./ground";
import { banner, bench, bush, lamp, pine, planter, tree } from "./kit";
import { liverpool } from "./liverpool";
import { BRIDGE, london, towerBridge } from "./london";
import { type ModelId, MODELS, nameBricks, place, sign } from "./models";
import { type Box, boxOf, type Color, dice, type Part } from "./parts";
import { PAGE } from "./places/drawly";
import { PODIUM } from "./places/whop";
import { Sculpture } from "./sculpt";
import { curve, nearest, pave } from "./trail";

export type SetId = ModelId | "about";
export type Spot = { x: number; z: number };
/** A spot, and how many plates up it is. */
export type Treasure = Spot & { y: number };
/** Somewhere to sit: the top of it, and which way you look. */
export type Seat = Treasure & { facing: number };
/** A patch that does something when you stand on it. */
export type Patch = Spot & { w: number; d: number; y: number };
/** Where a boat is tied up, and which way it points. */
export type Berth = Spot & { facing: number; hull: Color; sail: Color };
export type Water = { x0: number; x1: number; z0: number; z1: number };

export type Town = {
  readonly w: number; readonly d: number;
  readonly ground: Ground;
  readonly sets: ReadonlyMap<SetId, readonly Part[]>;
  /** Trees, lamps and the like. They come apart too, but there is nothing to read about them. */
  readonly scenery: readonly Part[];
  /** Where to stand to read about a place. */
  readonly doors: ReadonlyMap<SetId, Spot>;
  /** The back left corner of the piece of land each place stands on. */
  readonly lots: ReadonlyMap<ModelId, Spot>;
  /** Where each place hides its gold brick. */
  readonly gold: ReadonlyMap<SetId, Treasure>;
  readonly seats: readonly Seat[];
  /** The sea goes on past the edge of the map, as far as this. */
  readonly sea: Water;
  readonly boats: readonly Berth[];
  readonly pier: Patch;
  /** The paper in front of Drawly, and the top step at Whop Wins. */
  readonly page: Patch; readonly podium: Patch;
  readonly start: Spot;
};

/** The main island, and everything: that, the water, and the bit of London across it. Whole squares of 24, because the sea is drawn in those. */
const WIDE = 308, DEEP = 205, MIDDLE = WIDE / 2, ALL = { w: 456, d: 216 }, SEA: Water = { x0: -72, x1: 528, z0: -72, z1: 288 };
const LAND = 3, HILLTOP = 9;
/** The piece of land every place gets. */
export const BLOCK = { w: 26, d: 20 };
/**
 * Where everything is: the back left corner of its land, how far the sign is off the middle, the colour of its lawn, and
 * where its gold brick is hidden, counted from that corner, with a height in plates. Put down by eye, one at a time. No two
 * line up, and no two gold bricks are in the same sort of spot.
 */
const PLAN: Record<ModelId, { x: number; z: number; sign: number; lawn: Color; gold: readonly [x: number, z: number, high: number] }> = {
  career: { x: 21, z: 47, sign: -4, lawn: "sage", gold: [22, 1, 36] }, // the last step
  tabetai: { x: 69, z: 36, sign: 3, lawn: "mist", gold: [24.5, 1.5, 0] }, // round the back
  greynote: { x: 113, z: 32, sign: -4, lawn: "green", gold: [-3, 7, 0] }, // beside the school
  airobosoc: { x: 176, z: 37, sign: 2, lawn: "meadow", gold: [5.5, 3, 0] }, // under the blossom
  braze: { ...YARD, sign: -5, lawn: "sand", gold: [1.5, 11, 0] }, // between the tracks
  flowdeck: { x: 17, z: 93, sign: 5, lawn: "silver", gold: [13, 15, 1] }, // on the red carpet
  brandscope: { x: 74, z: 88, sign: -3, lawn: "sage", gold: [21.5, 9, 19] }, // first place
  drawly: { x: 136, z: 82, sign: -4, lawn: "tan", gold: [10, 9.5, 2] }, // the nose
  quasar: { x: 199, z: 91, sign: 4, lawn: "lavender", gold: [8, 11.6, 3] }, // behind the columns
  nest: { x: 262, z: 59, sign: -3, lawn: "green", gold: [7, -2, 0] }, // in the back garden
  ojami: { x: 48, z: 137, sign: 5, lawn: "nougat", gold: [15.5, 15.5, 0] }, // among the crates
  studio: { x: 96, z: 145, sign: -2, lawn: "steel", gold: [12.5, 5.5, 1] }, // on set
  mazebox: { x: 172, z: 138, sign: 4, lawn: "tan", gold: [9, 10.8, 0] }, // the middle of the maze
  whop: { x: 217, z: 144, sign: -4, lawn: "silver", gold: [13, 14, 9] }, // on top of the podium
  mailbox: { x: 261, z: 121, sign: 3, lawn: "meadow", gold: [21, 15.5, 0] }, // with the letters that didn't fit
};
/** Beside the name, on the hill. */
const HILL_GOLD = { x: MIDDLE + 41, z: 17 };

/** A boardwalk that follows the beach, and the paths people have worn between it, the road and the hill. */
const BOARDS = curve([[9, 169], [46, 167], [80, 171], [112, 176], [MIDDLE, 174], [195, 169], [231, 176], [269, 163], [301, 152]]);
const PATHS = [
  curve([[MIDDLE, 173], [160, 160], [152, 146], [158, 131]]),
  curve([[171, 119], [180, 107], [174, 93], [178, 74]]),
  curve([[156, 63], [161, 50], [151, 37], [156, 24]]),
  curve([[31, 118], [25, 135], [36, 152], [40, 167]]),
  curve([[274, 145], [280, 153], [272, 162]]),
];
const POND = { x: 118, z: 92, w: 12, d: 8 };
/** Where the crowd sits, and the gate over the starting line. */
export const STAND = { x: 102, z: 104, w: 30, rows: 4 };
const GATE = { x: 150, z: 116 };
const signWidth = (text: string) => Math.max(6, Math.ceil((text.length * 0.95 + 1.4) / 2) * 2);

function pier(length: number): Part[] {
  const s = new Sculpture();
  for (let z = 0; z < length; z += 4) for (const x of [0, 5]) s.put("round", "bark", [x, 0, z], [1, 1, 3]).put("round", "bark", [x, 0, z + 2], [1, 1, 3]);
  for (let z = 0; z < length; z += 2) s.put("tile", z % 4 ? "nougat" : "brown", [0, 3, z], [6, 2, 1]);
  return s.parts;
}

/** Steps to sit on, facing the road, with flags along the back. */
function grandstand(w: number, rows: number): Part[] {
  const s = new Sculpture(), paint: readonly Color[] = ["azure", "white", "coral", "white"];
  for (let r = 0; r < rows; r++) s.solid(0, rows - r, [0, r * 3, w, 3], paint[r % paint.length]!);
  (["red", "yellow", "teal", "magenta"] as const).forEach((c, i) => { const x = 1 + i * 9; s.put("bar", "white", [x, rows * 3, 0], [1, 1, 12]).put("bar", "white", [x, rows * 3 + 12, 0], [1, 1, 4]).put("flag", c, [x + 1, rows * 3 + 9, 0], [5, 1, 6], { clip: true }); });
  return s.parts;
}

/** Two posts and a beam over the starting line, checked like the flag. The lights hang under it. */
function gate(deep: number): Part[] {
  const s = new Sculpture();
  for (const z of [0, deep - 2]) for (let c = 0; c < 9; c++) s.put("brick", c % 2 ? "white" : "black", [0, c * 3, z], [2, 2, 3]);
  s.put("brick", "black", [0, 27, 0], [2, deep, 3]);
  for (let z = 0; z < deep; z += 2) for (const c of [0, 1]) s.put("brick", (z / 2 + c) % 2 ? "black" : "white", [0, 30 + c * 3, z], [2, 2, 3]);
  return s.parts;
}

const tyres = (n: number): Part[] => { const s = new Sculpture(); for (let c = 0; c < 2 + (n % 2); c++) s.put("round", (n + c) % 3 ? "black" : n % 2 ? "red" : "white", [0, c * 3, 0], [2, 2, 3]); return s.parts; };

function lighthouse(): Part[] {
  const s = new Sculpture().put("round", "slate", [0, 0, 0], [6, 6, 3]);
  for (let i = 0; i < 6; i++) s.put("round", i % 2 ? "red" : "white", [1, 3 + i * 4, 1], [4, 4, 4]);
  return s.put("round", "slate", [0, 27, 0], [6, 6, 1]).put("round", "glow", [2, 28, 2], [2, 2, 4]).put("round", "red", [1, 32, 1], [4, 4, 1]).put("dome", "red", [1, 33, 1], [4, 4, 3]).parts;
}

/** Sand, then grass, on a coast that wanders. */
function island(w: number, d: number): Ground {
  const ground = new Ground(ALL.w, ALL.d), wave = (n: number, seed: number) => Math.sin(n * 0.11 + seed) * 2.2 + Math.sin(n * 0.29 + seed * 2) * 1.1;
  ground.fill(0, 0, w, d, (x, z) => {
    const edge = Math.min(x - 4 - wave(z, 1), w - 5 - x - wave(z, 4), z - 3 - wave(x, 2) * 0.6, d - 12 - z - wave(x, 5));
    const near = Math.min(x, w - x) + Math.min(z, d - z), deep = Math.min(edge, near < 26 ? (near - 18) * 0.6 : Infinity), beach = z > d - 24 ? 5 : 2;
    if (deep < 0) return undefined;
    if (deep < beach + 2) return { level: deep < beach ? 1 : 2, color: "tan", smooth: false };
    return { level: LAND, color: Math.sin(x * 0.21) + Math.sin(z * 0.17 + x * 0.05) > 0.9 ? "meadow" : "green", smooth: false };
  });
  // The hill at the back, in two steps, for the name to stand on.
  for (const [inset, level] of [[0, 6], [3, 9]] as const) ground.fill(w / 2 - 86 + inset, 6 + inset, 172 - inset * 2, 16 - inset * 2, (x, z) => ground.at(x, z) && { level, color: level === 9 ? "green" : "forest", smooth: false });
  return ground;
}

const paves = (ground: Ground, x: number, z: number) => ground.at(Math.floor(x), Math.floor(z))?.smooth ?? false;

/** The island: a hill with a name on it, streets between the places, and a boardwalk along the beach. Then a bridge, and London. */
export function buildTown(): Town {
  const w = WIDE, d = DEEP, ground = island(w, d), roll = dice(5);
  ground.fill(BRIDGE.x - 7, BRIDGE.z + 2, 15, 12, { level: LAND, color: "tan", smooth: false });
  const sets = new Map<SetId, readonly Part[]>(), doors = new Map<SetId, Spot>(), lots = new Map<ModelId, Spot>(), scenery: Part[] = [];
  const paved = (color: Color) => ({ level: LAND, color, smooth: true });
  const stand = (parts: readonly Part[], x: number, z: number) => parts.map((p) => ({ ...p, x: p.x + x, y: p.y + ground.level(x, z), z: p.z + z }));
  const add = (parts: readonly Part[], x: number, z: number) => scenery.push(...stand(parts, x, z));
  const flat = (x: number, z: number, w: number, d: number, level: number) => { for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) if (ground.level(i, j) !== level) return false; return true; };

  /** A round-cornered shape with a wandering edge. Below 1 is inside. */
  const blob = (x: number, z: number, at: Spot, wide: number, deep: number, square: number, seed: number) => {
    const dx = (x + 0.5 - at.x) / wide, dz = (z + 0.5 - at.z) / deep, turn = Math.atan2(dz, dx);
    return (Math.abs(dx) ** square + Math.abs(dz) ** square) ** (1 / square) * (1 + 0.07 * Math.sin(turn * 3 + seed) + 0.05 * Math.sin(turn * 5 + seed * 2));
  };
  const places = Object.entries(PLAN) as [ModelId, (typeof PLAN)[ModelId]][];
  // The land each place needs is level, whatever the coast was doing there. Its lawn has no straight edges.
  places.forEach(([id, { x, z, lawn }], i) => {
    ground.fill(x, z, BLOCK.w, BLOCK.d + 2, (i, j) => ({ level: LAND, color: ground.at(i, j)?.color === "meadow" ? "meadow" : "green", smooth: false }));
    ground.fill(x - 4, z - 4, BLOCK.w + 8, BLOCK.d + 8, (a, b) => ground.level(a, b) === LAND && blob(a, b, { x: x + 13, z: z + 9.5 }, 15, 12, 3.4, i * 1.7) < 1 ? { level: LAND, color: lawn, smooth: false } : undefined);
    lots.set(id, { x, z });
  });

  pave(ground, BOARDS, 6, LAND, (along) => along % 4 < 2 ? "nougat" : "brown");
  // Asphalt, a white line, red and white kerbs where it bends, squares at the start and a box for every car.
  pave(ground, ROAD, HALF * 2, LAND, (along, off) => {
    const side = Math.abs(off), bend = Math.abs(placeAt(along).bend);
    if (side > HALF - 1.6) return bend > 0.012 ? along % 6 < 3 ? "red" : "white" : side > HALF - 0.8 ? "mist" : "white";
    if (along < 3) return (Math.floor(along / 1.5) + Math.floor((off + 40) / 1.5)) % 2 ? "black" : "white";
    if (GRID.some((g) => Math.abs(off + g.right) < 2.6 && Math.abs(along - g.along - 6) < 0.6)) return "white";
    return "slate";
  });
  const walk = (line: readonly Spot[], wide = 4) => pave(ground, line, wide, LAND, (along) => along % 4 < 2 ? "mist" : "silver");
  for (const line of PATHS) walk(line.filter(({ x, z }) => !paves(ground, x, z)));

  places.forEach(([id, { x, z, sign: aside }], i) => {
    const name = LABELS[id], wide = signWidth(name), middle = x + 13 + Math.sign(aside) * Math.min(Math.abs(aside), 13 - wide / 2), front = { x: middle, z: z + BLOCK.d + 1.5 };
    // From the sign to the nearest way through town, never quite straight.
    const to = nearest([ROAD, BOARDS, ...PATHS], front, (p) => p.z > front.z + 1), bend = i % 2 ? 2.5 : -2.5;
    walk(curve([[front.x, front.z], [(front.x + to.x) / 2 + bend, (front.z + to.z) / 2], [to.x, to.z]]).filter((p) => !paves(ground, p.x, p.z)));
    ground.fill(x - 2, z + BLOCK.d - 3, BLOCK.w + 4, 8, (a, b) => ground.level(a, b) === LAND && blob(a, b, { x: middle, z: z + BLOCK.d + 0.5 }, wide / 2 + 3, 2.9, 2.4, i) < 1 ? paved("mist") : undefined);
    sets.set(id, [...stand(MODELS[id](), x, z), ...stand(sign(name, wide), Math.round(middle - wide / 2), z + BLOCK.d - 1)]);
    // At the end of the sign that has the most room, so you don't stand on the name.
    doors.set(id, { x: middle - Math.sign(aside) * (wide / 2 + 2), z: z + BLOCK.d + 0.5 });
  });
  ground.fill(POND.x - 14, POND.z - 11, 28, 22, (x, z) => {
    if (ground.at(x, z)?.smooth || ground.level(x, z) !== LAND) return undefined;
    const far = blob(x, z, POND, POND.w, POND.d, 2, 4);
    return far < 0.82 ? { level: LAND - 1, color: "azure", smooth: true } : far < 1.02 ? { level: LAND, color: "tan", smooth: false } : undefined;
  });

  // The posts belong to the rollercoaster's building, so they come and go with it.
  const box = sets.get("braze")!, inTheWay = (x: number, z: number) => box.some((p) => x >= p.x && x < p.x + p.w && z >= p.z && z < p.z + p.d);
  sets.set("braze", [...box, ...posts(ground.level, inTheWay).flatMap(({ x, z, foot, top }) => {
    const s = new Sculpture();
    for (let y = 0, left = top - foot; left > 0;) { const h = left >= 6 ? 6 : left; s.put("round", "white", [0, y, 0], [2, 2, h]); y += h; left -= h; }
    return stand(s.parts, x, z);
  })]);

  const title = nameBricks();
  sets.set("about", stand(title, Math.round((w - boxOf(title).x1) / 2), 11));
  doors.set("about", { x: MIDDLE + 2, z: 25 });
  const gold = new Map<SetId, Treasure>(places.map(([id, { x, z, gold: [gx, gz, high] }]) => [id, { x: x + gx, z: z + gz, y: LAND + high }]));
  gold.set("about", { ...HILL_GOLD, y: HILLTOP });

  // Two to a bench, the stools at the ramen bar, and the director's chair.
  const seats: Seat[] = [], sitOn = (x: number, z: number) => { for (const dx of [1.1, 2.9]) seats.push({ x: x + dx, z: z + 1.5, y: ground.level(x, z) + 3, facing: 0 }); };
  const own = (id: ModelId, dx: number, dz: number, high: number, facing: number) => { const { x, z } = lots.get(id)!; seats.push({ x: x + dx, z: z + dz, y: LAND + high, facing }); };
  sitOn(lots.get("mailbox")!.x + 2, lots.get("mailbox")!.z + 6);
  for (const dx of [5.5, 8.5, 11.5]) own("tabetai", dx, 13.5, 5, Math.PI);
  own("studio", 3.5, 15.3, 6, Math.PI);

  /** Puts something down if the land there is level and nothing is in the way. */
  const plant = (parts: readonly Part[], x: number, z: number, level = LAND) => {
    const { x1, z1 } = boxOf(parts);
    if (flat(x, z, x1, z1, level) && !underTrack(x + x1 / 2, z + z1 / 2, 5.5) && ![...lots.values()].some((b) => x < b.x + BLOCK.w && x + x1 > b.x && z < b.z + BLOCK.d + 2 && z + z1 > b.z) && !paths(x, z, x1, z1)
      && ![...gold.values()].some((g) => g.x > x - 2 && g.x < x + x1 + 2 && g.z > z - 2 && g.z < z + z1 + 2) && !scenery.some((p) => p.x < x + x1 && p.x + p.w > x && p.z < z + z1 && p.z + p.d > z)) add(parts, x, z);
  };
  const paths = (x: number, z: number, pw: number, pd: number) => { for (let j = z; j < z + pd; j++) for (let i = x; i < x + pw; i++) if (ground.at(i, j)?.smooth) return true; return false; };

  add(grandstand(STAND.w, STAND.rows), STAND.x, STAND.z);
  add(gate(HALF * 2 + 4), GATE.x, GATE.z);
  // Tyres on the outside of every corner that is sharp enough to miss, with gaps, because somebody always has.
  for (let at = 0, n = 0; at < LENGTH; at += 3.2, n++) {
    const { bend } = placeAt(at), out = placeAt(at, Math.sign(bend) * (HALF + 2.2));
    if (Math.abs(bend) > 0.03 && n % 5) plant(tyres(n), Math.round(out.x - 1), Math.round(out.z - 1));
  }

  // Woods where nothing else is, thick in the middle and thin at the edges, then a few trees on their own.
  const woods: readonly (readonly [x: number, z: number, wide: number, trees: number, kind: "pine" | "tree"])[] = [[35, 28, 14, 8, "pine"], [274, 30, 15, 9, "pine"], [234, 101, 6, 4, "tree"], [20, 147, 9, 6, "tree"], [288, 101, 9, 6, "tree"], [105, 90, 6, 3, "pine"], [38, 82, 8, 4, "tree"]];
  woods.forEach(([x, z, wide, trees, kind], n) => { for (let i = 0; i < trees * 3; i++) { const turn = roll() * Math.PI * 2, out = wide * roll(); plant(kind === "pine" ? pine(3 + (i % 2)) : tree(2 + (i % 2), i % 3 ? 6 : 4, ["green", "forest", "lime"], n * 9 + i), Math.round(x + Math.cos(turn) * out), Math.round(z + Math.sin(turn) * out)); } });
  // Not in front of where you start, so you can see up the path to the name.
  for (let i = 0; i < 46; i++) { const x = 14 + Math.floor(roll() * (w - 34)), z = 26 + Math.floor(roll() * 136); if (z < 76 || Math.abs(x - MIDDLE) > 22) plant(i % 4 ? tree(2, 4, ["green", "lime"], i) : tree(3, 6, ["green", "forest", "lime"], i), x, z); }
  // Lamps along the road, now on one side and now on the other, somewhere to sit by the sea, flowers where there is room.
  for (let at = 22, n = 0; at < LENGTH; at += 30 + roll() * 18, n++) { const p = placeAt(at, n % 2 ? HALF + 2 : -HALF - 2); plant(lamp(), Math.floor(p.x), Math.floor(p.z)); }
  const shore = (x: number) => Math.round(nearest([BOARDS], { x, z: 173 }).z);
  for (const x of [41, 93, 187, 252]) { const z = shore(x) - 2; add(bench(), x, z); sitOn(x, z); }
  for (const x of [57, 106, 202, 241]) add(lamp("slate"), x, shore(x) + 1);
  for (const x of [76, 218]) add(planter(4, ["coral", "yellow", "white"]), x, shore(x) - 2);
  for (let i = 0; i < 26; i++) plant(bush(i, ["yellow", "white", "pink"]), MIDDLE - 80 + Math.floor(roll() * 156), 15, HILLTOP);
  for (let i = 0; i < 64; i++) plant(bush(i + 40, ["white", "yellow", "pink"]), 16 + Math.floor(roll() * (w - 36)), 26 + Math.floor(roll() * 136));
  for (const [x, c] of [[-20, "azure"], [16, "coral"]] as const) add(banner(20, c), MIDDLE + x, shore(MIDDLE + x) + 2);

  // The sea has to have something on it.
  const PIER: Patch = { x: MIDDLE - 3, z: d - 10, w: 6, d: 20, y: 4 };
  scenery.push(...place(pier(PIER.d), PIER.x, PIER.z));
  const point = { x: MIDDLE + 88, z: shore(MIDDLE + 88) + 5 };
  if (flat(point.x, point.z, 6, 6, ground.level(point.x, point.z))) add(lighthouse(), point.x, point.z);

  scenery.push(...towerBridge(LAND).map((p) => ({ ...p, x: p.x + BRIDGE.x, z: p.z + BRIDGE.z })));
  for (const { things, benches } of [london(ground, LAND, sign), liverpool(ground, LAND, sign)]) {
    for (const { parts, x, z } of things) add(parts, x, z);
    for (const { x, z } of benches) sitOn(x, z);
  }
  // One at the pier, two off the beach, one in London and one in Liverpool, to get back with.
  const boats: Berth[] = [
    { x: MIDDLE + 8, z: d + 2, facing: 0, hull: "red", sail: "white" }, { x: 84, z: 202, facing: 1.3, hull: "teal", sail: "yellow" },
    { x: 226, z: 203, facing: -1.2, hull: "navy", sail: "cream" }, { x: 341, z: 176, facing: Math.PI, hull: "orange", sail: "white" }, { x: 333, z: 62, facing: 0, hull: "maroon", sail: "white" },
  ];

  const patch = (id: ModelId, { x, z, w, d, high }: { x: number; z: number; w: number; d: number; high: number }): Patch => ({ x: lots.get(id)!.x + x, z: lots.get(id)!.z + z, w, d, y: LAND + high });
  return { ...ALL, ground, sets, scenery, doors, lots, gold, seats, sea: SEA, boats, pier: PIER, page: patch("drawly", PAGE), podium: patch("whop", PODIUM), start: { x: MIDDLE, z: shore(MIDDLE) + 0.5 } };
}

export const boxes = (town: Town) => new Map<SetId, Box>([...town.sets].map(([id, parts]) => [id, boxOf(parts)]));
