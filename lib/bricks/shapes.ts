import {
  BoxGeometry, BufferGeometry, BufferAttribute, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Path, PlaneGeometry, RingGeometry, Shape, SphereGeometry, Vector2, Vector3,
} from "three";
import { ConvexGeometry } from "three/examples/jsm/geometries/ConvexGeometry.js";
import { type Color, type Kind, type Part, PLATE } from "./parts";
import { softBox, weld } from "./soft";

export const STUD = { radius: 0.3, high: 0.2 };
/** Real bricks are a hair smaller than their grid, which is why you can see the seams. */
const GAP = 0.03;
const WALL = 0.15, ROOF = 0.14, LIP = 0.2;

export type Form = { kind: Kind; w: number; d: number; h: number };
export const keyOf = (f: Form) => `${f.kind} ${f.w} ${f.d} ${f.h}`;

const SQUARE: ReadonlySet<Kind> = new Set(["brick", "tile"]);
/** A 2x4 and a 4x2 are the same brick turned round, so they share a shape. */
export function formOf(part: Part): { form: Form; quarters: number } {
  const [w, d] = part.turn % 2 ? [part.d, part.w] : [part.w, part.d];
  const flat = SQUARE.has(part.kind) && !part.print && d > w;
  return { form: { kind: part.kind, w: flat ? d : w, d: flat ? w : d, h: part.h }, quarters: part.turn + (flat ? 1 : 0) };
}

/** full: studs with the stamp on. bald: what you see when something sits on it. loose: with an inside, for bricks that can land on their back. */
export type Finish = "full" | "bald" | "loose";
export type Detail = { finish: Finish; near: boolean };
/** A part can carry a second colour of its own, like the glass in a window. */
export type Piece = { g: BufferGeometry; tint: Color | null };

/** Points every vertex at the blank corner of the stud stamp. */
const plain = (g: BufferGeometry): BufferGeometry => g.setAttribute("uv", new BufferAttribute(new Float32Array(g.getAttribute("position").count * 2).fill(0.01), 2));

/** The walls of a box as you see them from inside it, with nothing underneath. */
function hollow(w: number, h: number, d: number): BufferGeometry {
  const g = plain(new BoxGeometry(w, h, d)), pos = g.getAttribute("position"), nor = g.getAttribute("normal") as BufferAttribute, from = g.index!, keep: number[] = [];
  for (let i = 0; i < from.count; i += 3) { const three = [from.getX(i), from.getX(i + 2), from.getX(i + 1)]; if (three.some((v) => pos.getY(v) > 0)) keep.push(...three); }
  for (let i = 0; i < nor.count; i++) nor.setXYZ(i, -nor.getX(i), -nor.getY(i), -nor.getZ(i));
  g.setIndex(keep);
  return g;
}

/**
 * A stud sitting on y = 0, with this many sides. Near ones have a soft edge and the stamp. There are a hundred thousand of
 * them, so every corner counts.
 */
export function studGeometry(near: boolean, sides = near ? 12 : 8): BufferGeometry {
  const { radius: r, high } = STUD, spots: number[] = [], out: number[] = [], uv: number[] = [], faces: number[] = [], soft = near ? 0.035 : 0;
  const ring = (y: number, far: number, up: boolean, stamped = false) => {
    const first = spots.length / 3;
    for (let i = 0; i < sides; i++) { const a = (i / sides) * Math.PI * 2, x = Math.sin(a), z = Math.cos(a); spots.push(x * far, y, z * far); out.push(...(up ? [0, 1, 0] : [x, 0, z])); uv.push(...(stamped ? [0.5 + (x * far) / (2 * r), 0.5 - (z * far) / (2 * r)] : [0.01, 0.01])); }
    return first;
  };
  const band = (low: number, up: number) => { for (let i = 0; i < sides; i++) { const j = (i + 1) % sides; faces.push(low + i, low + j, up + j, low + i, up + j, up + i); } };
  const side = ring(high - soft, r, false);
  band(ring(0, r, false), side);
  if (near) band(side, ring(high, r - 0.03, true));
  const lid = ring(high, near ? r - 0.03 : r, true, near);
  for (let i = 1; i < sides - 1; i++) faces.push(lid, lid + i, lid + i + 1);
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(spots), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array(out), 3)); g.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(faces);
  return g;
}
const STUDS = { near: studGeometry(true), far: studGeometry(false, 6) };
const studs = (w: number, d: number, y: number, near: boolean, only = (_x: number, _z: number) => true) =>
  Array.from({ length: w * d }, (_, i) => [i % w, Math.floor(i / w)] as const).filter(([x, z]) => only(x, z))
    .map(([x, z]) => (near ? STUDS.near : STUDS.far).clone().translate(x + 0.5 - w / 2, y, z + 0.5 - d / 2));

