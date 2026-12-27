import RAPIER, { type Collider, type RigidBody, type World as Physics } from "@dimforge/rapier3d-simd";
import { Quaternion, Vector3 } from "three";
import { BRICK, clipped, dice, middle, type Part, PLATE, studsBetween, studsOn, type Turn, yaw } from "./parts";
import { STUD } from "./shapes";
import { solidOf } from "./solids";
import type { SetId, Town } from "./town";

const STEP = 1 / 60;
const GRAVITY = 75;
/** Push needed to part one stud from its brick. Four studs hold four times as well as one. */
const GRIP = 5;
/** A blow loses this much of itself with every brick it travels through. */
const FADE = 0.45;
const REACH = 4;

const ground = 1, loose = 2, inHand = 4, person = 8;
const groups = (is: number, meets: number) => (is << 16) | meets;
export const MEETS = { set: groups(ground, loose | person), loose: groups(loose, ground | loose | inHand | person), hand: groups(inHand, loose), person: groups(person, ground | loose), /** Only people bump into it. */ polite: groups(ground, person) };
/** Past this many bricks a collapse comes down in bigger chunks, so there are never too many to follow. */
const CROWD = 700;

export { middle, yaw };

/**
 * Where a brick is:
 *  set   - clutched to the plate, directly or through others. Its cell is a place on the plate.
 *  loose - part of a clump that moves as one. Its cell is a place in that clump, which started out lined up with the plate.
 *  air   - being flown somewhere by the page. Physics doesn't know about it.
 */
type Where = { at: "set"; collider: Collider } | { at: "loose"; clump: Clump; collider: Collider } | { at: "air" };

export type Brick = {
  readonly id: number;
  readonly from: SetId | null;
  /** Its place in the model. Spares from the box have a spot to be dropped on instead. */
  readonly home: { cell: Part } | { drop: Vector3 };
  cell: Part;
  where: Where;
  /** Who grips it from above and below, and by how many studs. */
  readonly over: Map<Brick, number>;
  readonly under: Map<Brick, number>;
  /** Studs of the plate itself that hold it. */
  plate: number;
  readonly p: Vector3;
  readonly q: Quaternion;
  moved: boolean;
  /** When it last came off something. */
  lostAt: number;
};

export type Clump = {
  readonly body: RigidBody;
  readonly bricks: Set<Brick>;
  /** The point of the clump that its body turns around. */
  readonly pivot: Vector3;
  readonly lin: Vector3;
  readonly ang: Vector3;
  readonly lastP: Vector3;
  readonly lastQ: Quaternion;
};

type Flight = { brick: Brick; p0: Vector3; q0: Quaternion; p1: Vector3; q1: Quaternion; start: number; length: number; lift: number; land: () => void };
export type Hand = { clump: Clump; brick: Brick; turn: number; target: Vector3 };
export type Spot = { cells: Map<Brick, Part> };
export type Sounds = { snap(studs: number, x: number): void; pop(studs: number, x: number): void; knock(force: number, size: number, x: number): void };
type Push = (at: Vector3) => { lin: Vector3; ang: Vector3 };

const key = (x: number, y: number, z: number) => ((x + 256) << 20) | ((z + 256) << 10) | y;
const smooth = (t: number) => t * t * (3 - 2 * t);
const outCubic = (t: number) => 1 - (1 - t) ** 3;

export class World {
  readonly bricks: Brick[] = [];
  readonly clumps = new Set<Clump>();
  hand: Hand | null = null;
  time = 0;

  readonly physics: Physics;
  /** Called before every step of the physics, for whoever walks around in it. */
  onStep: ((seconds: number) => void) | null = null;
  private readonly events = new RAPIER.EventQueue(true);
  private readonly base: RigidBody;
  private readonly taken = new Map<number, Brick>();
  private readonly byCollider = new Map<number, Brick>();
  private readonly flights = new Map<Brick, Flight>();
  private astrayCount = 0;
  private quake: { brick: Brick; at: number }[] = [];
  private epicentre = new Vector3();
  /** Chance that a grip gives while the ground shakes. */
  private crack = 0.62;
  private readonly roll = dice(7);
  /** How far between the last step and the next one the picture is. */
  blend = 0;
  private spare = 0;
  private stale = true;
  private calmUntil = 0;

