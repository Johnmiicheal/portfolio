import { BRICK, type Color, dice, grip, type Kind, LEGEND, letterOf, type Part, type Print, studsBetween, type Turn } from "./parts";

type Size = readonly [long: number, short: number];
const bySize = (a: Size, b: Size) => b[0] * b[1] - a[0] * a[1];
const BRICKS: readonly Size[] = [8, 6, 4, 3, 2, 1].flatMap((l): Size[] => [2, 1].filter((s) => s <= l).map((s) => [l, s])).sort(bySize);
const PLATES: readonly Size[] = [...BRICKS, ...[16, 12, 8, 6, 4].flatMap((l): Size[] => [8, 6, 4].filter((s) => s <= l).map((s) => [l, s])), ...([[16, 2], [12, 2], [16, 1]] satisfies Size[])].sort(bySize);

/** How many ways to lay a layer before settling. The first eight are tidy, one per corner and direction. The rest get looser, and only run while something still hangs loose. */
const TRIES = 240;
const passOver = (i: number) => i < 8 ? 0 : 0.2 + 0.2 * (i % 4);

type Rect = { x: number; z: number; w: number; d: number; color: Color };

/** Covers one drawn layer, longest side along x or along z first. Whatever hangs over an edge is laid first, tied back to a cell something holds. */
function cover(rows: readonly string[], held: readonly (readonly boolean[])[], along: "x" | "z", sizes: readonly Size[], skip: number, roll: () => number): Rect[] {
  const cells = rows.map((row) => [...row]);
  /** How careful to be with cells that something holds, so there are some left for the next loose one. */
  const thrift = skip ? 1 + roll() * 7 : 1;
  const rects: Rect[] = [];
  const ways = sizes.flatMap(([l, s]): [number, number][] => l === s ? [[l, s]] : along === "x" ? [[l, s], [s, l]] : [[s, l], [l, s]]);
  const lay = (x: number, z: number, w: number, d: number, color: Color) => {
    for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) cells[j]![i] = ".";
    rects.push({ x, z, w, d, color });
  };
  const fits = (x: number, z: number, w: number, d: number, c: string) => {
    for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) if (cells[j]?.[i] !== c) return false;
    return true;
  };
  /** Good for a brick that rescues many loose cells and uses up few solid ones. Zero if it rescues nothing. */
  const rescue = (x: number, z: number, w: number, d: number) => {
    let firm = 0;
    for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) if (held[j]![i]) firm++;
    return firm ? (w * d - firm) * 4 - firm * thrift + 1000 : 0;
  };
  const each = (visit: (x: number, z: number, c: string, color: Color) => void) => cells.forEach((row, z) => row.forEach((_, x) => {
    const c = cells[z]![x]!, color = LEGEND[c];
    if (color) visit(x, z, c, color);
  }));

  const loose: { x: number; z: number; order: number }[] = [];
  each((x, z) => { if (!held[z]![x]) loose.push({ x, z, order: skip ? roll() : loose.length }); });
  loose.sort((a, b) => a.order - b.order).forEach(({ x, z }) => {
    const c = cells[z]![x]!, color = LEGEND[c];
    if (!color) return;
    let best: [number, number, number, number] | null = null, most = 0;
    for (const [w, d] of ways) for (let oz = 0; oz < d; oz++) for (let ox = 0; ox < w; ox++) {
      const at: [number, number, number, number] = [x - ox, z - oz, w, d];
      if (!fits(...at, c)) continue;
      const worth = rescue(...at), said = worth && worth + roll() * skip * 16;
      if (said > most) { most = said; best = at; }
    }
    if (best) lay(...best, color);
  });
  each((x, z, c, color) => {
    let spare: [number, number] | null = null;
    for (const [w, d] of ways) {
      if (!fits(x, z, w, d, c)) continue;
      if (roll() >= skip) return lay(x, z, w, d, color);
      spare ??= [w, d];
    }
    lay(x, z, ...spare!, color);
  });
  return rects;
}

type At = { x?: number; z?: number; h?: number; kind?: Kind };
type Area = readonly [x: number, z: number, w: number, d: number];
type Side = "front" | "back" | "left" | "right";
/** A hole in a wall, `at` studs along it and `up` courses off the ground. */
export type Opening = { side: Side; at: number; up: number; w: number; high: number; fill?: Kind; color?: Color };
type More = { turn?: Turn; print?: Print; clip?: boolean };

const key = (x: number, y: number, z: number) => ((x + 64) << 20) | ((z + 64) << 10) | y;
export const sheet = (w: number, d: number, color: Color) => Array<string>(d).fill(letterOf(color).repeat(w));
export const ring = (w: number, d: number, color: Color) => {
  const c = letterOf(color);
  return Array.from({ length: d }, (_, z) => z === 0 || z === d - 1 ? c.repeat(w) : c + ".".repeat(w - 2) + c);
};
/** A disc of cells, drawn with whatever letter `ink` gives. Always an even number across, so discs of any size share a middle. */
export const disc = (r: number, ink: (x: number, z: number, out: number) => string) => {
  const n = Math.ceil(r) * 2;
  return Array.from({ length: n }, (_, z) => Array.from({ length: n }, (_, x) => {
    const out = Math.hypot(x + 0.5 - n / 2, z + 0.5 - n / 2);
    return out > r ? "." : ink(x, z, out);
  }).join(""));
};
/** Breaks a length into real slope lengths. */
const lengths = (n: number, most = 4) => { const out: number[] = []; for (let left = n; left > 0;) { const l = left >= most ? most : left; out.push(l); left -= l; } return out; };

