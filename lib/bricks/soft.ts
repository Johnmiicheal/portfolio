import { BufferAttribute, BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Whether the bottom of a box is there. `open` leaves the underside out, for things that stand on something. `sunk` leaves
 * out its edges as well, for things nobody can see the foot of.
 */
export type Foot = "closed" | "open" | "sunk";
type Corner = { axis: number; signs: readonly [number, number, number] };
type Mould = { corners: readonly Corner[]; faces: readonly number[] };

/** Every corner is there once for each side it touches. The strips in between turn from one to the next, which is what makes an edge look soft. */
function mouldOf(foot: Foot): Mould {
  const corners: Corner[] = [], faces: number[] = [], at = new Map<string, number>(), both = [-1, 1];
  const key = (axis: number, signs: readonly number[]) => `${axis} ${signs.join()}`, spot = (axis: number, signs: readonly number[]) => at.get(key(axis, signs));
  for (const axis of [0, 1, 2]) for (const x of both) for (const y of both) for (const z of both) {
    if (axis === 1 && y < 0 && foot === "sunk") continue;
    at.set(key(axis, [x, y, z]), corners.push({ axis, signs: [x, y, z] }) - 1);
  }
  const place = (i: number) => { const { axis, signs } = corners[i]!; return signs.map((s, k) => s * (k === axis ? 1 : 0.8)); };
  /** The box is round its own middle, so whatever faces away from there faces out. */
  const face = (...three: (number | undefined)[]) => {
    if (three.some((i) => i === undefined)) return;
    const [a, b, c] = three as [number, number, number], [p, q, r] = [place(a), place(b), place(c)], u = q!.map((v, k) => v - p![k]!), v = r!.map((n, k) => n - p![k]!);
    const out = p![0]! * (u[1]! * v[2]! - u[2]! * v[1]!) + p![1]! * (u[2]! * v[0]! - u[0]! * v[2]!) + p![2]! * (u[0]! * v[1]! - u[1]! * v[0]!);
    faces.push(a, ...(out > 0 ? [b, c] : [c, b]));
  };
  const quad = (a?: number, b?: number, c?: number, d?: number) => { face(a, b, c); face(a, c, d); };
  const signs = (...set: [axis: number, sign: number][]) => { const s = [0, 0, 0]; for (const [k, v] of set) s[k] = v; return s; };
  for (const a of [0, 1, 2]) {
    const [b, c] = [(a + 1) % 3, (a + 2) % 3] as [number, number];
    for (const s of both) if (!(a === 1 && s < 0 && foot !== "closed")) quad(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => spot(a, signs([a, s], [b, i!], [c, j!]))));
    for (const s of both) for (const t of both) quad(spot(a, signs([a, s], [b, t], [c, -1])), spot(a, signs([a, s], [b, t], [c, 1])), spot(b, signs([a, s], [b, t], [c, 1])), spot(b, signs([a, s], [b, t], [c, -1])));
  }
  for (const x of both) for (const y of both) for (const z of both) face(...[0, 1, 2].map((axis) => spot(axis, [x, y, z])));
  return { corners, faces };
}
const MOULDS: Record<Foot, Mould> = { closed: mouldOf("closed"), open: mouldOf("open"), sunk: mouldOf("sunk") };

export type Slab = { size: readonly [w: number, h: number, d: number]; at: readonly [x: number, y: number, z: number]; color?: readonly [number, number, number]; /** Snow can lie on it. */ rough?: boolean };

