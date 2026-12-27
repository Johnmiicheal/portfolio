import RAPIER, { type RigidBody } from "@dimforge/rapier3d-simd";
import { Color, DynamicDrawUsage, ExtrudeGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Shape, Vector2, Vector3 } from "three";
import { box, melt, mould, tinted } from "./mould";
import { COLORS, type Color as Paint, letterOf, type Part } from "./parts";
import { Sculpture } from "./sculpt";
import { piecesOf } from "./shapes";
import type { Berth, Spot } from "./town";
import { MEETS, type World } from "./world";

/** Speeds in studs a second. */
const TOP = 27, BACK = 8, PUSH = 15;
/** Where it can touch things, as how far to the right and how far to the front. */
const HULL = [[0, 7], [1.7, 5], [-1.7, 5], [2.8, 1.5], [-2.8, 1.5], [2.8, -3], [-2.8, -3], [2.2, -6.4], [-2.2, -6.4], [0, -6.6]] as const;
const turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** A boat on the water. It carries on for a while when you let go, and slides when you turn, the way boats do. */
export class Boat {
  readonly at = new Vector3();
  readonly was = new Vector3();
  facing: number;
  wasFacing: number;
  readonly going = new Vector3();
  /** Along the nose, below 0 going backwards. */
  speed = 0;
  steer = 0;
  readonly pedals = { gas: 0, steer: 0 };
  onHit: ((hard: number) => void) | null = null;

  constructor(readonly berth: Berth, private readonly water: (x: number, z: number) => boolean) {
    this.at.set(berth.x, 0, berth.z); this.was.copy(this.at);
    this.facing = this.wasFacing = berth.facing;
  }

  step(seconds: number, crewed: boolean) {
    this.was.copy(this.at); this.wasFacing = this.facing;
    const { going, pedals, at } = this, gas = crewed ? pedals.gas : 0, nose = new Vector3(Math.sin(this.facing), 0, Math.cos(this.facing)), side = new Vector3(nose.z, 0, -nose.x);
    let ahead = going.dot(nose), across = going.dot(side);
    if (gas > 0) ahead += PUSH * Math.max(0, 1 - ahead / TOP) * seconds;
    else if (gas < 0) ahead = Math.max(-BACK, ahead - PUSH * (ahead > 0 ? 1.3 : 0.6) * seconds);
    ahead *= Math.exp(-(gas > 0 ? 0.05 : crewed ? 0.42 : 1.2) * seconds);
    across *= Math.exp(-1.7 * seconds);
    going.copy(nose).multiplyScalar(ahead).addScaledVector(side, across);
    this.steer += ((crewed ? pedals.steer : 0) - this.steer) * (1 - Math.exp(-4 * seconds));
    this.facing += this.steer * 1.35 * Math.max(-1, Math.min(1, ahead / 9)) * seconds;
    at.addScaledVector(going, seconds);

    // Off whatever it ran up against, a bit at a time, and round it if it was hit at one end.
    let hard = 0;
    for (let i = 0; i < 6; i++) {
      const sin = Math.sin(this.facing), cos = Math.cos(this.facing), push = new Vector3();
      let spin = 0, touching = 0;
      for (const [right, front] of HULL) {
        const x = cos * right + sin * front, z = -sin * right + cos * front;
        if (this.water(at.x + x, at.z + z)) continue;
        const long = Math.hypot(x, z);
        push.x -= x / long; push.z -= z / long; touching++;
        spin += Math.sign(right * front || 0) * 0.012;
      }
      if (!touching) break;
      push.normalize();
      at.addScaledVector(push, 0.28);
      this.facing -= spin;
      const into = going.dot(push);
      if (into < 0) { hard = Math.max(hard, -into); going.addScaledVector(push, -into * 1.25); }
    }
    if (hard > 5) this.onHit?.(hard);
    this.speed = going.x * Math.sin(this.facing) + going.z * Math.cos(this.facing);
  }

  /** Two hulls can't be in one place. */
  fend(other: Boat) {
    for (const a of [4, -3]) for (const b of [4, -3]) {
      const dx = this.at.x + Math.sin(this.facing) * a - other.at.x - Math.sin(other.facing) * b, dz = this.at.z + Math.cos(this.facing) * a - other.at.z - Math.cos(other.facing) * b, far = Math.hypot(dx, dz) || 0.01, deep = 5.6 - far;
      if (deep <= 0) continue;
      const x = dx / far, z = dz / far, closing = (this.going.x - other.going.x) * x + (this.going.z - other.going.z) * z;
      for (const [who, by] of [[this, 0.5], [other, -0.5]] as const) { who.at.x += x * deep * by; who.at.z += z * deep * by; if (closing < 0) { who.going.x -= x * closing * by * 1.3; who.going.z -= z * closing * by * 1.3; } }
      if (closing < -5) this.onHit?.(-closing);
    }
  }
}

