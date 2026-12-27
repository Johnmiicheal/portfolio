import RAPIER, { type Collider, type KinematicCharacterController, type RigidBody } from "@dimforge/rapier3d-simd";
import { type BufferGeometry, Color, CylinderGeometry, Group, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3 } from "three";
import { HALF, trackAt } from "./circuit";
import type { Ground } from "./ground";
import { letters } from "./letters";
import { box, melt, tinted } from "./mould";
import { PLATE } from "./parts";
import { studGeometry } from "./shapes";
import { softBox } from "./soft";
import { MEETS, type World } from "./world";

// ---- How it drives

/** Speeds in studs a second. */
const TOP = 66, GRASS = 27, BACK = 15, PUSH = 46, BRAKE = 88;
/** From the middle to each axle. */
const NOSE = 2.9, TAIL = 2.8, AXLE = NOSE + TAIL, ROUND = 2.1, FALL = 62, LIFT = 1.3;

type Land = { w: number; d: number; ground: Pick<Ground, "level"> };

type Axle = { at: Vector3; rising: number; body: RigidBody; collider: Collider };
export type Pedals = { gas: number; steer: number; slide: boolean };

/**
 * The car you drive. It is held up at both ends, and each end finds its own way round whatever it meets, so running into
 * something with the nose swings the car round by itself.
 */
export class Car {
  readonly at = new Vector3();
  readonly was = new Vector3();
  /** Which way the nose points, 0 along +z. */
  facing = 0;
  wasFacing = 0;
  /** Nose up or down. */
  tilt = 0;
  readonly going = new Vector3();
  /** Along the nose, below 0 when backing up. */
  speed = 0;
  /** How hard it is sliding sideways. */
  slip = 0;
  steer = 0;
  offTrack = false;
  readonly pedals: Pedals = { gas: 0, steer: 0, slide: false };
  onHit: ((at: Vector3, way: Vector3, hard: number) => void) | null = null;
  private readonly ends: readonly [Axle, Axle];
  private readonly wheels: KinematicCharacterController;
  private near = 0;

  constructor(private readonly world: World, start: { x: number; z: number; facing: number }, private readonly land: Land) {
    const { physics } = world, end = (): Axle => {
      const body = physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
      return { at: new Vector3(), rising: 0, body, collider: physics.createCollider(RAPIER.ColliderDesc.cylinder(0.75, ROUND).setCollisionGroups(MEETS.person).setFriction(0), body) };
    };
    this.ends = [end(), end()];
    this.wheels = physics.createCharacterController(0.05);
    this.wheels.setApplyImpulsesToDynamicBodies(true);
    this.wheels.setCharacterMass(26);
    this.put(start);
  }

  put({ x, z, facing }: { x: number; z: number; facing: number }) {
    this.facing = this.wasFacing = facing;
    this.going.set(0, 0, 0); this.speed = this.slip = this.steer = this.tilt = 0;
    const sin = Math.sin(facing), cos = Math.cos(facing);
    this.ends.forEach((e, i) => { const off = i ? -TAIL : NOSE; e.at.set(x + sin * off, 0, z + cos * off); e.at.y = this.floor(e.at); e.rising = 0; this.place(e); });
    this.settle();
    this.was.copy(this.at);
    this.near = trackAt({ x, z }).along;
  }
  private place({ body, at }: Axle) { body.setTranslation({ x: at.x, y: at.y + LIFT, z: at.z }, true); }
  private floor = ({ x, z }: { x: number; z: number }) => this.land.ground.level(Math.floor(x), Math.floor(z)) * PLATE + 0.1;
  /** Works out where the middle is from where the ends are. */
  private settle() {
    const [f, r] = this.ends;
    this.at.lerpVectors(r.at, f.at, TAIL / AXLE);
    this.tilt = Math.asin(Math.max(-0.5, Math.min(0.5, (f.at.y - r.at.y) / AXLE)));
  }