  constructor(private readonly town: Town, private readonly sounds: Sounds) {
    this.physics = new RAPIER.World({ x: 0, y: -GRAVITY, z: 0 });
    this.physics.timestep = STEP;
    this.base = this.physics.createRigidBody(RAPIER.RigidBodyDesc.fixed());
    const { sea } = town, w = sea.x1 - sea.x0, d = sea.z1 - sea.z0;
    /** A solid block from well below up to `top`. */
    const slab = (x: number, z: number, sw: number, sd: number, top: number) => this.physics.createCollider(
      RAPIER.ColliderDesc.cuboid(sw / 2, 1, sd / 2).setTranslation(x + sw / 2, top - 1, z + sd / 2).setFriction(0.7).setCollisionGroups(MEETS.set), this.base);
    // Halfway up the studs everywhere, paved or not. The lip between the two is too low to see and just high enough to trip over.
    slab(sea.x0, sea.z0, w, d, STUD.high / 2);
    slab(sea.x0 - 300, sea.z0 - 300, w + 600, d + 600, -PLATE);
    for (const s of town.ground.slabs(() => Infinity, (a, b) => a.level === b.level)) slab(s.x, s.z, s.w, s.d, s.cell.level * PLATE + STUD.high / 2);

    for (const [id, parts] of town.sets) for (const cell of parts) this.addBrick(cell, id, { cell });
    for (const cell of town.scenery) this.addBrick(cell, null, { cell });
  }

  addBrick(cell: Part, from: SetId | null, home: Brick["home"]): Brick {
    const brick: Brick = { id: this.bricks.length, from, home, cell, where: { at: "air" }, over: new Map(), under: new Map(), plate: 0, p: middle(cell), q: yaw(cell.turn), moved: true, lostAt: 0 };
    this.bricks.push(brick);
    return brick;
  }

  free() { this.physics.free(); this.events.free(); }

  // ---- What is where

  brickOf = (collider: Collider) => this.byCollider.get(collider.handle);
  isHome = (b: Brick) => {
    if ("drop" in b.home) return true;
    const { cell } = b.home;
    return b.where.at === "set" && b.cell.x === cell.x && b.cell.y === cell.y && b.cell.z === cell.z && b.cell.w === cell.w && b.cell.turn === cell.turn;
  };
  get flying() { return this.flights.size > 0; }
  /** So much is falling over that frames take longer whatever they look like. */
  get toiling() { return this.quake.length > 0 || this.flights.size > 60 || this.tumbling > 60; }
  /** How many clumps are on the move. */
  private tumbling = 0;
  /** How many bricks are out of place. */
  get astray() { return this.astrayCount; }
  /** Every change of place goes through here, so the count above is always right without counting. */
  private put(b: Brick, where: Where, cell = b.cell) {
    const lost = () => b.where.at !== "air" && !this.isHome(b) ? 1 : 0, before = lost();
    b.where = where; b.cell = cell;
    this.astrayCount += lost() - before;
    if (where.at === "loose") b.lostAt = this.time;
  }

  ray(from: Vector3, along: Vector3, wanted: (brick: Brick | undefined) => boolean, far = 2000) {
    const hit = this.physics.castRayAndGetNormal(new RAPIER.Ray(from, along), far, true, undefined, groups(0xffff, ground | loose | inHand), undefined, undefined, (c) => wanted(this.brickOf(c)));
    if (!hit) return null;
    return { brick: this.brickOf(hit.collider), point: from.clone().addScaledVector(along, hit.timeOfImpact), normal: new Vector3(hit.normal.x, hit.normal.y, hit.normal.z) };
  }

  private cells(p: Part): number[] {
    const keys: number[] = [];
    // An arch is only there at its feet and along its top. The rest is for walking through.
    const open = (x: number, y: number, z: number) => p.kind === "arch" && y < p.y + p.h - 1 && (p.turn % 2 ? z > p.z && z < p.z + p.d - 1 : x > p.x && x < p.x + p.w - 1);
    for (let x = p.x; x < p.x + p.w; x++) for (let z = p.z; z < p.z + p.d; z++) for (let y = p.y; y < p.y + p.h; y++) if (!open(x, y, z)) keys.push(key(x, y, z));
    return keys;
  }

  private neighbours(p: Part, y: number): Set<Brick> {
    const found = new Set<Brick>();
    if (y >= 0) for (let x = p.x; x < p.x + p.w; x++) for (let z = p.z; z < p.z + p.d; z++) {
      const b = this.taken.get(key(x, y, z));
      if (b) found.add(b);
    }
    return found;
  }

  /** Bricks on the plate that touch this cell from the side. */
  private beside(p: Part): Set<Brick> {
    const found = new Set<Brick>(), look = (x: number, y: number, z: number) => { const b = this.taken.get(key(x, y, z)); if (b) found.add(b); };
    for (let y = p.y; y < p.y + p.h; y++) {
      for (let x = p.x; x < p.x + p.w; x++) { look(x, y, p.z - 1); look(x, y, p.z + p.d); }
      for (let z = p.z; z < p.z + p.d; z++) { look(p.x - 1, y, z); look(p.x + p.w, y, z); }
    }
    return found;
  }

  /** Whether something on this stud is too tall to step over, and low enough to walk into. */
  tall = (x: number, z: number) => {
    const floor = this.town.ground.level(x, z);
    for (let y = floor + 3; y < floor + 11; y++) if (this.taken.has(key(x, y, z))) return true;
    return false;
  };

