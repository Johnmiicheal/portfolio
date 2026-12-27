type Spot = { x: number; z: number };
export type Map2 = { w: number; d: number; /** Something here is too tall to step over. */ tall(x: number, z: number): boolean; level(x: number, z: number): number };

const STEP_UP = 3, MOST = 40000;

/** The way from one spot to another on foot, around whatever is in between. Ends as near as it can get if the spot itself is taken. */
export function findPath(map: Map2, from: Spot, to: Spot): Spot[] {
  const { w, d } = map, size = w * d, free = new Int8Array(size);
  const room = (x: number, z: number) => {
    if (x < 1 || z < 1 || x >= w - 1 || z >= d - 1) return false;
    const n = z * w + x;
    if (!free[n]) { free[n] = 1; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (map.tall(x + i, z + j)) free[n] = -1; }
    return free[n] === 1;
  };
  const sx = Math.floor(from.x), sz = Math.floor(from.z), tx = Math.floor(to.x), tz = Math.floor(to.z);
  const cost = new Float32Array(size).fill(Infinity), came = new Int32Array(size).fill(-1), shut = new Uint8Array(size);
  const heap: [number, number][] = [], far = (x: number, z: number) => Math.hypot(x - tx, z - tz);
  const push = (f: number, n: number) => { let i = heap.push([f, n]) - 1; while (i) { const p = (i - 1) >> 1; if (heap[p]![0] <= heap[i]![0]) break; [heap[p], heap[i]] = [heap[i]!, heap[p]!]; i = p; } };
  const pop = () => {
    const top = heap[0]!, last = heap.pop()!;
    if (heap.length) { heap[0] = last; for (let i = 0; ;) { const l = i * 2 + 1, r = l + 1; let m = i; if (l < heap.length && heap[l]![0] < heap[m]![0]) m = l; if (r < heap.length && heap[r]![0] < heap[m]![0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i]!, heap[m]!]; i = m; } }
    return top[1];
  };
  const start = sz * w + sx;
  cost[start] = 0;
  push(far(sx, sz), start);
  let near = start, nearest = far(sx, sz);
  for (let seen = 0; heap.length && seen < MOST; seen++) {
    const n = pop();
    if (shut[n]) continue;
    shut[n] = 1;
    const x = n % w, z = Math.floor(n / w), away = far(x, z);
    if (away < nearest) { nearest = away; near = n; }
    if (x === tx && z === tz) break;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      if (!i && !j) continue;
      const nx = x + i, nz = z + j, m = nz * w + nx;
      if (!room(nx, nz) || shut[m] || Math.abs(map.level(nx, nz) - map.level(x, z)) > STEP_UP || (i && j && !(room(x + i, z) && room(x, z + j)))) continue;
      const c = cost[n]! + Math.hypot(i, j);
      if (c < cost[m]!) { cost[m] = c; came[m] = n; push(c + far(nx, nz), m); }
    }
  }
  const way: Spot[] = [];
  for (let n = near; n !== -1 && n !== start; n = came[n]!) way.push({ x: (n % w) + 0.5, z: Math.floor(n / w) + 0.5 });
  way.reverse();
  // Cut the corners a person would cut.
  const clear = (a: Spot, b: Spot) => {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * 2);
    let last = map.level(Math.floor(a.x), Math.floor(a.z));
    for (let i = 1; i <= steps; i++) { const x = Math.floor(a.x + ((b.x - a.x) * i) / steps), z = Math.floor(a.z + ((b.z - a.z) * i) / steps), l = map.level(x, z); if (!room(x, z) || Math.abs(l - last) > STEP_UP) return false; last = l; }
    return true;
  };
  const out: Spot[] = [];
  for (let at: Spot = from, i = 0; i < way.length;) {
    let j = way.length - 1;
    while (j > i && !clear(at, way[j]!)) j--;
    out.push(at = way[j]!);
    i = j + 1;
  }
  return out;
}
