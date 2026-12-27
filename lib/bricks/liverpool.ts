import type { Ground } from "./ground";
import { banner, bench, lamp, tree } from "./kit";
import type { Color, Part, Turn } from "./parts";
import { Sculpture } from "./sculpt";

/** North of London, over the water. You need a boat, or a long swim. */
export const LIVERPOOL = { x: 340, z: 2, w: 112, d: 78 };
/** The grass inside the lines. The goals are at its left and right ends, and the Kop is behind the left one. */
export const PITCH = { x: 366, z: 26, w: 60, d: 34 };
export const MIDDLE = { x: PITCH.x + PITCH.w / 2, z: PITCH.z + PITCH.d / 2 };
/** Half as wide as a goal, how high it is in plates, and how deep its net. */
export const GOAL = { half: 6, high: 13, deep: 3 };
/** The big box and the small one: how deep, and half as wide. Where the spot is, and how big the circles are. */
export const BOX = { deep: 12, half: 12.5, six: 5, near: 8.5, spot: 8.5, round: 6 };
export const ROWS = 5;
/** Where the people sit: the corner of each stand, how long it is and which way it looks. Rows go up away from the pitch. */
export const STANDS = [
  { id: "kop", x: 346, z: PITCH.z, long: PITCH.d, turn: 1 as Turn }, { id: "main", x: PITCH.x, z: 8, long: PITCH.w, turn: 0 as Turn }, { id: "road", x: 431, z: PITCH.z, long: PITCH.d, turn: 3 as Turn },
] as const;

/** Everything a quarter turn round, so what faced the front faces right. */
function quarter(parts: readonly Part[], wide: number): Part[] {
  return parts.map((p) => ({ ...p, x: p.z, z: wide - p.x - p.w, w: p.d, d: p.w, turn: ((p.turn + 1) % 4) as Turn }));
}
/** Turns a model that is `w` by `d`, and leaves its corner where it was. */
export function turned(parts: readonly Part[], w: number, d: number, turn: Turn): Part[] {
  let out = [...parts], [a, b] = [w, d];
  for (let i = 0; i < turn; i++) { out = quarter(out, a); [a, b] = [b, a]; }
  return out;
}

const HIGH = 36, DEEP = ROWS * 3 + 1;
/** Rows of red seats under a roof, facing the front. */
export function terrace(long: number, name?: string): Part[] {
  const s = new Sculpture(), runs = (size: number) => { const out: [number, number][] = []; for (let x = 0; x < long; x += size) out.push([x, Math.min(size, long - x)]); return out; };
  // The wall at the back, which the roof hangs on.
  for (let y = 0; y < HIGH; y += 6) for (const [x, w] of runs(y % 12 ? 12 : 10)) s.put("brick", y < 18 ? "maroon" : "mist", [x, y, 0], [w, 1, 6]);
  for (let r = 0; r < ROWS; r++) {
    const tall = (ROWS - r - 1) * 3, z = 1 + r * 3;
    if (tall) for (const [x, w] of runs(12)) s.put("brick", "silver", [x, 0, z], [w, 3, tall]);
    for (const [x, w] of runs(6)) s.put("brick", (x / 6 + r) % 7 === 3 ? "white" : "red", [x, tall, z], [w, 3, 3]);
  }
  for (const x of [0, long - 1]) s.put("bar", "white", [x, 6, 11], [1, 1, HIGH - 6]);
  for (const [x, w] of runs(6)) s.put("brick", "mist", [x, HIGH, 0], [w, 13, 1]);
  // The front of the roof, with the name on it.
  for (const [x, w] of runs(10)) s.put("brick", "red", [x, HIGH + 1, 11], [w, 2, 8]);
  if (name) s.put("tile", "red", [long / 2 - 13, HIGH + 1, 13], [26, 1, 8], { clip: true, print: { face: "front", art: "text", text: name, ink: "white" } });
  return s.parts;
}

/** Facing right, so it is the left one. */
export function goal(): Part[] {
  const { half, high, deep } = GOAL, s = new Sculpture();
  for (const z of [0, half * 2 + 1]) s.put("bar", "white", [deep, 0, z], [1, 1, high]).put("net", "white", [0, 0, z], [deep, 1, high]);
  s.put("tile", "white", [deep, high, 0], [1, half * 2 + 2, 1]);
  return s.put("net", "white", [0, 0, 1], [1, half * 2, high], { turn: 1 }).parts;
}

/** The gates you walk in through. */
export function gates(): Part[] {
  const s = new Sculpture();
  for (const x of [0, 19]) {
    for (let y = 0; y < 21; y += 3) s.put("brick", y % 6 ? "maroon" : "red", [x, y, 0], [3, 3, 3]);
    s.put("brick", "white", [x, 21, 0], [3, 3, 1]).put("dome", "gold", [x + 1, 22, 1], [1, 1, 2]);
  }
  s.put("brick", "forest", [3, 16, 1], [16, 1, 2], { clip: true });
  return s.put("tile", "forest", [3, 18, 1], [16, 1, 5], { print: { face: "front", art: "text", text: "You’ll Never Walk Alone", ink: "gold" } }).parts;
}