  /** Open water, with nothing standing in it or hanging over it that a mast would meet. */
  water = (x: number, z: number) => {
    const { sea, ground: land } = this.town, i = Math.floor(x), j = Math.floor(z);
    if (x < sea.x0 + 3 || x > sea.x1 - 3 || z < sea.z0 + 3 || z > sea.z1 - 3 || land.level(i, j)) return false;
    if (i < 0 || j < 0 || i >= this.town.w || j >= this.town.d) return true;
    for (let y = 0; y < 26; y++) if (this.taken.has(key(i, y, j))) return false;
    return true;
  };

  /** The land under a cell: how high the highest stud of it is, and whether the cell stands right on it. */
  private stands(p: Part): { buried: boolean; studs: number } {
    let buried = false, studs = 0;
    for (let x = p.x; x < p.x + p.w; x++) for (let z = p.z; z < p.z + p.d; z++) { const level = this.town.ground.level(x, z); if (level > p.y) buried = true; if (level === p.y) studs++; }
    return { buried, studs };
  }

  // ---- Clutching on and letting go

  private colliderFor(brick: Brick, body: RigidBody, at: Vector3, meets: number): Collider {
    const desc = solidOf(brick.cell), turn = yaw(brick.cell.turn), lift = desc.translation;
    desc.setTranslation(at.x, at.y + lift.y, at.z).setRotation(turn).setDensity(0.1).setFriction(0.55).setRestitution(0.12)
      .setCollisionGroups(meets).setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
    const collider = this.physics.createCollider(desc, body);
    this.byCollider.set(collider.handle, brick);
    this.stale = true;
    return collider;
  }

  private dropCollider(collider: Collider) {
    this.byCollider.delete(collider.handle);
    this.physics.removeCollider(collider, true);
    this.stale = true;
  }

  /** Presses a brick onto the plate at a cell. It grips everything it touches. Returns how many studs took hold. */
  private seat(brick: Brick, cell: Part): number {
    brick.p.copy(middle(cell));
    brick.q.copy(yaw(cell.turn));
    brick.moved = true;
    brick.cell = cell;
    this.put(brick, { at: "set", collider: this.colliderFor(brick, this.base, brick.p, MEETS.set) });
    for (const k of this.cells(cell)) this.taken.set(k, brick);
    brick.plate = this.stands(cell).studs;
    let grip = brick.plate;
    // A clipped part hangs off its neighbour, so the neighbour counts as being underneath.
    for (const b of this.beside(cell)) if (b !== brick && clipped(b.cell, cell)) {
      const [host, guest] = cell.clip ? [b, brick] : [brick, b];
      host.over.set(guest, 2); guest.under.set(host, 2); grip += 2;
    }
    for (const b of this.neighbours(cell, cell.y - 1)) {
      const studs = studsBetween(b.cell, cell);
      if (studs) { brick.under.set(b, studs); b.over.set(brick, studs); b.moved = true; grip += studs; }
    }
    for (const b of this.neighbours(cell, cell.y + cell.h)) {
      const studs = studsBetween(cell, b.cell);
      if (studs) { brick.over.set(b, studs); b.under.set(brick, studs); grip += studs; }
    }
    return grip;
  }

  private part(a: Brick, b: Brick) { a.over.delete(b); a.under.delete(b); b.over.delete(a); b.under.delete(a); a.moved = b.moved = true; }
  private grips = (b: Brick) => [...b.over, ...b.under];

  /** Takes bricks away from physics altogether and lets whatever they held up fall. */
  private take(bricks: Iterable<Brick>) {
    const left = new Set<Brick>(), taking = new Set(bricks);
    for (const brick of taking) {
      if (brick.where.at === "air") continue;
      for (const [other] of this.grips(brick)) { this.part(brick, other); if (!taking.has(other)) left.add(other); }
      this.dropCollider(brick.where.collider);
      if (brick.where.at === "set") for (const k of this.cells(brick.cell)) { if (this.taken.get(k) === brick) this.taken.delete(k); }
      else {
        const { clump } = brick.where;
        clump.bricks.delete(brick);
        if (!clump.bricks.size) { this.physics.removeRigidBody(clump.body); this.clumps.delete(clump); }
      }
      brick.plate = 0;
      this.put(brick, { at: "air" });
    }
    this.settle(left);
  }

  private flood(seed: Brick): Set<Brick> {
    const found = new Set([seed]), queue = [seed];
    for (let b = queue.pop(); b; b = queue.pop()) for (const [n] of this.grips(b)) if (!found.has(n)) { found.add(n); queue.push(n); }
    return found;
  }

  /** After grips were cut: whatever no longer reaches the plate, or its own clump, comes away as a clump of its own. */
  private settle(touched: Iterable<Brick>, push?: Push) {
    const seen = new Set<Brick>();
    for (const brick of touched) {
      if (seen.has(brick) || brick.where.at === "air") continue;
      const group = this.flood(brick);
      for (const b of group) seen.add(b);
      if (brick.where.at === "set" ? [...group].some((b) => b.plate) : group.size === brick.where.clump.bricks.size) continue;
      this.breakAway(group, push);
    }
  }