  step(seconds: number, driven: boolean) {
    this.was.copy(this.at); this.wasFacing = this.facing;
    const { pedals, going, ends } = this, gas = driven ? pedals.gas : 0, slide = driven && pedals.slide;
    const track = trackAt(this.at, this.near);
    this.near = track.along; this.far = track.far; this.offTrack = track.far > HALF + 0.5;

    const nose = new Vector3(Math.sin(this.facing), 0, Math.cos(this.facing)), side = new Vector3(nose.z, 0, -nose.x);
    let ahead = going.dot(nose), across = going.dot(side);
    const top = this.offTrack ? GRASS : TOP;
    if (gas > 0) ahead += (ahead < 0 ? BRAKE : (this.offTrack ? 24 : PUSH) * Math.max(0, 1 - ahead / top)) * seconds;
    else if (gas < 0) ahead = ahead > 1 ? ahead - BRAKE * seconds : Math.max(-BACK, ahead - 24 * seconds);
    else ahead *= Math.exp(-(driven ? 0.45 : 2.4) * seconds);
    if (Math.abs(ahead) > top) ahead -= (ahead - Math.sign(ahead) * top) * 2.4 * seconds;
    if (slide) ahead *= Math.exp(-0.75 * seconds);
    across *= Math.exp(-(slide ? 1.9 : this.offTrack ? 4.2 : 8.5) * seconds);
    this.slip = Math.abs(across);
    going.copy(nose).multiplyScalar(ahead).addScaledVector(side, across);

    this.steer += ((driven ? pedals.steer : 0) - this.steer) * (1 - Math.exp(-9 * seconds));
    const quick = Math.min(1, Math.abs(ahead) / 13);
    this.facing += this.steer * 2.75 * quick * Math.sign(ahead || 1) * (1 - 0.46 * Math.min(1, Math.abs(ahead) / TOP)) * (slide ? 1.5 : 1) * seconds;

    // Where each end would like to be, and where it is let.
    const sin = Math.sin(this.facing), cos = Math.cos(this.facing), mx = this.at.x + going.x * seconds, mz = this.at.z + going.z * seconds;
    let lost = 0;
    ends.forEach((e, i) => {
      const off = i ? -TAIL : NOSE, dx = mx + sin * off - e.at.x, dz = mz + cos * off - e.at.z;
      // Only bricks can stop it. The land is read off the map: a flat bottom would catch on every seam in it.
      this.wheels.computeColliderMovement(e.collider, { x: dx, y: 0, z: dz }, undefined, MEETS.person, (c) => this.world.brickOf(c) !== undefined);
      const moved = this.wheels.computedMovement();
      lost = Math.max(lost, Math.hypot(dx - moved.x, dz - moved.z) / seconds);
      e.at.x = Math.max(3, Math.min(this.land.w - 3, e.at.x + moved.x)); e.at.z = Math.max(3, Math.min(this.land.d - 3, e.at.z + moved.z));
      const floor = this.floor(e.at);
      e.rising -= FALL * seconds;
      if (e.at.y + e.rising * seconds > floor) e.at.y += e.rising * seconds; else { e.at.y += (floor - e.at.y) * Math.min(1, 20 * seconds); e.rising = 0; }
    });
    // The two ends stay as far apart as they are.
    const [f, r] = ends, long = Math.hypot(f.at.x - r.at.x, f.at.z - r.at.z) || 1, cx = r.at.x + ((f.at.x - r.at.x) * TAIL) / AXLE, cz = r.at.z + ((f.at.z - r.at.z) * TAIL) / AXLE, ux = (f.at.x - r.at.x) / long, uz = (f.at.z - r.at.z) / long;
    f.at.x = cx + ux * NOSE; f.at.z = cz + uz * NOSE; r.at.x = cx - ux * TAIL; r.at.z = cz - uz * TAIL;
    this.facing = Math.atan2(ux, uz) + Math.round((this.facing - Math.atan2(ux, uz)) / (Math.PI * 2)) * Math.PI * 2;
    ends.forEach((e) => e.body.setNextKinematicTranslation({ x: e.at.x, y: e.at.y + LIFT, z: e.at.z }));
    this.settle();

    if (lost > 5) {
      const way = going.clone().setY(0).normalize();
      if (lost > 13) this.onHit?.(new Vector3(this.at.x + way.x * 4.2, this.at.y, this.at.z + way.z * 4.2), way, lost);
      going.set((this.at.x - this.was.x) / seconds, 0, (this.at.z - this.was.z) / seconds).multiplyScalar(0.72).addScaledVector(way, -Math.min(5, lost * 0.12));
    }
    this.speed = going.x * Math.sin(this.facing) + going.z * Math.cos(this.facing);
  }