/** The inside of a brick: walls, a roof, and the tubes that do the gripping. */
function inside(w: number, d: number, high: number): BufferGeometry[] {
  const W = w - GAP, D = d - GAP, floor = -high / 2, deep = high - ROOF;
  const walls = hollow(W - WALL * 2, deep, D - WALL * 2).translate(0, floor + deep / 2, 0);
  const rim = [
    [W, WALL, 0, (D - WALL) / 2], [W, WALL, 0, -(D - WALL) / 2],
    [WALL, D - WALL * 2, (W - WALL) / 2, 0], [WALL, D - WALL * 2, -(W - WALL) / 2, 0],
  ].map(([a, b, x, z]) => plain(new PlaneGeometry(a!, b!)).rotateX(Math.PI / 2).translate(x!, floor + 0.02, z!));
  const tubes: BufferGeometry[] = [];
  const tube = (r: number, x: number, z: number) => {
    tubes.push(plain(new CylinderGeometry(r, r, deep, 8, 1, true)).translate(x, floor + deep / 2, z));
    tubes.push(plain(new RingGeometry(r * 0.72, r, 8)).rotateX(Math.PI / 2).translate(x, floor + 0.02, z));
  };
  if (d === 2) for (let i = 1; i < w; i++) tube(0.4, i - w / 2, 0);
  if (d === 1) for (let i = 1; i < w; i++) tube(0.18, i - w / 2, 0);
  return [walls, ...rim, ...tubes];
}

/** A box with soft edges, no bottom face. */
const block = (w: number, high: number, d: number) => softBox(w - GAP, high, d - GAP, Math.min(0.045, high / 3), "open");
const slab = (w: number, high: number, d: number, x = 0, y = 0, z = 0) => plain(new BoxGeometry(w, high, d)).translate(x, y, z);
const pole = (r: number, high: number, x = 0, y = 0, z = 0, sides = 8) => plain(new CylinderGeometry(r, r, high, sides)).translate(x, y, z);
const lathe = (points: readonly (readonly [number, number])[], sides: number) => plain(new LatheGeometry(points.map(([x, y]) => new Vector2(x, y)), sides));

/** An outline of a part seen from its side, front to the right, pushed out across its width. */
function profile(points: readonly (readonly [number, number])[], w: number): BufferGeometry {
  return plain(new ExtrudeGeometry(new Shape(points.map(([x, y]) => new Vector2(x, y))), { depth: w - GAP, bevelEnabled: false }).translate(0, 0, -(w - GAP) / 2).rotateY(-Math.PI / 2));
}
const g = GAP / 2;
/** The outline of a slope seen from the side, tall at the back. */
export const slopeOutline = (d: number, high: number): [number, number][] =>
  [[-d / 2 + g, -high / 2], [d / 2 - g, -high / 2], [d / 2 - g, -high / 2 + LIP], [-d / 2 + (d > 1 ? 1 : 0.12), high / 2], [-d / 2 + g, high / 2]];

const cache = new Map<string, Piece[]>();

/** One part, centred on its own middle, as one piece per colour. */
export function piecesOf(form: Form, detail: Detail): readonly Piece[] {
  const name = `${keyOf(form)} ${detail.finish} ${detail.near}`;
  let pieces = cache.get(name);
  if (!pieces) cache.set(name, pieces = MAKE[form.kind](form, detail).map(({ parts, tint = null }) => ({ g: weld(parts), tint })));
  return pieces;
}
/** They are quick to make again, and there are a lot of them. */
export const forget = () => cache.clear();

type Made = { parts: BufferGeometry[]; tint?: Color }[];
type Maker = (form: Form, detail: Detail) => Made;

const boxy = (studded: boolean): Maker => ({ w, d, h }, { finish, near }) => {
  const high = h * PLATE;
  return [{ parts: [block(w, high, d), ...(finish === "loose" ? inside(w, d, high) : []), ...(studded && finish !== "bald" ? studs(w, d, high / 2, near) : [])] }];
};