  private breakAway(group: ReadonlySet<Brick>, push?: Push): Clump {
    const [first] = group;
    const old = first!.where.at === "loose" ? first!.where.clump : null;
    const pivot = [...group].reduce((sum, b) => sum.add(middle(b.cell)), new Vector3()).divideScalar(group.size);
    const p = old ? pivot.clone().sub(old.pivot).applyQuaternion(old.body.rotation() as Quaternion).add(old.body.translation() as Vector3) : pivot.clone();
    const q = old ? new Quaternion().copy(old.body.rotation() as Quaternion) : new Quaternion();
    const kick = push?.(p);
    const lin = new Vector3().copy((old?.body.linvel() ?? { x: 0, y: 0, z: 0 }) as Vector3).add(kick?.lin ?? new Vector3());
    const ang = new Vector3().copy((old?.body.angvel() ?? { x: 0, y: 0, z: 0 }) as Vector3).add(kick?.ang ?? new Vector3());
    const body = this.physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setRotation(q)
      .setLinvel(lin.x, lin.y, lin.z).setAngvel(ang).setLinearDamping(0.1).setAngularDamping(0.5));
    const clump: Clump = { body, bricks: new Set(group), pivot, lin, ang, lastP: p.clone(), lastQ: q.clone() };
    for (const brick of group) {
      if (brick.where.at !== "air") this.dropCollider(brick.where.collider);
      if (brick.where.at === "set") for (const k of this.cells(brick.cell)) this.taken.delete(k);
      if (brick.where.at === "loose") brick.where.clump.bricks.delete(brick);
      brick.plate = 0;
      this.put(brick, { at: "loose", clump, collider: this.colliderFor(brick, body, middle(brick.cell).sub(pivot), MEETS.loose) });
    }
    if (old && !old.bricks.size) { this.physics.removeRigidBody(old.body); this.clumps.delete(old); }
    this.clumps.add(clump);
    return clump;
  }

  // ---- Being hit

  /** Sends a blow through a brick and its neighbours, parting grips too weak to take it. */
  private strike(brick: Brick, blow: number, touched: Set<Brick>) {
    let front = [brick], force = blow;
    const seen = new Set(front);
    for (let depth = 0; depth < REACH && front.length && force > GRIP; depth++, force *= FADE) {
      const next: Brick[] = [];
      for (const b of front) {
        const luck = () => force * (0.6 + this.roll() * 0.7);
        if (b.plate && luck() > GRIP * b.plate) { b.plate = 0; touched.add(b); }
        for (const [n, studs] of this.grips(b)) {
          if (luck() > GRIP * studs) { this.part(b, n); touched.add(b); touched.add(n); }
          if (!seen.has(n)) { seen.add(n); next.push(n); }
        }
      }
      front = next;
    }
  }

  private handleHits() {
    const hits: { a: Brick | undefined; b: Brick | undefined; blow: number; lin: Vector3 }[] = [];
    const speedOf = (b: Brick | undefined) => {
      if (b?.where.at !== "loose") return new Vector3();
      const { clump } = b.where;
      return new Vector3().crossVectors(clump.ang, b.p.clone().sub(clump.lastP)).add(clump.lin);
    };
    this.events.drainCollisionEvents((h1, h2, started) => {
      if (!started) return;
      const a = this.byCollider.get(h1), b = this.byCollider.get(h2);
      const weigh = (x: Brick | undefined) => x?.where.at === "loose" ? x.where.clump.body.mass() : Infinity;
      const ma = weigh(a), mb = weigh(b);
      const mass = ma === Infinity ? mb : mb === Infinity ? ma : (ma * mb) / (ma + mb);
      if (mass === Infinity) return;
      const va = speedOf(a), vb = speedOf(b);
      const blow = mass * va.clone().sub(vb).length();
      if (blow > 1.2) hits.push({ a, b, blow, lin: va.lengthSq() > vb.lengthSq() ? va : vb });
    });
    hits.sort((x, y) => y.blow - x.blow);
    for (const { a, b, blow, lin } of hits.slice(0, 40)) {
      const at = (a ?? b)!;
      this.sounds.knock(blow, at.cell.w * at.cell.d * at.cell.h, at.p.x);
      if (this.time < this.calmUntil) continue;
      const touched = new Set<Brick>();
      for (const brick of [a, b]) {
        if (!brick || brick.where.at === "air" || (brick.where.at === "loose" && brick.where.clump === this.hand?.clump)) continue;
        this.strike(brick, blow, touched);
      }
      if (touched.size) this.settle(touched, () => ({
        lin: lin.clone().multiplyScalar(0.18).add(new Vector3(this.wobble(5), 2 + this.roll() * 5, this.wobble(5))),
        ang: new Vector3(this.wobble(9), this.wobble(9), this.wobble(9)),
      }));
    }
  }

  private wobble = (by: number) => (this.roll() - 0.5) * 2 * by;

  /** Shakes everything within reach off the plate, spreading out from one point. */
  /** Everything within `reach` of a spot comes down, or only what `which` picks out. */
  shake(from: Vector3, reach = Infinity, which: (b: Brick) => boolean = () => true) {
    this.release();
    this.epicentre.copy(from);
    this.quake = this.bricks.filter((b) => b.where.at === "set" && b.p.distanceTo(from) < reach && which(b))
      .map((brick) => ({ brick, at: this.time + brick.p.distanceTo(from) / 95 + this.roll() * 0.06 }))
      .sort((a, b) => a.at - b.at);
    this.crack = 0.62 * Math.min(1, CROWD / this.quake.length) ** 0.8;
  }

  /** A boot. Loosens the few bricks right in front of it and sends them the way it was going. */
  boot(from: Vector3, way: Vector3): boolean { return this.ram(from.clone().addScaledVector(way, 1.5), way, { blow: 105, reach: 1.9, most: 10, fling: 1 }); }

  /** Something runs into the bricks around a spot, heading this way. */
  ram(at: Vector3, way: Vector3, { blow, reach, most, fling }: { blow: number; reach: number; most: number; fling: number }): boolean {
    const toe = at.clone().setY(at.y + 1.1), touched = new Set<Brick>(), shoved = new Set<Clump>();
    const near = this.bricks.filter((b) => b.where.at !== "air" && Math.abs(b.p.x - toe.x) < 8 && Math.abs(b.p.z - toe.z) < 8)
      .map((b) => { const { w, d, h } = b.cell, off = new Vector3(Math.max(0, Math.abs(toe.x - b.p.x) - w / 2), Math.max(0, Math.abs(toe.y - b.p.y) - (h * PLATE) / 2), Math.max(0, Math.abs(toe.z - b.p.z) - d / 2)); return { b, far: off.length() }; })
      .filter(({ far }) => far < reach).sort((a, b) => a.far - b.far).slice(0, most);
    for (const { b } of near) {
      if (b.where.at === "set") this.strike(b, blow, touched);
      else if (b.where.at === "loose") shoved.add(b.where.clump);
    }
    for (const { body } of shoved) { const m = Math.min(body.mass(), 6); body.applyImpulse({ x: way.x * m * 34, y: m * 13, z: way.z * m * 34 }, true); body.applyTorqueImpulse({ x: this.wobble(m), y: this.wobble(m), z: this.wobble(m) }, true); }
    this.settle(touched, () => ({
      lin: way.clone().multiplyScalar((14 + this.roll() * 16) * fling).add(new Vector3(this.wobble(7), 7 + this.roll() * 10, this.wobble(7))),
      ang: new Vector3(this.wobble(12), this.wobble(12), this.wobble(12)),
    }));
    if (near[0]) this.sounds.knock(30, 12, toe.x);
    return near.length > 0;
  }

  /** Brushes loose bricks out of the way of something that can't stop for them. Nothing that is built feels it. */
  sweep(at: Vector3, way: Vector3, reach: number) {
    for (const { body } of this.clumps) {
      const t = body.translation(), dx = t.x - at.x, dz = t.z - at.z;
      if (Math.hypot(dx, t.y - at.y, dz) > reach) continue;
      const side = Math.sign(dx * way.z - dz * way.x) || 1, m = Math.min(body.mass(), 8);
      body.setLinvel({ x: way.z * side * 10 + way.x * 3, y: 8, z: -way.x * side * 10 + way.z * 3 }, true);
      body.applyTorqueImpulse({ x: this.wobble(m), y: this.wobble(m), z: this.wobble(m) }, true);
    }
  }

  private rumble() {
    const touched = new Set<Brick>();
    while (this.quake[0] && this.quake[0].at <= this.time) {
      const { brick } = this.quake.shift()!;
      if (brick.where.at !== "set") continue;
      if (this.roll() < 0.9) brick.plate = 0;
      for (const [n] of this.grips(brick)) if (this.roll() < this.crack) { this.part(brick, n); touched.add(n); }
      touched.add(brick);
    }
    if (touched.size) this.settle(touched, (at) => {
      const out = at.clone().sub(this.epicentre).setY(0).normalize();
      return {
        lin: out.multiplyScalar(5 + this.roll() * 9).add(new Vector3(this.wobble(4), 9 + this.roll() * 17, this.wobble(4))),
        ang: new Vector3(this.wobble(10), this.wobble(10), this.wobble(10)),
      };
    });
  }

  // ---- In the hand

  /** What comes away with a brick: everything that would have nothing else to hold on to. */
  lifted(brick: Brick): Set<Brick> {
    const group = new Set([brick]);
    const below = new Set(brick.under.keys());
    const seen = new Set([brick]);
    for (const [start] of this.grips(brick)) {
      if (seen.has(start)) continue;
      const side = new Set([start]), queue = [start];
      seen.add(start);
      for (let b = queue.pop(); b; b = queue.pop()) for (const [n] of this.grips(b)) if (!seen.has(n)) { seen.add(n); side.add(n); queue.push(n); }
      const stays = brick.where.at === "set" ? [...side].some((b) => b.plate) : [...side].some((b) => below.has(b));
      if (!stays) for (const b of side) group.add(b);
    }
    return group;
  }

  /** Studs that have to give before a brick comes away. */
  hold(brick: Brick, group: ReadonlySet<Brick>): number {
    return brick.plate + this.grips(brick).reduce((n, [other, studs]) => n + (group.has(other) ? 0 : studs), 0);
  }

  grab(brick: Brick): Hand | null {
    if (brick.where.at === "air") return null;
    const group = this.lifted(brick);
    const studs = this.hold(brick, group);
    const rest = new Set<Brick>();
    for (const b of group) { b.plate = 0; for (const [n] of this.grips(b)) if (!group.has(n)) { this.part(b, n); rest.add(n); } }
    const clump = brick.where.at === "loose" && group.size === brick.where.clump.bricks.size ? brick.where.clump : this.breakAway(group);
    this.settle(rest);
    clump.body.setGravityScale(0, true);
    for (const b of clump.bricks) if (b.where.at === "loose") b.where.collider.setCollisionGroups(MEETS.hand);
    const q = clump.body.rotation() as Quaternion;
    const closest = [0, 1, 2, 3].map((turn) => ({ turn, near: Math.abs(yaw(turn).dot(new Quaternion().copy(q))) })).sort((a, b) => b.near - a.near)[0]!;
    this.hand = { clump, brick, turn: closest.turn, target: brick.p.clone() };
    if (studs) this.sounds.pop(studs, brick.p.x);
    return this.hand;
  }

  /** Lets go. With a speed it is a throw. */
  release(speed?: Vector3) {
    const { hand } = this;
    if (!hand) return;
    this.hand = null;
    hand.clump.body.setGravityScale(1, true);
    hand.clump.body.enableCcd(true);
    for (const b of hand.clump.bricks) if (b.where.at === "loose") b.where.collider.setCollisionGroups(MEETS.loose);
    if (speed) {
      hand.clump.body.setLinvel(speed, true);
      hand.clump.body.setAngvel({ x: speed.z * 0.12, y: this.wobble(4), z: -speed.x * 0.12 }, true);
    }
  }

  /** The cells a held clump would land on if the brick in the fingers went to x, z, looking up from y for a gap that grips. */
  findSpot(hand: Hand, x: number, y: number, z: number): Spot | null {
    const { w, d } = this.town;
    if (x < -2 || z < -2 || x > w + 2 || z > d + 2) return null;
    const centre = middle(hand.brick.cell), spin = yaw(hand.turn);
    const turned = [...hand.clump.bricks].map((brick) => {
      const c = brick.cell, odd = hand.turn % 2 === 1;
      const at = middle(c).sub(centre).applyQuaternion(spin);
      const [cw, cd] = odd ? [c.d, c.w] : [c.w, c.d];
      return { brick, cell: { ...c, w: cw, d: cd, turn: ((c.turn + hand.turn) % 4) as Turn, y: c.y - hand.brick.cell.y }, x: at.x - cw / 2, z: at.z - cd / 2 };
    });
    const mine = turned.find((t) => t.brick === hand.brick)!;
    const left = Math.min(...turned.map((t) => t.x)), right = Math.max(...turned.map((t) => t.x + t.cell.w));
    const back = Math.min(...turned.map((t) => t.z)), front = Math.max(...turned.map((t) => t.z + t.cell.d));
    if (right - left > w || front - back > d) return null;
    const snap = (want: number, corner: number, lo: number, hi: number, size: number) => {
      const at = Math.round(want + corner) - corner;
      return Math.round(Math.min(Math.max(at + lo, 0), size - (hi - lo)) - lo + corner) - corner;
    };
    const cx = snap(x, mine.x, left, right, w), cz = snap(z, mine.z, back, front, d);
    const sunk = Math.min(...turned.map((t) => t.cell.y));
    const at = (level: number) => turned.map((t) => ({ brick: t.brick, cell: { ...t.cell, x: Math.round(cx + t.x), z: Math.round(cz + t.z), y: t.cell.y - sunk + level } }));
    const blocked = (level: number) => level < 0 || at(level).some(({ cell }) => this.stands(cell).buried || this.cells(cell).some((k) => this.taken.has(k)));
    const grips = (level: number) => at(level).some(({ cell }) => this.stands(cell).studs > 0 ||
      [...this.neighbours(cell, cell.y - 1)].some((b) => studsBetween(b.cell, cell)) || [...this.neighbours(cell, cell.y + cell.h)].some((b) => studsBetween(cell, b.cell)));
    let level = Math.max(0, Math.round(y / PLATE));
    while (blocked(level) && level < 400) level++;
    while (!grips(level)) { if (blocked(level - 1)) return null; level--; }
    return { cells: new Map(at(level).map(({ brick, cell }) => [brick, cell])) };
  }

  /** Presses the held clump down onto a spot. */
  press(spot: Spot) {
    this.hand = null;
    this.take(spot.cells.keys());
    let left = spot.cells.size, grip = 0;
    for (const [brick, cell] of spot.cells) this.fly(brick, middle(cell), yaw(cell.turn), { length: 0.085 }, () => {
      grip += this.seat(brick, cell);
      if (--left === 0) this.sounds.snap(grip, brick.p.x);
    });
  }

  // ---- Being flown by the page

  private fly(brick: Brick, p1: Vector3, q1: Quaternion, { length, delay = 0, lift = 0 }: { length: number; delay?: number; lift?: number }, land: () => void) {
    this.flights.set(brick, { brick, p0: brick.p.clone(), q0: brick.q.clone(), p1, q1, start: this.time + delay, length, lift, land });
  }

  /** Builds back whatever is out of place, from the bottom up. With `from` it starts there instead of where each brick lies. */
  build(which: (b: Brick) => boolean, seconds: number, from?: (b: Brick) => Vector3): number {
    this.release();
    this.quake = this.quake.filter(({ brick }) => !which(brick));
    const wanted = this.bricks.filter((b) => which(b) && (b.where.at === "air" ? !this.flights.has(b) : from || !this.isHome(b)));
    this.take(wanted);
    // Taking some away can bring down others that were fine a moment ago, so go round until nothing more falls.
    for (let fell = wanted; fell.length;) {
      const got = new Set(wanted);
      fell = this.bricks.filter((b) => which(b) && !got.has(b) && b.where.at === "loose" && !this.isHome(b));
      this.take(fell);
      wanted.push(...fell);
    }
    const squatters = new Set<Brick>();
    for (const b of wanted) if ("cell" in b.home) for (const k of this.cells(b.home.cell)) { const other = this.taken.get(k); if (other) squatters.add(other); }
    for (const b of squatters) { b.plate = 0; for (const [n] of this.grips(b)) { this.part(b, n); squatters.add(n); } }
    this.settle(squatters, () => ({ lin: new Vector3(this.wobble(12), 18, this.wobble(12)), ang: new Vector3(this.wobble(6), 0, this.wobble(6)) }));

    const level = (b: Brick) => "cell" in b.home ? b.home.cell.y : 999;
    wanted.sort((a, b) => level(a) - level(b) || a.id - b.id);
    wanted.forEach((brick, i) => {
      if (from) { brick.p.copy(from(brick)); brick.q.identity(); brick.moved = true; }
      const delay = (i / wanted.length) * seconds + this.roll() * 0.05;
      const { home } = brick;
      if ("cell" in home) this.fly(brick, middle(home.cell), yaw(home.cell.turn), { length: (from ? 0.6 : 0.42) + this.roll() * 0.12, delay, lift: from ? 0 : 5 }, () => {
        const grip = this.seat(brick, home.cell);
        if (i % 3 === 0) this.sounds.snap(grip, brick.p.x);
      });
      else this.fly(brick, home.drop.clone(), yaw(this.roll() * 4), { length: 0.4, delay, lift: 4 }, () => this.letFall(brick));
    });
    return wanted.length;
  }

  private letFall(brick: Brick) { this.toss(brick, new Vector3(this.wobble(4), -4, this.wobble(2)), new Vector3(this.wobble(5), this.wobble(5), this.wobble(5))); }

  /** For this many seconds things can bump into the town without breaking it. */
  calm(seconds: number) { this.calmUntil = this.time + seconds; }

  /** Lets go of a brick that was in the air, from where it is drawn. */
  toss(brick: Brick, lin: Vector3, ang: Vector3) {
    const p = brick.p.clone(), q = brick.q.clone();
    const clump = this.breakAway(new Set([brick]), () => ({ lin, ang }));
    clump.body.setTranslation(p, true);
    clump.body.setRotation(q, true);
    clump.lastP.copy(p);
    clump.lastQ.copy(q);
  }

  /** Jumps every flight to its end. */
  hurry() { for (const f of this.flights.values()) f.start = this.time - f.length - STEP; }

  // ---- Time

  private steer({ clump, brick, turn, target }: Hand) {
    const want = yaw(turn);
    const p = target.clone().sub(middle(brick.cell).sub(clump.pivot).applyQuaternion(want));
    clump.body.setLinvel(p.sub(clump.body.translation() as Vector3).multiplyScalar(20).clampLength(0, 170), true);
    const off = want.multiply(new Quaternion().copy(clump.body.rotation() as Quaternion).invert());
    if (off.w < 0) off.set(-off.x, -off.y, -off.z, -off.w);
    const sin = Math.hypot(off.x, off.y, off.z);
    const spin = sin < 1e-4 ? 0 : (2 * Math.atan2(sin, off.w) * 16) / sin;
    clump.body.setAngvel({ x: off.x * spin, y: off.y * spin, z: off.z * spin }, true);
  }

  private step() {
    this.tumbling = 0;
    for (const c of this.clumps) {
      if (c.body.isSleeping()) continue;
      this.tumbling++;
      c.lin.copy(c.body.linvel() as Vector3); c.ang.copy(c.body.angvel() as Vector3);
      c.lastP.copy(c.body.translation() as Vector3); c.lastQ.copy(c.body.rotation() as Quaternion);
    }
    if (this.hand) this.steer(this.hand);
    if (this.quake.length) this.rumble();
    this.onStep?.(STEP);
    this.physics.step(this.events);
    this.stale = false;
    this.handleHits();
    for (const c of this.clumps) {
      const t = c.body.translation();
      if (t.y < -30 || Math.abs(t.x - this.town.w / 2) > 380 || Math.abs(t.z - this.town.d / 2) > 380) { c.body.setTranslation({ x: this.town.start.x, y: 30, z: this.town.start.z + 9 }, true); c.body.setLinvel({ x: 0, y: 0, z: 0 }, true); }
    }
  }

  get awake() {
    if (this.onStep || this.stale || this.hand || this.quake.length || this.flights.size) return true;
    for (const c of this.clumps) if (!c.body.isSleeping()) return true;
    return false;
  }

  /** Moves everything on by this many seconds. Says whether anything changed. */
  update(seconds: number): boolean {
    if (!this.awake) return false;
    this.time += seconds;
    this.spare = Math.min(this.spare + seconds, STEP * 3);
    while (this.spare >= STEP) { this.step(); this.spare -= STEP; }
    const blend = this.blend = this.spare / STEP;

    const p = new Vector3(), q = new Quaternion();
    for (const c of this.clumps) {
      if (c.body.isSleeping()) continue;
      p.lerpVectors(c.lastP, c.body.translation() as Vector3, blend);
      q.slerpQuaternions(c.lastQ, new Quaternion().copy(c.body.rotation() as Quaternion), blend);
      for (const b of c.bricks) {
        b.p.copy(middle(b.cell)).sub(c.pivot).applyQuaternion(q).add(p);
        b.q.copy(q).multiply(yaw(b.cell.turn));
        b.moved = true;
      }
    }

    const landed: Flight[] = [];
    for (const f of this.flights.values()) {
      const t = Math.min(1, (this.time - f.start) / f.length);
      if (t < 0) continue;
      // Over first, then straight down, the way a hand places a brick.
      const across = f.lift ? outCubic(Math.min(1, t / 0.7)) : t;
      f.brick.p.lerpVectors(f.p0, f.p1, across);
      if (f.lift) {
        const over = Math.max(f.p0.y, f.p1.y) + f.lift;
        f.brick.p.y = t < 0.55 ? f.p0.y + (over - f.p0.y) * outCubic(t / 0.55) : over + (f.p1.y - over) * ((t - 0.55) / 0.45) ** 2;
      } else if (f.length > 0.2) f.brick.p.y = f.p0.y + (f.p1.y - f.p0.y) * t ** 2;
      f.brick.q.slerpQuaternions(f.q0, f.q1, smooth(Math.min(1, t / 0.7)));
      f.brick.moved = true;
      if (t === 1) landed.push(f);
    }
    for (const f of landed) { this.flights.delete(f.brick); f.land(); }
    return true;
  }
}