  /** Moved aside by somebody else's bumper. */
  nudge(x: number, z: number) { for (const e of this.ends) { e.at.x += x; e.at.z += z; } this.settle(); }
  /** How far off the middle of the track. */
  far = 0;
}

// ---- How it looks

export type Livery = { body: string; second: string; wing: string; helmet: string | null; name: string };
const TYRE = "#16181c", DARK = "#24282e", RIM = "#d8dcdf";
const studs = (xs: readonly number[], zs: readonly number[], y: number) => xs.flatMap((x) => zs.map((z) => studGeometry(true).translate(x, y, z)));
type Made = readonly (readonly [color: string, shapes: readonly BufferGeometry[]])[];

/** One lump of the car that can come off, and where it belongs. */
type Lump = { group: Group; on: Group; place: Vector3; half: readonly [number, number, number]; body: RigidBody | null; from: { p: Vector3; q: Quaternion } };

/**
 * A single-seater, eleven studs long. Its nose points along +z, and the seat is empty unless there is a helmet to fill it.
 * It is put together from lumps, so it can fall apart and be put together again.
 */
export class CarModel {
  readonly root = new Group();
  private readonly shell = new Group();
  private readonly lumps: Lump[] = [];
  private readonly spin: Group[] = [];
  private readonly front: Group[] = [];
  private rolled = 0;
  private lean = 0;
  private squat = 0;

