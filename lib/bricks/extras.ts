import { Color, Euler, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, Vector3 } from "three";
import { type Color as Paint, COLORS, PLATE } from "./parts";
import { piecesOf } from "./shapes";
import type { Patch, SetId, Treasure } from "./town";

const shape = (kind: "tile" | "round" | "cone" | "brick", w: number, d: number, h: number) => piecesOf({ kind, w, d, h }, { finish: "full", near: true })[0]!.g;
const plastic = (more = {}) => new MeshStandardMaterial({ roughness: 0.3, ...more });
const pop = (t: number) => t >= 1 ? 1 : 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

/** What is on the paper when nobody is drawing. */
const DOODLE = [
  "...##.....##....",
  "...##.....##....",
  "...##.....##....",
  "................",
  "................",
  ".##..........##.",
  ".##..........##.",
  "..##........##..",
  "...##########...",
  "....########....",
];

/** Paper that takes ink wherever you step. */
export class Paper {
  readonly mesh: InstancedMesh;
  private readonly drawn = new Map<number, number>();
  private time = 0;
  /** When the page gets wiped. The doodle stays until somebody draws over it. */
  private clean = Infinity;
  private doodle() {
    this.clean = Infinity;
    DOODLE.forEach((row, z) => [...row].forEach((c, x) => { if (c === "#") this.drawn.set((z + 1) * this.page.w + x, this.time + 0.4 + (x + z) * 0.03); }));
  }
  constructor(private readonly page: Patch, color: Paint) {
    this.mesh = new InstancedMesh(shape("tile", 1, 1, 1), plastic({ color: COLORS[color] }), page.w * page.d);
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = page.w * page.d;
    for (let i = 0; i < this.mesh.count; i++) this.mesh.setMatrixAt(i, new Matrix4().makeScale(0, 0, 0));
  }
  /** Says how many new squares were drawn. */
  step({ x, y, z }: Vector3): number {
    const { page } = this, cx = Math.floor(x - page.x), cz = Math.floor(z - page.z);
    if (cx < 0 || cz < 0 || cx >= page.w || cz >= page.d || y > page.y * PLATE + 0.6) return 0;
    const n = cz * page.w + cx;
    this.clean = this.time + 14;
    if (this.drawn.has(n)) return 0;
    this.drawn.set(n, this.time);
    return 1;
  }
  update(seconds: number): boolean {
    this.time += seconds;
    if (!this.drawn.size) this.doodle();
    const m = new Matrix4(), wipe = this.time - this.clean;
    let moving = false;
    for (const [n, at] of this.drawn) {
      if (at > this.time) continue;
      const age = (this.time - at) / 0.22, x = n % this.page.w, gone = wipe > 0 ? 1 - Math.max(0, Math.min(1, wipe * 2.5 - x * 0.08)) : 1, s = pop(Math.min(1, age)) * gone;
      if (age < 1.2 || wipe > 0) { moving = true; this.mesh.setMatrixAt(n, m.makeScale(s, Math.max(0.01, s * 0.3), s).setPosition(this.page.x + x + 0.5, this.page.y * PLATE + 0.06 * s, this.page.z + Math.floor(n / this.page.w) + 0.5)); }
      if (gone <= 0) this.drawn.delete(n);
    }
    if (moving) this.mesh.instanceMatrix.needsUpdate = true;
    return moving;
  }
}