/** Its nose is to the right, the way rows of bricks run. */
export function hullParts(hull: Paint): Part[] {
  const h = letterOf(hull), s = new Sculpture(), shape = (c: string, tip: number) => [0, 2, 3, 3, 2, 0].map((x) => c.repeat(10 + tip + x));
  s.layer(0, shape(h, 0), { h: 2 }).layer(2, shape("w", 0).map((row, z) => z === 0 || z === 5 ? row : `ww${"n".repeat(row.length - 4)}ww`), { h: 1 });
  // The sides, then a bench across the back, and a mast to hold on to.
  s.layer(3, shape(h, 1).map((row, z, all) => { if (z === 0 || z === 5) return row.slice(0, 10); const long = all[z]!.length - 1; return h + ".".repeat(long - (z === 1 || z === 4 ? 3 : 2)) + h.repeat(z === 1 || z === 4 ? 2 : 1); }), { h: 2 });
  return s.put("brick", "nougat", [1, 3, 1], [2, 4, 2]).put("round", "white", [8, 3, 2], [2, 2, 3]).put("brick", "nougat", [4, 3, 1], [1, 4, 1]).parts;
}
/** Turned so the nose points along +z. */
function hullOf(hull: Paint): Group {
  const root = mould(hullParts(hull)), turn = new Group();
  root.position.set(-6.5, 0, -3);
  turn.rotation.y = -Math.PI / 2;
  turn.add(root);
  return turn;
}

const sailcloth = (points: readonly (readonly [number, number])[]) => new ExtrudeGeometry(new Shape(points.map(([x, y]) => new Vector2(x, y))), { depth: 0.14, bevelEnabled: false }).rotateY(-Math.PI / 2);

class Ship {
  readonly root = new Group();
  private readonly deck = new Group();
  private readonly boom = new Group();
  private readonly jib: Mesh;
  private time = Math.random() * 9;
  private heel = 0;
  constructor({ hull, sail }: Berth) {
    const stripe = COLORS[hull], cloth = COLORS[sail];
    this.root.add(this.deck);
    this.deck.add(hullOf(hull), tinted([["#f6f6f2", [box(0.34, 11.4, 0.34, 0, 7, 2.5, 0.1)]], [stripe, [box(0.1, 0.9, 1.7, 0, 12.2, 1.5, 0.03)]]]));
    // Swings out to whichever side the wind takes it. The far end points at the back.
    this.boom.add(tinted([["#cf8f5d", [box(0.26, 0.26, 6, 0, 0, -3, 0.08)]], [cloth, [sailcloth([[0.2, 0.3], [0.2, 9.2], [1.4, 7.4], [5.6, 0.3]]).rotateY(Math.PI).translate(-0.07, 0, 0)]], [stripe, [box(0.2, 0.9, 4.1, 0, 2.1, -2.3, 0.03)]]]));
    this.boom.position.set(0, 3.1, 2.4);
    this.jib = tinted([[cloth, [sailcloth([[0, 0.2], [0, 7.6], [3.7, 0]])]]]);
    this.jib.position.set(0.07, 2.4, 2.9);
    this.deck.add(this.boom, this.jib);
  }
  seat(who: Group) { this.deck.add(who); }
  pose(seconds: number, boat: Boat, blend: number) {
    const t = this.time += seconds, fast = Math.min(1, Math.abs(boat.speed) / TOP), facing = boat.wasFacing + turned(boat.facing - boat.wasFacing) * blend;
    this.heel += (boat.steer * fast * 0.16 - this.heel) * (1 - Math.exp(-3 * seconds));
    this.root.position.lerpVectors(boat.was, boat.at, blend);
    this.root.rotation.y = facing;
    this.deck.position.y = 0.16 + Math.sin(t * 1.3) * 0.09;
    this.deck.rotation.set(-fast * 0.05 + Math.sin(t * 1.1) * 0.018 * (1 + fast), 0, this.heel + Math.sin(t * 0.8) * 0.022);
    this.boom.rotation.y += (-boat.steer * 0.55 + Math.sin(t * 0.6) * 0.09 + 0.16 - this.boom.rotation.y) * (1 - Math.exp(-2.5 * seconds));
    this.jib.rotation.y = this.boom.rotation.y * 0.4;
  }
}