  constructor({ body, second, wing, helmet, name }: Livery, font: string) {
    this.root.add(this.shell);
    const lump = (at: readonly [number, number, number], half: Lump["half"], made: Made, ...more: Mesh[]) => {
      const group = new Group(), place = new Vector3(...at);
      group.add(tinted(made.map(([c, parts]) => [c, parts.map((g) => g.translate(-at[0], -at[1], -at[2]))] as const)));
      for (const mesh of more) { mesh.position.sub(place); group.add(mesh); }
      group.position.copy(place);
      this.shell.add(group);
      this.lumps.push({ group, on: this.shell, place, half, body: null, from: { p: new Vector3(), q: new Quaternion() } });
    };
    // Nose and front wing.
    lump([0, 0.95, 5], [2.7, 0.45, 1.8], [
      [body, [box(1.6, 0.8, 2.6, 0, 1.14, 4.3), box(1.15, 0.5, 1.1, 0, 0.94, 5.9), ...studs([-0.5, 0.5], [3.5, 4.5], 1.54)]],
      [wing, [box(5.4, 0.24, 1.25, 0, 0.56, 6.2), box(0.22, 0.8, 1.5, -2.72, 0.74, 6.1), box(0.22, 0.8, 1.5, 2.72, 0.74, 6.1), ...studs([-2, -1, 1, 2], [6.2], 0.68)]],
    ]);
    // The tub, the floor, and whoever sits in it.
    lump([0, 1.3, 0.6], [1.55, 0.8, 3.4], [
      [DARK, [box(3.1, 0.34, 8.4, 0, 0.62, 0.1), box(4.4, 0.18, 0.22, 0, 1.15, 3.4), box(4.4, 0.18, 0.22, 0, 1.3, -2.9), box(1.5, 0.24, 0.3, 0, 2.2, 2.35), ...(helmet ? [box(1.7, 1.3, 1, 0, 2, 0.1, 0.12), box(1.2, 0.34, 0.5, 0, 3.2, 0.78)] : [])]],
      [body, [box(2.7, 1.05, 2.3, 0, 1.28, 2.1), box(0.5, 1.35, 3, -1.2, 1.45, 0.1), box(0.5, 1.35, 3, 1.2, 1.45, 0.1)]],
      ...(helmet ? [[helmet, [new SphereGeometry(0.78, 16, 12).translate(0, 3.15, 0.2)]] as const] : []),
    ]);
    for (const x of [-1.85, 1.85]) lump([x, 1.2, -0.7], [0.57, 0.5, 1.85], [[second, [box(1.15, 0.95, 3.7, x, 1.2, -0.7), ...studs([x], [0.5, -0.5, -1.5], 1.67)]]]);
    // The engine, with its air scoop and fin.
    lump([0, 1.9, -2.7], [0.8, 0.95, 1.7], [
      [body, [box(1.7, 1.7, 1.5, 0, 1.85, -1.8), box(1.4, 1.15, 2.4, 0, 1.6, -3.4), ...studs([-0.4, 0.4], [-2.8, -3.7], 2.17)]],
      [second, [box(1.1, 1, 1.1, 0, 3, -1.7), box(0.2, 1, 2.1, 0, 2.6, -3.2)]],
    ]);
    // The rear wing, with the name on the back of it, where whoever is behind can read it.
    const words = new Mesh(letters({ text: name }, 4.4, 0.95, font), new MeshStandardMaterial({ color: "#f6f6f2", roughness: 0.3 }));
    words.rotation.y = Math.PI; words.position.set(0, 2.95, -5.31);
    const light = new Mesh(softBox(0.6, 0.34, 0.14, 0.04), new MeshStandardMaterial({ color: "#ff3b30", emissive: new Color("#ff2a1a"), emissiveIntensity: 1.1 }));
    light.position.set(0, 1.5, -4.68);
    lump([0, 2.9, -4.8], [2.4, 0.8, 0.75], [
      [DARK, [box(0.24, 1.3, 0.5, -0.6, 2.3, -4.3), box(0.24, 1.3, 0.5, 0.6, 2.3, -4.3)]],
      [wing, [box(4.7, 0.26, 1.3, 0, 3.55, -4.8), box(0.22, 1.7, 1.6, -2.4, 2.95, -4.8), box(0.22, 1.7, 1.6, 2.4, 2.95, -4.8), box(4.6, 1, 0.22, 0, 2.95, -5.2), ...studs([-1.5, -0.5, 0.5, 1.5], [-4.8], 3.68)]],
    ], words, light);
    for (const [x, z, r, w] of [[-2.35, 3.4, 1.06, 1], [2.35, 3.4, 1.06, 1], [-2.3, -2.9, 1.22, 1.35], [2.3, -2.9, 1.22, 1.35]] as const) {
      const turn = new Group(), roll = new Group(), out = Math.sign(x);
      const drum = (radius: number, wide: number, at: number) => new CylinderGeometry(radius, radius, wide, 20).rotateZ(Math.PI / 2).translate(at, 0, 0);
      roll.add(tinted([[TYRE, [drum(r, w, 0)]], [wing, [drum(r * 0.74, 0.05, out * (w / 2 + 0.01))]], [RIM, [drum(r * 0.56, 0.08, out * (w / 2 + 0.02)), box(0.1, r * 1.02, 0.26, out * (w / 2 + 0.06), 0, 0, 0.02), box(0.1, 0.26, r * 1.02, out * (w / 2 + 0.06), 0, 0, 0.02)]]]));
      turn.position.set(x, r, z);
      turn.add(roll);
      this.root.add(turn);
      this.lumps.push({ group: turn, on: this.root, place: turn.position.clone(), half: [w / 2, r * 0.9, r * 0.9], body: null, from: { p: new Vector3(), q: new Quaternion() } });
      this.spin.push(roll);
      if (z > 0) this.front.push(turn);
    }
  }