/** Loose bricks from the bottom of the box, for the visitor to build with. */
export function spares({ x, z }: { x: number; z: number }, count: number): { cell: Part; drop: Vector3 }[] {
  const roll = dice(42);
  const sizes: [number, number, number][] = [[4, 2, 3], [4, 2, 3], [2, 2, 3], [3, 2, 3], [6, 2, 3], [4, 1, 3], [2, 1, 3], [4, 2, 1], [2, 2, 1], [8, 2, 3]];
  const colors: Part["color"][] = ["red", "yellow", "blue", "green", "white", "orange", "azure", "lime", "magenta", "black"];
  return Array.from({ length: count }, (_, i) => {
    const [w, d, h] = sizes[Math.floor(roll() * sizes.length)]!;
    // Two heaps on the sand, clear of the flags, lamps and benches.
    const drop = new Vector3(x + (i % 2 ? 11 : -11) + (roll() - 0.5) * 7, 5 + (i % 6) * 1.3, z + 8 + (roll() - 0.5) * 3);
    return { cell: { kind: i % 9 === 8 ? "slope" : "brick", color: colors[i % colors.length]!, x: 0, y: 0, z: 0, w: i % 9 === 8 ? 2 : w, d: 2 > d ? d : 2, h: i % 9 === 8 ? BRICK : h, turn: 0 }, drop };
  });
}
