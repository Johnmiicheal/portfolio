import RAPIER, { type RigidBody } from "@dimforge/rapier3d-simd";
import { Color, DynamicDrawUsage, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, SphereGeometry, Vector3 } from "three";
import { Car, CarModel, type Livery } from "./car";
import { GRID, HALF, LANE, LENGTH, placeAt, trackAt } from "./circuit";
import { PLATE } from "./parts";
import type { Spot, Town } from "./town";
import { type Driver, drive, gapTo, LONG, type Spotted } from "./traffic";
import { MEETS, type World } from "./world";

export const LAPS = 3;
/** On the road: the ground is three plates up. */
const ROAD_HIGH = 3 * PLATE + 0.1;
const LIGHTS = 5, BETWEEN = 0.5;
/** How long a wreck lies about, and how long it takes to go back together. */
const WRECK = 2, MEND = 0.8;
/** Past the kerb with all four wheels: this far for this long, or this far at all. */
const STRAY = { far: HALF + 1.3, long: 0.35, gone: HALF + 4.5 };
/** Harder than this and it comes apart on whatever it hit. */
const CRUNCH = 40;

const YOURS: Livery = { body: "#1f7f92", second: "#f6f6f2", wing: "#f4b52e", helmet: null, name: "JM" };
const RIVALS: readonly (Livery & { top: number; nerve: number })[] = [
  { body: "#c92a22", second: "#f6f6f2", wing: "#1d2126", helmet: "#f4b52e", name: "BRICK", top: 53, nerve: 62 },
  { body: "#f07a2b", second: "#1d2126", wing: "#2b6fd6", helmet: "#f6f6f2", name: "STUD", top: 50.5, nerve: 57 },
  { body: "#6b3fb0", second: "#b4d63a", wing: "#f6f6f2", helmet: "#e8418f", name: "PLATE", top: 48, nerve: 52 },
];
/** The others, on the grid. */
export const line = (): Driver[] => RIVALS.map(({ top, nerve }, i) => ({ top, nerve, along: GRID[i]!.along - LENGTH, right: GRID[i]!.right, speed: 0, want: 0, lane: GRID[i]!.right < 0 ? -1 : 1 }));

/** What the dashboard shows. Times are in seconds. */
export type Dash = {
  phase: "grid" | "lights" | "racing" | "done";
  /** How many red lights are on. */
  lights: number;
  speed: number; lap: number; time: number; last: number | null; best: number | null;
  /** Who is ahead of you, plus one. */
  place: number; cars: number;
  /** In pieces at the moment. */
  wrecked: boolean;
};

/** One of the other cars, wherever its driver has got to. */
class Rival {
  readonly at = new Vector3();
  facing = 0;
  private steer = 0;
  private readonly body: RigidBody;
  constructor(world: World, readonly model: CarModel) {
    this.body = world.physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    world.physics.createCollider(RAPIER.ColliderDesc.cuboid(2.6, 0.8, 5).setCollisionGroups(MEETS.person), this.body);
  }
  show(seconds: number, { along, right, speed, want }: Driver) {
    const p = placeAt(along, right);
    this.steer += (p.bend * 7 - this.steer) * (1 - Math.exp(-6 * seconds));
    this.at.set(p.x, ROAD_HIGH, p.z);
    this.facing = p.facing;
    this.body.setNextKinematicTranslation({ x: p.x, y: ROAD_HIGH + 0.95, z: p.z });
    this.body.setNextKinematicRotation(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), p.facing));
    this.model.pose(seconds, { x: p.x, y: ROAD_HIGH, z: p.z, facing: p.facing }, speed, this.steer, want > speed + 2 ? 1 : want < speed - 6 ? -2 : 0);
  }
}

const MARKS = 520;
/** Every car is two circles for bumping into, one over each axle. */
const BUMPER = 2.75, AXLES = [3, -3] as const;