  /** Comes apart where it is, still going the way it was going. */
  shatter({ physics }: World, into: Group, going: Vector3) {
    this.root.updateMatrixWorld(true);
    const middle = this.root.getWorldPosition(new Vector3()).add(new Vector3(0, 0.6, 0)), any = (by: number) => (Math.random() - 0.5) * 2 * by;
    for (const l of this.lumps) {
      l.group.getWorldPosition(l.from.p); l.group.getWorldQuaternion(l.from.q);
      into.add(l.group);
      l.group.position.copy(l.from.p); l.group.quaternion.copy(l.from.q);
      const out = l.from.p.clone().sub(middle).setY(0).normalize().multiplyScalar(9 + Math.random() * 9), v = going.clone().multiplyScalar(0.55).add(out);
      l.body = physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(l.from.p.x, l.from.p.y + 0.3, l.from.p.z).setRotation(l.from.q).setLinvel(v.x, 15 + Math.random() * 17, v.z).setAngvel({ x: any(11), y: any(9), z: any(11) }).setLinearDamping(0.25).setAngularDamping(0.6));
      physics.createCollider(RAPIER.ColliderDesc.cuboid(...l.half).setCollisionGroups(MEETS.loose).setFriction(0.8).setRestitution(0.25).setDensity(0.6), l.body);
    }
  }
  /** Follows the lumps while they tumble. */
  tumble() { for (const { body, group } of this.lumps) if (body) { group.position.copy(body.translation() as Vector3); group.quaternion.copy(body.rotation() as Quaternion); } }
  /** From 0, lying about, to 1, whole again wherever the car now stands. */
  mend({ physics }: World, t: number) {
    this.root.updateMatrixWorld(true);
    const p = new Vector3(), q = new Quaternion(), s = new Vector3();
    this.lumps.forEach((l, i) => {
      if (l.body) { l.from.p.copy(l.group.position); l.from.q.copy(l.group.quaternion); physics.removeRigidBody(l.body); l.body = null; }
      if (t >= 1) { l.on.add(l.group); l.group.position.copy(l.place); l.group.quaternion.identity(); return; }
      const k = Math.max(0, Math.min(1, t * 1.7 - (i / this.lumps.length) * 0.7)), ease = k * k * (3 - 2 * k);
      l.on.matrixWorld.decompose(p, q, s);
      p.copy(l.place).applyMatrix4(l.on.matrixWorld);
      l.group.position.lerpVectors(l.from.p, p, ease);
      l.group.position.y += Math.sin(Math.PI * ease) * 5;
      l.group.quaternion.slerpQuaternions(l.from.q, q, ease);
    });
  }

  /** Somebody to sit in it. */
  seat(who: Group) { this.shell.add(who); }

  pose(seconds: number, at: { x: number; y: number; z: number; facing: number; tilt?: number }, speed: number, steer: number, push = 0) {
    this.root.position.set(at.x, at.y, at.z);
    this.root.rotation.set(-(at.tilt ?? 0), at.facing, 0, "YXZ");
    this.rolled += (speed * seconds) / 1.1;
    for (const w of this.spin) w.rotation.x = this.rolled;
    for (const f of this.front) f.rotation.y = steer * 0.42;
    this.lean += (steer * Math.min(1, Math.abs(speed) / 40) * 0.055 - this.lean) * (1 - Math.exp(-8 * seconds));
    this.squat += (push * 0.022 - this.squat) * (1 - Math.exp(-7 * seconds));
    this.shell.rotation.set(-this.squat, 0, this.lean);
  }

  dispose() { melt(this.root); }
}