function floodlight(): Part[] {
  const s = new Sculpture().put("brick", "slate", [0, 0, 0], [2, 2, 3]);
  for (let y = 3; y < 51; y += 12) s.put("bar", "mist", [0, y, 0], [1, 1, 12]).put("bar", "mist", [1, y, 1], [1, 1, 12]);
  return s.put("brick", "slate", [-1, 51, 0], [4, 2, 1]).put("brick", "slate", [-1, 52, 0], [4, 1, 6]).put("brick", "glow", [-1, 52, 1], [4, 1, 6]).parts;
}

/** Lays the land and says what stands on it. */
export function liverpool(ground: Ground, land: number, name: (text: string, w: number) => readonly Part[]) {
  const { x: x0, z: z0, w, d } = LIVERPOOL, cx = x0 + w / 2, cz = z0 + d / 2, { half, deep } = GOAL;
  ground.fill(x0, z0, w, d, (x, z) => {
    const out = ((Math.abs(x + 0.5 - cx) / (w / 2)) ** 6 + (Math.abs(z + 0.5 - cz) / (d / 2)) ** 6) ** (1 / 6) * (1 + 0.012 * Math.sin(x * 0.4) * Math.sin(z * 0.5));
    return out > 1 ? undefined : out > 0.95 ? { level: 1, color: "tan", smooth: false } : out > 0.92 ? { level: 2, color: "tan", smooth: false } : { level: land, color: Math.sin(x * 0.17) + Math.sin(z * 0.26) > 0.9 ? "meadow" : "green", smooth: false };
  });
  const paint = (color: Color) => ({ level: land, color, smooth: true });
  // Round the pitch, then the grass, mown up and down in stripes of four. An odd number of them, so both ends look the same.
  ground.fill(PITCH.x - 6, PITCH.z - 2, PITCH.w + 12, PITCH.d + 4, paint("forest"));
  ground.fill(PITCH.x, PITCH.z, PITCH.w, PITCH.d, (x) => paint(Math.floor((x - PITCH.x) / 4) % 2 ? "mown" : "turf"));
  const path = (x: number, z: number, pw: number, pd: number) => ground.fill(x, z, pw, pd, (i, j) => ground.level(i, j) === land ? paint((Math.floor(i / 2) + Math.floor(j / 2)) % 5 ? "mist" : "silver") : undefined);
  path(PITCH.x + 4, 64, PITCH.w - 8, 3); path(MIDDLE.x - 7, 60, 14, 18);

  const stands = STANDS.map(({ id, x, z, long, turn }) => ({ parts: turned(terrace(long, id === "main" ? "Anfield" : undefined), long, DEEP, turn), x, z }));
  const things: { parts: readonly Part[]; x: number; z: number }[] = [
    ...stands, { parts: goal(), x: PITCH.x - deep, z: MIDDLE.z - half - 1 }, { parts: turned(goal(), deep + 1, half * 2 + 2, 2), x: PITCH.x + PITCH.w - 1, z: MIDDLE.z - half - 1 },
    { parts: gates(), x: MIDDLE.x - 11, z: 69 }, { parts: name("Liverpool", 10), x: MIDDLE.x - 24, z: 70 },
    { parts: floodlight(), x: 362, z: 20 }, { parts: floodlight(), x: 429, z: 20 },
    ...[[PITCH.x - 1, PITCH.z - 1], [PITCH.x + PITCH.w, PITCH.z - 1], [PITCH.x - 1, PITCH.z + PITCH.d], [PITCH.x + PITCH.w, PITCH.z + PITCH.d]].map(([x, z]) => ({ parts: banner(8, "red", 2, 3), x: x!, z: z! })),
    ...[0, 1, 2, 3, 4, 5, 6].filter((i) => i !== 3).map((i) => ({ parts: new Sculpture().put("brick", i % 2 ? "white" : "red", [0, 0, 0], [6, 1, 3]).put("tile", i % 2 ? "white" : "red", [0, 3, 0], [6, 1, 1]).parts, x: PITCH.x + 3 + i * 8, z: 62 })),
    ...[[352, 66], [440, 66], [366, 71], [424, 71]].map(([x, z], i) => ({ parts: tree(3, 6, ["green", "forest", "lime"], i + 140), x: x!, z: z! })),
    ...[MIDDLE.x - 14, MIDDLE.x + 13].map((x) => ({ parts: lamp(), x, z: 66 })), { parts: bench(), x: 410, z: 70 },
  ];
  return { things, benches: [{ x: 410, z: 70 }] };
}