const MAKE: Record<Kind, Maker> = {
  brick: boxy(true),
  tile: boxy(false),
  round({ w, h }, { finish, near }) {
    const top = (h * PLATE) / 2, b = 0.04, r = w === 1 ? 0.485 : w / 2 + 0.012;
    // The corner studs of a square brick stick out past a round one, so big rounds are let out just enough to cover them.
    const inRound = (x: number, z: number) => w < 4 || Math.hypot(x + 0.5 - w / 2, z + 0.5 - w / 2) < w / 2 - 0.2;
    return [{ parts: [lathe([[0, -top], [r - b, -top], [r, -top + b], [r, top - b], [r - b, top], [0, top]], near ? 12 + w * 6 : 12), ...(finish === "bald" ? [] : studs(w, w, top, near, inRound))] }];
  },
  cone({ w, h }, { finish, near }) {
    const top = (h * PLATE) / 2, r = w / 2 - g, tip = w === 1 ? STUD.radius + 0.03 : w / 4;
    return [{ parts: [lathe([[0, -top], [r, -top], [r, -top + 0.14], [tip, top], [0, top]], near ? 20 : 12), ...(finish === "bald" || w > 2 ? [] : studs(1, 1, top, near))] }];
  },
  dome({ w, h }, { finish, near }) {
    const high = h * PLATE, r = w / 2 - g, steps = near ? 9 : 6;
    const arc = Array.from({ length: steps + 1 }, (_, i) => { const a = (i / steps) * (Math.PI / 2); return [Math.cos(a) * r, -high / 2 + 0.12 + Math.sin(a) * (high - 0.12)] as const; });
    return [{ parts: [lathe([[0, -high / 2], [r, -high / 2], ...arc], near ? 32 : 18), ...(finish === "bald" ? [] : studs(1, 1, high / 2 - 0.02, near))] }];
  },
  dish({ w, h }, { near }) {
    const high = h * PLATE, r = w / 2 - g;
    return [{ parts: [lathe([[0, -high / 2], [0.4, -high / 2], [r, high / 2 - 0.08], [r, high / 2], [0.4, -high / 2 + 0.16], [0, -high / 2 + 0.12]], near ? 28 : 14)] }];
  },
  slope({ w, d, h }, { finish, near }) {
    const high = h * PLATE;
    return [{ parts: [profile(slopeOutline(d, high), w), ...(finish === "bald" || d === 1 ? [] : studs(w, d, high / 2, near, (_, z) => z === 0))] }];
  },
  ridge({ w, d, h }) {
    const high = h * PLATE, y = high / 2;
    return [{ parts: [profile([[-d / 2 + g, -y], [d / 2 - g, -y], [d / 2 - g, -y + LIP], [0.08, y - 0.2], [-0.08, y - 0.2], [-d / 2 + g, -y + LIP]], w)] }];
  },
  under({ w, d, h }, { finish, near }) {
    const high = h * PLATE, y = high / 2;
    return [{ parts: [profile([[-d / 2 + g, -y], [-d / 2 + 1, -y], [d / 2 - g, y - LIP], [d / 2 - g, y], [-d / 2 + g, y]], w), ...(finish === "bald" ? [] : studs(w, d, y, near))] }];
  },
  curve({ w, d, h }, { near }) {
    const high = h * PLATE, y = high / 2, steps = near ? 8 : 5;
    const belly = Array.from({ length: steps + 1 }, (_, i) => { const a = (i / steps) * (Math.PI / 2); return [d / 2 - g - (1 - Math.cos(a)) * (d - GAP), -y + LIP + Math.sin(a) * (high - LIP)] as const; });
    return [{ parts: [profile([[-d / 2 + g, -y], [d / 2 - g, -y], ...belly], w)] }];
  },
  corner({ w, h }, { finish, near }) {
    const y = (h * PLATE) / 2, r = w / 2 - g, t = -w / 2 + 1;
    const points = [[-r, -y, -r], [r, -y, -r], [r, -y, r], [-r, -y, r], [r, -y + LIP, -r], [r, -y + LIP, r], [-r, -y + LIP, r], [-r, y, -r], [t, y, -r], [t, y, t], [-r, y, t]];
    return [{ parts: [plain(new ConvexGeometry(points.map(([a, b, c]) => new Vector3(a, b, c)))), ...(finish === "bald" ? [] : studs(w, w, y, near, (x, z) => x === 0 && z === 0))] }];
  },
  arch({ w, d, h }, { finish, near }) {
    const high = h * PLATE, W = w / 2 - g, open = w / 2 - 1, rise = Math.min(open, high - 0.3);
    const shape = new Shape([new Vector2(-W, -high / 2), new Vector2(-open, -high / 2)]);
    const steps = near ? 14 : 8, spring = high / 2 - 0.28 - rise;
    for (let i = 0; i <= steps; i++) { const a = Math.PI - (i / steps) * Math.PI; shape.lineTo(Math.cos(a) * open, spring + Math.sin(a) * rise); }
    for (const [x, y] of [[open, -high / 2], [W, -high / 2], [W, high / 2], [-W, high / 2]] as const) shape.lineTo(x, y);
    return [{ parts: [plain(new ExtrudeGeometry(shape, { depth: d - GAP, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -(d - GAP) / 2)), ...(finish === "bald" ? [] : studs(w, d, high / 2, near))] }];
  },
  window({ w, h }, { finish, near }) {
    const high = h * PLATE, W = w / 2 - g, H = high / 2, rim = 0.16;
    const shape = new Shape([new Vector2(-W, -H), new Vector2(W, -H), new Vector2(W, H), new Vector2(-W, H)]);
    shape.holes.push(new Path([new Vector2(-W + rim, -H + rim), new Vector2(-W + rim, H - rim), new Vector2(W - rim, H - rim), new Vector2(W - rim, -H + rim)]));
    const bars = [slab(0.09, high - rim * 2, 0.16, 0, 0, 0.12)];
    for (let y = 1; y < Math.round(high / 1.2); y++) bars.push(slab(w - rim * 2, 0.09, 0.16, 0, -H + (y * high) / Math.round(high / 1.2), 0.12));
    return [
      { parts: [plain(new ExtrudeGeometry(shape, { depth: 0.7, bevelEnabled: false }).translate(0, 0, -0.35)), slab(w - GAP, 0.12, 0.92, 0, -H + 0.06, 0.03), ...(w > 1 || near ? bars : []), ...(finish === "bald" ? [] : studs(w, 1, H, near))] },
      { parts: [slab(w - rim * 2 + 0.02, high - rim * 2 + 0.02, 0.08)], tint: "pane" },
    ];
  },
  door({ w, h }, { finish, near }) {
    const high = h * PLATE, W = w - 0.36, H = high - 0.22, leaves = w > 3 ? 2 : 1, each = W / leaves;
    const panels = Array.from({ length: leaves }, (_, i) => { const x = -W / 2 + each * (i + 0.5); return [slab(each - 0.06, H, 0.2, x, -0.1, 0.05), slab(each - 0.6, H * 0.3, 0.1, x, -H * 0.27, 0.2), slab(each - 0.6, H * 0.34, 0.1, x, H * 0.18, 0.2)]; }).flat();
    return [
      { parts: panels },
      { parts: [slab(0.16, high - 0.02, 0.8, -w / 2 + 0.1), slab(0.16, high - 0.02, 0.8, w / 2 - 0.1), slab(w - GAP, 0.2, 0.86, 0, high / 2 - 0.1), ...(finish === "bald" ? [] : studs(w, 1, high / 2, near))], tint: "white" },
      { parts: [plain(new SphereGeometry(0.13, 8, 6)).translate(leaves > 1 ? 0.2 : W / 2 - 0.3, -0.2, 0.28), ...(leaves > 1 ? [plain(new SphereGeometry(0.13, 8, 6)).translate(-0.2, -0.2, 0.28)] : [])], tint: "gold" },
    ];
  },
  fence({ w, h }) {
    const high = h * PLATE, posts = Array.from({ length: w }, (_, i) => slab(0.22, high, 0.22, i + 0.5 - w / 2));
    return [{ parts: [...posts, slab(w - GAP, 0.16, 0.16, 0, high / 2 - 0.22), slab(w - GAP, 0.16, 0.3, 0, -high / 2 + 0.14)] }];
  },
  net({ w, h }) {
    const high = h * PLATE, W = w - GAP, across = Math.round(W / 0.62), up = Math.round(high / 0.62), thin = (tw: number, th: number, x: number, y: number) => plain(new BoxGeometry(tw, th, 0.07)).translate(x, y, 0);
    return [{ parts: [...Array.from({ length: across + 1 }, (_, i) => thin(0.07, high, (i / across - 0.5) * (W - 0.07), 0)), ...Array.from({ length: up + 1 }, (_, i) => thin(W, 0.07, 0, (i / up - 0.5) * (high - 0.07)))] }];
  },
  bar: ({ h }, { near }) => [{ parts: [pole(0.16, h * PLATE, 0, 0, 0, near ? 10 : 6)] }],
  leaf({ w, h }, { finish, near }) {
    const lobes = 5 + Math.min(4, w), high = h * PLATE, R = w / 2 + 0.12, n = lobes * (near ? 6 : 4);
    const edge = Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2, r = R * (0.88 + 0.13 * Math.sin(a * lobes + w)); return new Vector2(Math.cos(a) * r, Math.sin(a) * r); });
    const body = plain(new ExtrudeGeometry(new Shape(edge), { depth: high - 0.06, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, -high / 2, 0));
    return [{ parts: [body, ...(finish === "bald" ? [] : studs(w, w, high / 2 - 0.06, near, (x, z) => Math.hypot(x + 0.5 - w / 2, z + 0.5 - w / 2) < R - 0.42))] }];
  },
  flower({ h }) {
    const high = h * PLATE, y = high / 2 - 0.12;
    const petals = Array.from({ length: 5 }, (_, i) => { const a = (i / 5) * Math.PI * 2; return pole(0.17, 0.14, Math.cos(a) * 0.24, y, Math.sin(a) * 0.24, 7); });
    return [{ parts: petals }, { parts: [pole(0.07, high - 0.1, 0, -0.05, 0, 5), slab(0.44, 0.06, 0.16, 0.16, -high * 0.12, 0), slab(0.44, 0.06, 0.16, -0.16, -high * 0.24, 0.02)], tint: "green" }, { parts: [pole(0.12, 0.22, 0, y, 0, 7)], tint: "yellow" }];
  },
  grille({ w, d, h }) {
    const high = h * PLATE, across = d * 3;
    return [{ parts: [slab(w - GAP, high * 0.6, d - GAP, 0, -high * 0.2), ...Array.from({ length: across }, (_, i) => slab(w - GAP, high * 0.4, 0.17, 0, high * 0.3, (i + 0.5) * (d / across) - d / 2))] }];
  },
  flag({ w, h }, { near }) {
    const high = h * PLATE, steps = near ? 8 : 4, cloth = new BoxGeometry(w - 0.06, high - 0.06, 0.08, steps, 1, 1), pos = cloth.getAttribute("position");
    for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) + Math.sin((pos.getX(i) / w + 0.5) * Math.PI * 2) * Math.min(0.12, w * 0.05));
    cloth.computeVertexNormals();
    return [{ parts: [plain(cloth)] }];
  },
  wheel({ w, h }, { near }) {
    const r = (h * PLATE) / 2, sides = near ? 24 : 12, turned = (made: BufferGeometry) => made.rotateZ(Math.PI / 2);
    return [
      { parts: [turned(lathe([[r * 0.55, -w / 2 + 0.06], [r - 0.1, -w / 2 + 0.06], [r, -w / 2 + 0.16], [r, w / 2 - 0.16], [r - 0.1, w / 2 - 0.06], [r * 0.55, w / 2 - 0.06]], sides))] },
      { parts: [turned(lathe([[0, -w / 2 + 0.1], [r * 0.56, -w / 2 + 0.1], [r * 0.56, w / 2 - 0.1], [0, w / 2 - 0.1]], sides))], tint: "mist" },
    ];
  },
};

/** The simplest thing that throws the right shadow. */
export function shadowOf(form: Form): BufferGeometry {
  const { kind, w, d, h } = form, high = h * PLATE;
  if (["brick", "tile", "under", "grille", "window", "door"].includes(kind)) return weld([slab(w - 0.06, high, d - 0.06)]);
  if (["round", "leaf"].includes(kind)) return weld([pole(w / 2 - 0.03, high, 0, 0, 0, 10)]);
  return weld(piecesOf(form, { finish: "bald", near: false }).map((p) => p.g.clone()));
}
