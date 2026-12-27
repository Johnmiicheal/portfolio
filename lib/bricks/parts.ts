import { Quaternion, Vector3 } from "three";

/** Everything is measured the way bricks are: x and z in studs, y and heights in plates. Three plates make a brick. */
export const PLATE = 0.4;
export const BRICK = 3;

const UP = new Vector3(0, 1, 0);
/** A quarter turn, so many times round. */
export const yaw = (turn: number) => new Quaternion().setFromAxisAngle(UP, (turn * Math.PI) / 2);
/** The middle of a part, in the world. */
export const middle = (p: Part) => new Vector3(p.x + p.w / 2, (p.y + p.h / 2) * PLATE, p.z + p.d / 2);

export const COLORS = {
  red: "#c81f12", coral: "#ff6f5e", orange: "#f2701d", amber: "#f9a81a", yellow: "#fbcb1c", cream: "#f7e6b0",
  lime: "#a9cf2b", meadow: "#6cae3e", green: "#2f9e44", forest: "#1c6b3a", olive: "#7d8144", sage: "#93b8a2", teal: "#0c8478", aqua: "#b4e2da",
  azure: "#45b4e0", sky: "#9ccdf0", blue: "#1460c4", steel: "#6f8ca3", navy: "#14305f",
  purple: "#6b3fb0", lavender: "#b9a2ec", magenta: "#d92b86", pink: "#fba9cd", maroon: "#7b1d2a",
  tan: "#ecd3a0", sand: "#b3985f", nougat: "#cf8f5d", brown: "#6a3a1e", bark: "#43261a",
  white: "#f6f6f2", mist: "#d5d9d8", silver: "#a9b0b6", slate: "#565d64", black: "#1d2126", gold: "#d79b2b",
  glass: "#a8dcf5", glow: "#ffe7a3", pane: "#3b6f94",
  turf: "#23853a", mown: "#35a046",
} as const;
export type Color = keyof typeof COLORS;

/** One letter per colour, so a layer of a model can be drawn as text. */
export const LEGEND: Readonly<Record<string, Color>> = {
  r: "red", R: "coral", o: "orange", h: "amber", y: "yellow", C: "cream", m: "lime", g: "green", G: "forest", O: "olive", S: "sage",
  e: "teal", A: "aqua", a: "azure", L: "sky", b: "blue", u: "steel", B: "navy", V: "purple", v: "lavender", P: "magenta", p: "pink", M: "maroon",
  t: "tan", D: "sand", n: "nougat", s: "brown", K: "bark", w: "white", f: "mist", l: "silver", d: "slate", k: "black", i: "gold", c: "glass", H: "glow", T: "turf", W: "mown",
};
const LETTER = Object.fromEntries(Object.entries(LEGEND).map(([letter, color]) => [color, letter])) as Record<Color, string>;
export const letterOf = (color: Color) => LETTER[color];

/**
 * slope: tall along one side. corner: tall at one corner. ridge: a roof's top. curve: a slope with a belly. under: a slope hung upside down.
 * With turn 0 the tall side of a slope is at the back, and it runs down towards the front.
 */
export type Kind =
  | "brick" | "tile" | "round" | "cone" | "dome" | "dish" | "slope" | "corner" | "ridge" | "curve" | "under" | "arch"
  | "window" | "door" | "fence" | "net" | "bar" | "leaf" | "flower" | "grille" | "flag" | "wheel";
export type Turn = 0 | 1 | 2 | 3;

export type Print = { face: "top" | "front"; ink: Color } & (
  | { art: "text"; text: string; sub?: string }
  | { art: "swirl" | "clock" | "dial" | "envelope" | "star" | "shades" | "check" }
);

/** x, y, z is the corner nearest zero. w and d are the footprint as it lies, turn already applied. */
export type Part = {
  kind: Kind;
  color: Color;
  x: number; y: number; z: number;
  w: number; d: number; h: number;
  turn: Turn;
  /** Holds on to whatever it touches sideways, the way a clip or a bracket does. */
  clip?: boolean;
  print?: Print;
};

type Region = { x: number; z: number; w: number; d: number };

/** The row along the tall side of a slope. */
function tallRow({ x, z, w, d, turn }: Part): Region {
  if (turn === 0) return { x, z, w, d: 1 };
  if (turn === 1) return { x, z, w: 1, d };
  if (turn === 2) return { x, z: z + d - 1, w, d: 1 };
  return { x: x + w - 1, z, w: 1, d };
}
const tallCorner = ({ x, z, w, d, turn }: Part): Region => ({ x: turn < 2 ? x : x + w - 1, z: turn === 0 || turn === 3 ? z : z + d - 1, w: 1, d: 1 });

const ALL_OVER = (p: Part): Region => p;
const NONE = () => null;
/** Where each kind has studs on top. */
const TOPS: Readonly<Record<Kind, (p: Part) => Region | null>> = {
  brick: ALL_OVER, round: ALL_OVER, cone: ALL_OVER, under: ALL_OVER, arch: ALL_OVER, window: ALL_OVER, door: ALL_OVER, bar: ALL_OVER, leaf: ALL_OVER, dome: ALL_OVER,
  slope: tallRow, corner: tallCorner,
  tile: NONE, dish: NONE, ridge: NONE, curve: NONE, fence: NONE, net: NONE, flower: NONE, grille: NONE, flag: NONE, wheel: NONE,
};
export const studsOn = (p: Part) => TOPS[p.kind](p);
const footOf = (p: Part): Region => p.kind === "under" ? tallRow(p) : p;

/** A small repeatable dice roll, so a model comes out the same on every visit. */
export function dice(seed: number) {
  let n = seed >>> 0;
  return () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type Box = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number };

export function boxOf(parts: readonly Part[]): Box {
  const box: Box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, z0: Infinity, z1: -Infinity };
  for (const p of parts) {
    box.x0 = Math.min(box.x0, p.x); box.x1 = Math.max(box.x1, p.x + p.w);
    box.y0 = Math.min(box.y0, p.y); box.y1 = Math.max(box.y1, p.y + p.h);
    box.z0 = Math.min(box.z0, p.z); box.z1 = Math.max(box.z1, p.z + p.d);
  }
  return box;
}

const overlap = (a: number, aw: number, b: number, bw: number) => Math.max(0, Math.min(a + aw, b + bw) - Math.max(a, b));
const over = (a: Region, b: Region) => overlap(a.x, a.w, b.x, b.w) * overlap(a.z, a.d, b.z, b.d);

/** How many studs of `below` sit inside `above`. */
export function studsBetween(below: Part, above: Part): number {
  if (below.y + below.h !== above.y) return 0;
  const top = studsOn(below);
  return top ? over(top, footOf(above)) : 0;
}

/** Whether one of them is clipped to the side of the other. */
export function clipped(a: Part, b: Part): boolean {
  if (!(a.clip || b.clip) || !overlap(a.y, a.h, b.y, b.h)) return false;
  const x = overlap(a.x, a.w, b.x, b.w), z = overlap(a.z, a.d, b.z, b.d);
  return (x > 0 && (a.z + a.d === b.z || b.z + b.d === a.z)) || (z > 0 && (a.x + a.w === b.x || b.x + b.w === a.x));
}

/** How hard two parts hold each other, in studs. */
export const grip = (a: Part, b: Part): number => studsBetween(a, b) || studsBetween(b, a) || (clipped(a, b) ? 2 : 0);

export const collide = (a: Part, b: Part) => over(a, b) > 0 && overlap(a.y, a.h, b.y, b.h) > 0;