/** Builds a model out of drawings. Rows of a layer run from the back to the front; rows of a wall run from the top down. */
export class Sculpture {
  readonly parts: Part[] = [];
  private readonly cells = new Map<number, number>();
  /** Which clump each part belongs to. Clump 0 is everything that reaches the ground. */
  private clump: number[] = [];
  private next = 1;

  private touching(p: Part, sides: boolean): number[] {
    const found = new Set<number>();
    const look = (x: number, y: number, z: number) => { const n = this.cells.get(key(x, y, z)); if (n !== undefined) found.add(n); };
    for (let x = p.x; x < p.x + p.w; x++) for (let z = p.z; z < p.z + p.d; z++) { if (p.y > 0) look(x, p.y - 1, z); look(x, p.y + p.h, z); }
    if (sides) for (let y = p.y; y < p.y + p.h; y++) {
      for (let x = p.x; x < p.x + p.w; x++) { look(x, y, p.z - 1); look(x, y, p.z + p.d); }
      for (let z = p.z; z < p.z + p.d; z++) { look(p.x - 1, y, z); look(p.x + p.w, y, z); }
    }
    return [...found].filter((n) => grip(p, this.parts[n]!) > 0);
  }

  /** How the clumps would join up with these parts added. */
  private joined(more: readonly Part[], sides: boolean) {
    const into = new Map<number, number>();
    const root = (c: number): number => { let r = c; for (let n = into.get(r); n !== undefined; n = into.get(r)) r = n; return r; };
    let next = this.next;
    const labels = more.map((p) => {
      const roots = new Set(this.touching(p, sides).map((n) => root(this.clump[n]!)));
      if (p.y === 0) roots.add(0);
      const to = roots.size ? Math.min(...roots) : next++;
      for (const r of roots) if (r !== to) into.set(r, to);
      return to;
    });
    const adrift = new Set([...this.clump, ...labels].map(root));
    adrift.delete(0);
    return { root, labels, next, adrift: adrift.size };
  }

  private add(parts: readonly Part[]): this {
    const { root, labels, next } = this.joined(parts, true);
    this.next = next;
    parts.forEach((p) => {
      const n = this.parts.push(p) - 1;
      for (let x = p.x; x < p.x + p.w; x++) for (let z = p.z; z < p.z + p.d; z++) for (let y = p.y; y < p.y + p.h; y++) this.cells.set(key(x, y, z), n);
    });
    this.clump = [...this.clump, ...labels].map(root);
    return this;
  }

  /** Tries a few ways to lay the layer and keeps the one that ties the most together with the fewest bricks. */
  layer(y: number, rows: readonly string[], { x = 0, z = 0, h = BRICK, kind = "brick" }: At = {}): this {
    const roll = dice(y * 131 + this.parts.length);
    const wide = Math.max(...rows.map((row) => row.length)), sizes = h === 1 ? PLATES : BRICKS;
    const padded = rows.map((row) => row.padEnd(wide, "."));
    const held = padded.map((row, j) => [...row].map((_, i) => {
      if (y === 0) return true;
      const n = this.cells.get(key(x + i, y - 1, z + j));
      return n !== undefined && studsBetween(this.parts[n]!, { ...this.parts[n]!, kind, x: x + i, y, z: z + j, w: 1, d: 1, h }) > 0;
    }));
    let best: { parts: Part[]; cost: number; adrift: number } | undefined;
    const already = new Set(this.clump.filter((c) => c !== 0)).size;
    for (let i = 0; i < TRIES && !(i >= 8 && best!.adrift <= already); i++) {
      const right = (i & 2) > 0, front = (i & 4) > 0;
      const seen = (front ? padded.toReversed() : padded).map((row) => right ? [...row].reverse().join("") : row);
      const holds = (front ? held.toReversed() : held).map((row) => right ? row.toReversed() : row);
      const parts = cover(seen, holds, (i + y) % 2 ? "z" : "x", sizes, passOver(i), roll).map((r): Part => ({
        kind, color: r.color, y, w: r.w, d: r.d, h, turn: 0,
        x: x + (right ? wide - r.x - r.w : r.x),
        z: z + (front ? rows.length - r.z - r.d : r.z),
      }));
      const { adrift } = this.joined(parts, false), cost = adrift * 100 + parts.length;
      if (!best || cost < best.cost) best = { parts, cost, adrift };
    }
    return this.add(best!.parts);
  }

  /** Drops whatever nothing holds, for shapes with ragged edges. */
  shed(): this {
    const held = this.parts.filter((_, n) => this.clump[n] === 0);
    this.parts.length = 0; this.cells.clear(); this.clump = [];
    return this.add(held);
  }