/** Many boxes in one shape, written straight into the arrays the graphics card gets. */
export function softBoxes(list: readonly Slab[], radius: number, foot: Foot): BufferGeometry {
  const { corners, faces } = MOULDS[foot], n = corners.length, colored = !!list[0]?.color;
  const spots = new Float32Array(list.length * n * 3), out = new Int8Array(list.length * n * 4), uv = new Uint16Array(list.length * n * 2).fill(BLANK), rgb = colored ? new Float32Array(list.length * n * 3) : null, index = new Uint32Array(list.length * faces.length);
  list.forEach(({ size, at, color, rough }, i) => {
    const r = Math.min(radius, ...size.map((s) => s / 2));
    // Nothing is printed on these, so where on the stamp they are can say something else.
    if (rough) uv.fill(65535, i * n * 2, (i + 1) * n * 2);
    corners.forEach(({ axis, signs }, k) => {
      const v = i * n + k;
      for (let a = 0; a < 3; a++) {
        const inset = a === axis || (foot === "sunk" && a === 1 && signs[1] < 0) ? 0 : r;
        spots[v * 3 + a] = at[a]! + signs[a]! * (size[a]! / 2 - inset);
        if (rgb) rgb[v * 3 + a] = color![a]!;
      }
      out[v * 4 + axis] = signs[axis]! * 127;
    });
    faces.forEach((f, k) => { index[i * faces.length + k] = i * n + f; });
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(spots, 3)); g.setAttribute("normal", new BufferAttribute(out, 4, true)); g.setAttribute("uv", new BufferAttribute(uv, 2, true));
  if (rgb) g.setAttribute("color", new BufferAttribute(rgb, 3));
  g.setIndex(new BufferAttribute(index, 1));
  return g;
}

/** One box with soft edges, round its own middle. */
export function softBox(w: number, h: number, d: number, radius: number, foot: Foot = "closed"): BufferGeometry { return loose(softBoxes([{ size: [w, h, d], at: [0, 0, 0] }], radius, foot)); }

/** The corner of the stud stamp where there is nothing on it. */
const BLANK = Math.round(0.01 * 65535);

/** Back to full numbers, for shapes that still get turned and moved about. */
function loose(g: BufferGeometry): BufferGeometry {
  for (const [name, size] of [["normal", 3], ["uv", 2]] as const) {
    const from = g.getAttribute(name), to = new Float32Array(from.count * size);
    for (let i = 0; i < from.count; i++) for (let c = 0; c < size; c++) to[i * size + c] = from.getComponent(i, c);
    g.setAttribute(name, new BufferAttribute(to, size));
  }
  return g;
}

/** Joins shapes into one, with only what is needed to draw it: a turn is good enough in bytes, and a spot on the stamp in two. */
export function weld(parts: readonly BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts.map((p) => {
    for (const name of Object.keys(p.attributes)) if (!["position", "normal", "uv", "color"].includes(name)) p.deleteAttribute(name);
    if (!p.index) p.setIndex(Array.from({ length: p.getAttribute("position").count }, (_, i) => i));
    return p;
  }));
  const normal = g.getAttribute("normal"), out = new Int8Array(normal.count * 4);
  for (let i = 0; i < normal.count; i++) { out[i * 4] = Math.round(normal.getX(i) * 127); out[i * 4 + 1] = Math.round(normal.getY(i) * 127); out[i * 4 + 2] = Math.round(normal.getZ(i) * 127); }
  g.setAttribute("normal", new BufferAttribute(out, 4, true));
  const uv = g.getAttribute("uv");
  if (uv) { const to = new Uint16Array(uv.count * 2); for (let i = 0; i < uv.count; i++) { to[i * 2] = Math.round(uv.getX(i) * 65535); to[i * 2 + 1] = Math.round(uv.getY(i) * 65535); } g.setAttribute("uv", new BufferAttribute(to, 2, true)); }
  return g;
}

/** Lets go of the copy on this side as soon as the graphics card has its own. The shape can't be changed or read after that. */
export function handOver(g: BufferGeometry): BufferGeometry {
  g.computeBoundingSphere(); g.computeBoundingBox();
  for (const a of [...Object.values(g.attributes), ...(g.index ? [g.index] : [])]) if (a instanceof BufferAttribute) a.onUpload(() => { a.array = new (a.array.constructor as new (n: number) => typeof a.array)(0); });
  return g;
}