/** The race: your car, three others, five lights, and somebody counting the laps. */
export class Race {
  readonly root = new Group();
  readonly car: Car;
  readonly model: CarModel;
  driven = false;
  phase: Dash["phase"] = "grid";
  private drivers = line();
  private readonly rivals: readonly Rival[];
  private clock = 0;
  private lit = 0;
  private hold = 0;
  private lapStart = 0;
  private lap = 0;
  private last: number | null = null;
  /** The next third of the lap to pass, so nobody gets one for driving back and forth over the line. */
  private next = 0;
  private near = 0;
  private along = 0;
  private place = RIVALS.length + 1;
  private strayed = 0;
  private wreck: { t: number; back: boolean } | null = null;
  private readonly bulbs: InstancedMesh;
  private readonly marks: InstancedMesh;
  private mark = 0;
  private laid = 0;
  onLight: ((n: number) => void) | null = null;
  onLap: ((time: number, record: boolean, finished: number | null) => void) | null = null;
  onBump: ((hard: number) => void) | null = null;
  /** The car has come apart, or is about to be whole again. */
  onWreck: ((at: Vector3, going: Vector3) => void) | null = null;
  onMend: (() => void) | null = null;

  constructor(private readonly world: World, town: Pick<Town, "w" | "d" | "ground">, font: string, public best: number | null) {
    this.car = new Car(world, this.box, town);
    this.model = new CarModel(YOURS, font);
    this.rivals = RIVALS.map((livery) => new Rival(world, new CarModel(livery, font)));
    this.bulbs = new InstancedMesh(new SphereGeometry(0.62, 14, 10), new MeshStandardMaterial({ roughness: 0.3 }), LIGHTS);
    for (let i = 0; i < LIGHTS; i++) this.bulbs.setMatrixAt(i, new Matrix4().makeTranslation(149.75, 30 * PLATE + 0.6, 125 + (i - 2) * 1.9));
    this.show(0);
    const ink = new MeshBasicMaterial({ color: "#0c0e12", transparent: true, opacity: 0.34, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    this.marks = new InstancedMesh(new PlaneGeometry(0.95, 1.5).rotateX(-Math.PI / 2), ink, MARKS);
    this.marks.instanceMatrix.setUsage(DynamicDrawUsage);
    this.marks.frustumCulled = false;
    for (let i = 0; i < MARKS; i++) this.marks.setMatrixAt(i, new Matrix4().makeScale(0, 0, 0));
    this.root.add(this.model.root, this.bulbs, this.marks, ...this.rivals.map((r) => r.model.root));
  }

  private get box() { const g = GRID.at(-1)!; return placeAt(g.along, g.right); }

  private show(n: number) {
    this.lit = n;
    for (let i = 0; i < LIGHTS; i++) this.bulbs.setColorAt(i, new Color(i < n ? "#ff2418" : "#3a0f0d"));
    if (this.bulbs.instanceColor) this.bulbs.instanceColor.needsUpdate = true;
  }

  /** Whole again, this instant. */
  fix() {
    if (!this.wreck) return;
    const { back } = this.wreck;
    this.model.mend(this.world, 1);
    this.wreck = null;
    if (!back) this.onMend?.();
  }

  /** Everybody back to their box, and in one piece. */
  line() {
    this.fix();
    this.car.put(this.box);
    this.drivers = line();
    this.phase = "grid"; this.lap = 0; this.last = null; this.next = 0; this.strayed = 0;
    this.near = this.along = GRID.at(-1)!.along - LENGTH;
  }

  drive(on: boolean) {
    this.driven = on;
    if (on && this.phase === "grid") { this.line(); this.phase = "lights"; this.clock = -0.7; this.hold = LIGHTS * BETWEEN + 0.5 + Math.random() * 0.9; }
  }

  /** Whether the pedals do anything. */
  get go() { return this.driven && !this.wreck && this.phase !== "lights" && this.phase !== "grid"; }
  get wrecked() { return !!this.wreck; }

  step(seconds: number) {
    if (this.wreck) return;
    const { car } = this;
    car.step(seconds, this.go);
    // Over the kerb on purpose is the end of the car, for a moment.
    this.strayed = this.go && car.far > STRAY.far ? this.strayed + seconds : 0;
    if (this.strayed > STRAY.long || (this.strayed && car.far > STRAY.gone)) this.shatter();
  }

  /** The car hit something this hard. Says whether that was the end of it. */
  crash(hard: number): boolean { if (!this.go || hard < CRUNCH) return false; this.shatter(); return true; }

  private shatter() {
    this.strayed = 0;
    this.wreck = { t: 0, back: false };
    this.model.shatter(this.world, this.root, this.car.going);
    this.onWreck?.(this.car.at, this.car.going);
  }

  private rebuild(seconds: number) {
    const { wreck, car } = this;
    if (!wreck) return;
    wreck.t += seconds;
    if (!wreck.back) {
      this.model.tumble();
      if (wreck.t < WRECK) return;
      // Back on the road where it left, in a lane nobody is about to come through.
      const { along } = trackAt(car.at, this.near), free = [-LANE, LANE].find((right) => !this.drivers.some((d) => { const gap = gapTo(along, d.along); return Math.abs(d.right - right) < 5 && gap > -34 && gap < LONG; }));
      if (free === undefined && wreck.t < WRECK + 2) return;
      car.put(placeAt(along, free ?? LANE));
      wreck.back = true; wreck.t = 0;
      this.onMend?.();
    }
    this.model.mend(this.world, wreck.t / MEND);
    if (wreck.t >= MEND) this.wreck = null;
  }

  /** Where you are on the track, for the others to look out for. Nothing if you are in pieces or on the grass. */
  private get you(): Spotted | null {
    const { car } = this;
    if (this.wreck || car.far > HALF + 2) return null;
    const p = placeAt(this.along), dx = car.at.x - p.x, dz = car.at.z - p.z;
    return { along: this.along, right: -dx * Math.cos(p.facing) + dz * Math.sin(p.facing), speed: Math.max(0, car.speed) };
  }

  update(seconds: number, blend: number, walker: Spot | null) {
    const { car } = this;
    this.clock += seconds;
    if (this.phase === "lights") {
      const on = Math.max(0, Math.min(LIGHTS, Math.floor(this.clock / BETWEEN) + 1));
      if (this.clock >= this.hold) { this.show(0); this.phase = "racing"; this.clock = 0; this.lapStart = 0; this.onLight?.(0); }
      else if (this.clock >= 0 && on !== this.lit) { this.show(on); this.onLight?.(on); }
    }

    // How far round you are, counted on from last time so laps add up.
    this.along += gapTo(this.near, trackAt(car.at, this.near).along);
    this.near = this.along;
    if (this.phase === "racing" || this.phase === "done") {
      const round = ((this.along % LENGTH) + LENGTH) % LENGTH, third = Math.floor((round / LENGTH) * 3);
      if (!this.lap && this.along >= 0) { this.lap = 1; this.next = 1; this.lapStart = this.clock; }
      if (this.lap && third === this.next && !car.offTrack) {
        this.next = (third + 1) % 3;
        if (!third) {
          const time = this.clock - this.lapStart, record = this.best === null || time < this.best;
          this.lapStart = this.clock; this.last = time; this.lap++;
          if (record) this.best = time;
          const finished = this.phase === "racing" && this.lap > LAPS;
          if (finished) this.phase = "done";
          this.onLap?.(time, record, finished ? this.place : null);
        }
      }
    }
    if (this.phase !== "done") this.place = 1 + this.drivers.filter((d) => d.along > this.along).length;

    const person = walker && trackAt(walker);
    drive(this.drivers, this.you, seconds, this.phase === "racing" || this.phase === "done", person && person.far < HALF + 1 ? person.along : null);
    this.rivals.forEach((r, i) => r.show(seconds, this.drivers[i]!));
    if (!this.wreck) this.bump();
    this.rebuild(seconds);

    const facing = car.wasFacing + (car.facing - car.wasFacing) * blend, seen = car.was.clone().lerp(car.at, blend);
    this.model.pose(seconds, { x: seen.x, y: seen.y, z: seen.z, facing, tilt: car.tilt }, car.speed, car.steer, this.go ? car.pedals.gas : 0);
    if (!this.wreck) this.skid(car);
  }

  /** Two cars can't be in one place. You are moved out of the other one, and both of you feel it. */
  private bump() {
    const { car } = this;
    this.rivals.forEach((r, i) => {
      if (r.at.distanceTo(car.at) > 13) return;
      const d = this.drivers[i]!, nose = new Vector3(Math.sin(r.facing), 0, Math.cos(r.facing));
      for (const mine of AXLES) for (const theirs of AXLES) {
        const from = r.at.clone().addScaledVector(nose, theirs), to = car.at.clone().add(new Vector3(Math.sin(car.facing) * mine, 0, Math.cos(car.facing) * mine)), away = to.sub(from).setY(0), far = away.length(), deep = BUMPER * 2 - far;
        if (deep <= 0 || far < 0.01) continue;
        away.divideScalar(far);
        car.nudge(away.x * deep, away.z * deep);
        const closing = (car.going.x - nose.x * d.speed) * away.x + (car.going.z - nose.z * d.speed) * away.z;
        if (closing >= 0) continue;
        car.going.addScaledVector(away, -closing * 1.15);
        // From behind you push them on, and from the side you push them over.
        d.speed = Math.max(0, d.speed + closing * away.dot(nose) * 0.4);
        d.right = Math.max(-4, Math.min(4, d.right + (away.x * Math.cos(r.facing) - away.z * Math.sin(r.facing)) * deep * 0.5));
        if (closing < -6 && this.driven) this.onBump?.(-closing);
      }
    });
  }

  /** Rubber on the road, wherever the back wheels go sideways or lock up. */
  private skid(car: Car) {
    const hard = car.slip > 7 || (this.go && car.pedals.gas < 0 && car.speed > 16) || (this.go && car.pedals.gas > 0 && car.speed > 1 && car.speed < 15);
    this.laid += Math.hypot(car.at.x - car.was.x, car.at.z - car.was.z);
    if (!hard || car.offTrack || this.laid < 1.1) return;
    this.laid = 0;
    const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(car.going.x, car.going.z)), one = new Vector3(1, 1, 1), sin = Math.sin(car.facing), cos = Math.cos(car.facing);
    for (const x of [-2.3, 2.3]) this.marks.setMatrixAt(this.mark = (this.mark + 1) % MARKS, new Matrix4().compose(new Vector3(car.at.x + cos * x - sin * 2.9, ROAD_HIGH - 0.075, car.at.z - sin * x - cos * 2.9), turn, one));
    this.marks.instanceMatrix.needsUpdate = true;
  }

  get dash(): Dash {
    return { phase: this.phase, lights: this.lit, speed: this.wreck ? 0 : Math.abs(this.car.speed), lap: this.lap, time: this.lap ? this.clock - this.lapStart : 0, last: this.last, best: this.best, place: this.place, cars: RIVALS.length + 1, wrecked: this.wrecked };
  }

  /** For checks. */
  get others(): readonly (Driver & { at: Vector3; facing: number })[] { return this.drivers.map((d, i) => ({ ...d, at: this.rivals[i]!.at, facing: this.rivals[i]!.facing })); }

  dispose() { this.model.dispose(); for (const r of this.rivals) r.model.dispose(); for (const mesh of [this.bulbs, this.marks]) { mesh.geometry.dispose(); mesh.dispose(); } this.root.traverse((o) => { if (o instanceof Mesh) o.geometry.dispose(); }); }
}