const FOAM = 220;
/** White studs that pop up on the water and sink again, behind boats and round anybody swimming. */
class Foam {
  readonly mesh = new InstancedMesh(piecesOf({ kind: "round", w: 1, d: 1, h: 1 }, { finish: "full", near: false })[0]!.g, new MeshStandardMaterial({ roughness: 0.35 }), FOAM);
  private readonly bits = Array.from({ length: FOAM }, () => ({ p: new Vector3(), v: new Vector3(), age: 9, life: 1, size: 1 }));
  private next = 0;
  constructor() {
    this.mesh.instanceMatrix.setUsage(DynamicDrawUsage); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true;
    this.bits.forEach((_, i) => { this.mesh.setMatrixAt(i, new Matrix4().makeScale(0, 0, 0)); this.mesh.setColorAt(i, new Color(i % 3 ? "#f6f6f2" : COLORS.sky)); });
  }
  add(x: number, z: number, vx: number, vz: number, size: number, life = 1.7) { Object.assign(this.bits[this.next = (this.next + 1) % FOAM]!, { age: 0, life, size }); this.bits[this.next]!.p.set(x, 0, z); this.bits[this.next]!.v.set(vx, 0, vz); }
  update(seconds: number) {
    const m = new Matrix4();
    this.bits.forEach((b, i) => {
      if (b.age > b.life + 0.1) return;
      b.age += seconds;
      b.p.addScaledVector(b.v, seconds); b.v.multiplyScalar(Math.exp(-1.6 * seconds));
      const t = Math.min(1, b.age / b.life), s = b.size * Math.min(1, t * 7) * (1 - t * t);
      this.mesh.setMatrixAt(i, m.makeScale(s, s, s).setPosition(b.p.x, 0.12 * s, b.p.z));
    });
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Every boat there is, and the water moving out of their way. */
export class Fleet {
  readonly root = new Group();
  readonly boats: readonly Boat[];
  private readonly ships: readonly Ship[];
  readonly foam = new Foam();
  private laid = 0;

  private readonly hulls: readonly RigidBody[];
  constructor(world: World, berths: readonly Berth[], water: (x: number, z: number) => boolean) {
    this.boats = berths.map((b) => new Boat(b, water));
    // So nobody swims through one.
    this.hulls = berths.map(() => { const body = world.physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased()); world.physics.createCollider(RAPIER.ColliderDesc.cuboid(2.8, 1.1, 6.4).setTranslation(0, 1, 0).setCollisionGroups(MEETS.set), body); return body; });
    this.ships = berths.map((b) => new Ship(b));
    this.root.add(this.foam.mesh, ...this.ships.map((s) => s.root));
  }

  /** The nearest boat you could climb into from here. */
  near({ x, z }: Spot, reach: number): Boat | null {
    // From anywhere along its side, not only from the middle.
    const along = ({ at, facing }: Boat) => { const sin = Math.sin(facing), cos = Math.cos(facing), on = Math.max(-6, Math.min(6, (x - at.x) * sin + (z - at.z) * cos)); return Math.hypot(at.x + sin * on - x, at.z + cos * on - z); };
    const [best] = this.boats.map((b) => ({ b, far: along(b) })).sort((a, b) => a.far - b.far);
    return best && best.far < reach ? best.b : null;
  }
  seat(who: Group, boat: Boat) { this.ships[this.boats.indexOf(boat)]!.seat(who); }

  step(seconds: number, sailing: Boat | null) {
    for (const b of this.boats) if (b === sailing || b.going.lengthSq() > 0.02 || b.was.distanceToSquared(b.at) > 0) b.step(seconds, b === sailing);
    this.boats.forEach((a, i) => this.boats.slice(i + 1).forEach((b) => { if (a.at.distanceToSquared(b.at) < 200) a.fend(b); }));
    this.boats.forEach(({ at, facing }, i) => { this.hulls[i]!.setNextKinematicTranslation(at); this.hulls[i]!.setNextKinematicRotation(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), facing)); });
  }
  update(seconds: number, blend: number, sailing: Boat | null) {
    this.boats.forEach((b, i) => this.ships[i]!.pose(seconds, b, blend));
    if (sailing) {
      const v = Math.abs(sailing.speed);
      this.laid += v * seconds;
      if (v > 3 && this.laid > 1.15) {
        this.laid = 0;
        const { at, facing } = sailing, sin = Math.sin(facing), cos = Math.cos(facing), any = () => (Math.random() - 0.5) * 1.2;
        for (const side of [-1, 1]) {
          this.foam.add(at.x + cos * side * 2.4 - sin * 6.4 + any(), at.z - sin * side * 2.4 - cos * 6.4 + any(), cos * side * 2.6, -sin * side * 2.6, 0.5 + v * 0.026);
          if (v > 11) this.foam.add(at.x + cos * side * 1.6 + sin * 6, at.z - sin * side * 1.6 + cos * 6, cos * side * 7, -sin * side * 7, 0.55, 0.9);
        }
      }
    }
    this.foam.update(seconds);
  }
  dispose() { melt(this.root); (this.foam.mesh.material as MeshStandardMaterial).dispose(); this.foam.mesh.dispose(); }
}