/** A handful of small bricks thrown in the air. */
export class Confetti {
  readonly mesh: InstancedMesh;
  private readonly bits: { p: Vector3; v: Vector3; r: Euler; s: Vector3; life: number; floor: number }[] = [];
  private next = 0;
  constructor(private readonly most = 220) {
    this.mesh = new InstancedMesh(shape("round", 1, 1, 1), plastic(), most);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
    const paints: Paint[] = ["red", "orange", "yellow", "lime", "azure", "magenta", "white", "pink"];
    for (let i = 0; i < most; i++) { this.mesh.setMatrixAt(i, new Matrix4().makeScale(0, 0, 0)); this.mesh.setColorAt(i, new Color(COLORS[paints[i % paints.length]!])); this.bits.push({ p: new Vector3(), v: new Vector3(), r: new Euler(), s: new Vector3(), life: 0, floor: 0 }); }
  }
  burst(at: Vector3, count: number, power = 1) {
    const near = (by: number) => (Math.random() - 0.5) * by;
    for (let i = 0; i < count; i++) {
      const b = this.bits[this.next = (this.next + 1) % this.most]!;
      b.p.copy(at).add(new Vector3(near(2), 1, near(2)));
      b.v.set(near(26), 20 + Math.random() * 22, near(26)).multiplyScalar(power);
      b.r.set(near(6), near(6), near(6)); b.s.set(near(16), near(16), near(16));
      b.life = 2.6 + Math.random(); b.floor = at.y;
    }
  }
  update(seconds: number): boolean {
    let any = false;
    const m = new Matrix4(), q = new Quaternion(), s = new Vector3();
    this.bits.forEach((b, i) => {
      if (b.life <= 0) return;
      any = true;
      b.life -= seconds;
      b.v.y -= 62 * seconds;
      b.p.addScaledVector(b.v, seconds);
      if (b.p.y < b.floor + 0.2 && b.v.y < 0) { b.p.y = b.floor + 0.2; b.v.set(b.v.x * 0.5, -b.v.y * 0.32, b.v.z * 0.5); b.s.multiplyScalar(0.4); }
      b.r.x += b.s.x * seconds; b.r.y += b.s.y * seconds; b.r.z += b.s.z * seconds;
      this.mesh.setMatrixAt(i, m.compose(b.p, q.setFromEuler(b.r), s.setScalar(Math.max(0, Math.min(0.8, b.life * 2)))));
    });
    if (any) this.mesh.instanceMatrix.needsUpdate = true;
    return any;
  }
}

/** A gold brick hidden at every place. You have to go and touch it. */
export class Gold {
  readonly mesh: InstancedMesh;
  private readonly spots: { id: SetId; at: Vector3; taken: number | null }[];
  private time = 0;
  constructor(hidden: ReadonlyMap<SetId, Treasure>, had: ReadonlySet<SetId>) {
    this.spots = [...hidden].map(([id, { x, y, z }]) => ({ id, at: new Vector3(x, y * PLATE + 2.6, z), taken: had.has(id) ? -9 : null }));
    this.mesh = new InstancedMesh(shape("round", 2, 2, 3), plastic({ color: "#ffc531", metalness: 0.25, roughness: 0.18, emissive: new Color("#ff9d00"), emissiveIntensity: 0.32 }), this.spots.length);
    this.mesh.castShadow = true;
    this.mesh.frustumCulled = false;
  }
  has = (id: SetId) => this.spots.find((s) => s.id === id)!.taken !== null;
  get count() { return this.spots.filter((s) => s.taken !== null).length; }
  get all() { return this.spots.length; }
  /** For the developer: every one found, or none. */
  every(found: boolean) { for (const s of this.spots) s.taken = found ? -9 : null; }
  /** Takes the one somebody standing here can touch, if there is one, and says where it was. */
  touch(feet: Vector3): Vector3 | null {
    const spot = this.spots.find(({ at, taken }) => taken === null && Math.hypot(at.x - feet.x, at.z - feet.z) < 2.3 && at.y - feet.y > -1 && at.y - feet.y < 5);
    if (!spot) return null;
    spot.taken = this.time;
    return spot.at;
  }
  update(seconds: number, big: number) {
    this.time += seconds;
    const m = new Matrix4(), q = new Quaternion(), up = new Vector3(0, 1, 0), p = new Vector3(), s = new Vector3();
    this.spots.forEach(({ at, taken }, i) => {
      const since = taken === null ? 0 : (this.time - taken) / 0.45, size = taken === null ? big : Math.max(0, 1 - since) * big * (1 + since);
      p.copy(at).setY(at.y + Math.sin(this.time * 2.2 + i) * 0.28 + since * 5);
      this.mesh.setMatrixAt(i, m.compose(p, q.setFromAxisAngle(up, this.time * (taken === null ? 1.6 : 14) + i), s.setScalar(size)));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Points at you on the map. */
export class Marker {
  readonly mesh = new Mesh(shape("cone", 4, 4, 9).clone().rotateX(Math.PI), new MeshBasicMaterial({ color: "#fbcb1c" }));
  private time = 0;
  constructor() { this.mesh.visible = false; }
  update(seconds: number, at: Vector3, shown: boolean) {
    this.time += seconds;
    this.mesh.visible = shown;
    this.mesh.position.set(at.x, at.y + 9 + Math.abs(Math.sin(this.time * 3)) * 2.4, at.z);
    this.mesh.rotation.y = this.time * 1.5;
  }
}