  wall(y: number, rows: readonly string[], depth: number, at: At = {}): this {
    const h = at.h ?? BRICK;
    rows.toReversed().forEach((row, i) => this.layer(y + i * h, Array<string>(depth).fill(row), at));
    return this;
  }

  put(kind: Kind, color: Color, [x, y, z]: readonly [number, number, number], [w, d, h]: readonly [number, number, number], more: More = {}): this {
    return this.add([{ kind, color, x, y, z, w, d, h, turn: more.turn ?? 0, ...(more.clip && { clip: true }), ...(more.print && { print: more.print }) }]);
  }

  /** Another model set down inside this one. */
  bring(parts: readonly Part[], x: number, y: number, z: number): this {
    return this.add(parts.map((p) => ({ ...p, x: p.x + x, y: p.y + y, z: p.z + z })));
  }

  floor(y: number, [x, z, w, d]: Area, color: Color, kind: Kind = "brick"): this { return this.layer(y, sheet(w, d, color), { x, z, h: 1, kind }); }
  solid(y: number, courses: number, [x, z, w, d]: Area, color: Color): this { for (let c = 0; c < courses; c++) this.layer(y + c * 3, sheet(w, d, color), { x, z }); return this; }

  /** Four walls one stud thick, with holes, and what goes in the holes. */
  room(y: number, courses: number, [x, z, w, d]: Area, color: Color | ((course: number) => Color), openings: readonly Opening[] = []): this {
    for (let c = 0; c < courses; c++) {
      const rows = ring(w, d, typeof color === "function" ? color(c) : color).map((row) => [...row]);
      for (const o of openings) {
        const along = o.side === "front" || o.side === "back";
        const ox = along ? o.at : o.side === "left" ? 0 : w - 1, oz = along ? (o.side === "back" ? 0 : d - 1) : o.at;
        if (c === o.up && o.fill) this.put(o.fill, o.color ?? "white", [x + ox, y + c * 3, z + oz], along ? [o.w, 1, o.high * 3] : [1, o.w, o.high * 3], { turn: ({ front: 0, right: 1, back: 2, left: 3 } as const)[o.side] });
        if (c >= o.up && c < o.up + o.high) for (let i = 0; i < o.w; i++) rows[oz + (along ? 0 : i)]![ox + (along ? i : 0)] = ".";
      }
      this.layer(y + c * 3, rows.map((row) => row.join("")), { x, z });
    }
    return this;
  }

  /** A roof with its ridge along x. The ends are filled with `end`. */
  gable(y: number, [x, z, w, d]: Area, color: Color, end: Color, inset = 1): this {
    for (let i = 0; i <= d / 2 - 1; i++) {
      const top = i === d / 2 - 1;
      let at = x;
      for (const l of lengths(w)) {
        if (top) this.put("ridge", color, [at, y + i * 3, z + i], [l, 2, 3]);
        else { this.put("slope", color, [at, y + i * 3, z + d - 2 - i], [l, 2, 3]); this.put("slope", color, [at, y + i * 3, z + i], [l, 2, 3], { turn: 2 }); }
        at += l;
      }
      const gap = d - 4 - i * 2;
      if (!top && gap > 0) for (const ex of [x + inset, x + w - 1 - inset]) this.layer(y + i * 3, sheet(1, gap, end), { x: ex, z: z + i + 2 });
    }
    return this;
  }

  /** A roof that slopes in from all four sides, some courses high, with a flat top. */
  hip(y: number, [x, z, w, d]: Area, color: Color, courses: number): this {
    for (let i = 0; i < courses; i++) {
      const [X, Z, W, D] = [x + i, z + i, w - i * 2, d - i * 2], Y = y + i * 3, up = [2, 2, 3] as const;
      this.put("corner", color, [X + W - 2, Y, Z + D - 2], up).put("corner", color, [X + W - 2, Y, Z], up, { turn: 1 })
        .put("corner", color, [X, Y, Z], up, { turn: 2 }).put("corner", color, [X, Y, Z + D - 2], up, { turn: 3 });
      let at = X + 2;
      for (const l of lengths(W - 4)) { this.put("slope", color, [at, Y, Z + D - 2], [l, 2, 3]).put("slope", color, [at, Y, Z], [l, 2, 3], { turn: 2 }); at += l; }
      at = Z + 2;
      for (const l of lengths(D - 4)) { this.put("slope", color, [X + W - 2, Y, at], [2, l, 3], { turn: 1 }).put("slope", color, [X, Y, at], [2, l, 3], { turn: 3 }); at += l; }
    }
    return this;
  }

  /** A row of the same slope along the front of something: an awning, a sill, a cornice. */
  eave(kind: Kind, colors: readonly Color[], [x, y, z]: readonly [number, number, number], w: number, [l, d, h]: readonly [number, number, number], turn: Turn = 0): this {
    for (let i = 0; i * l < w; i++) this.put(kind, colors[i % colors.length]!, [x + i * l, y, z], [Math.min(l, w - i * l), d, h], { turn, clip: true });
    return this;
  }
}
