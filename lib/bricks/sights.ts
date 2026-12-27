import RAPIER, { type Collider } from "@dimforge/rapier3d-simd";
import { type BufferGeometry, CatmullRomCurve3, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, SphereGeometry, TubeGeometry, Vector3 } from "three";
import { Hung } from "./hung";
import { BRIDGE, CHAIN, CLOCK, EYE, TOWER } from "./london";
import { box, melt, mould, tinted } from "./mould";
import { COLORS, PLATE } from "./parts";
import { Sculpture, sheet } from "./sculpt";
import { studGeometry } from "./shapes";
import { weld } from "./soft";
import type { Spot } from "./town";
import { type Brick, MEETS, type World } from "./world";

const UP = new Vector3(0, 1, 0), FRONT = new Vector3(0, 0, 1);
/** The brick that covers a cell in the finished town. */
export function brickAt(world: World, x: number, y: number, z: number): Brick {
  const found = world.bricks.find(({ home }) => "cell" in home && x >= home.cell.x && x < home.cell.x + home.cell.w && y >= home.cell.y && y < home.cell.y + home.cell.h && z >= home.cell.z && z < home.cell.z + home.cell.d);
  if (!found) throw new Error(`There is no brick at ${x}, ${y}, ${z}`);
  return found;
}

const PODS = 16, SIDES = 32;
/** How fast the wheel goes round. To the left at the bottom, which is where the clock tower is. */
const TURNS = 0.17;

/** The London Eye. It goes round for as long as its legs stand. Without them it is a wheel like any other. */
class Eye {
  private readonly hung: Hung;
  private readonly glass: InstancedMesh;
  private readonly bands: InstancedMesh;
  private spin = 0;
  private struck = 0;
  private readonly legs: readonly Brick[];

  constructor(private readonly world: World, root: Group, floor: number) {
    const { x, y, z, r } = EYE, long = (Math.PI * 2 * r) / SIDES;
    const round = (g: BufferGeometry, i: number, of: number) => g.rotateZ((i / of) * Math.PI * 2);
    const rim = [-1, 1].flatMap((side) => Array.from({ length: SIDES }, (_, i) => round(box(long * 1.03, 0.55, 0.55, 0, r, side), i, SIDES)));
    const rungs = Array.from({ length: SIDES }, (_, i) => round(box(0.3, 0.3, 2, long / 2, r, 0, 0.04), i, SIDES));
    const studs = Array.from({ length: SIDES * 2 }, (_, i) => round(studGeometry(false).translate(0, r + 0.27, i % 2 ? 1 : -1), Math.floor(i / 2), SIDES));
    const spokes = [-0.8, 0.8].flatMap((side) => Array.from({ length: PODS }, (_, i) => round(new CylinderGeometry(0.075, 0.075, r, 5).translate(0, r / 2, side), i + (side > 0 ? 0.5 : 0), PODS)));
    const arms = Array.from({ length: PODS }, (_, i) => round(box(0.4, 1.2, 0.4, 0, r + 0.6, 0, 0.05), i, PODS));
    this.hung = new Hung(world, () => RAPIER.ColliderDesc.cylinder(1.5, r + 2.4).setRotation(new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2)), true);
    this.hung.group.add(tinted([["#f6f6f2", [...rim, ...studs, ...arms]], ["#a9b0b6", [...rungs, ...spokes]], ["#1460c4", [new CylinderGeometry(1.5, 1.5, 3, 20).rotateX(Math.PI / 2)]], ["#f6f6f2", [new CylinderGeometry(0.8, 0.8, 3.7, 16).rotateX(Math.PI / 2)]]]));
    // Dark windows between a white floor, a white roof and two hoops, so they show up against the sky.
    this.glass = new InstancedMesh(new SphereGeometry(1, 18, 12).scale(1.3, 1.2, 1.85), new MeshStandardMaterial({ color: "#2f6388", roughness: 0.08 }), PODS);
    const hoop = (z: number) => new CylinderGeometry(1.34, 1.34, 0.2, 18).rotateX(Math.PI / 2).scale(1, 0.93, 1).translate(0, 0, z), cap = (y: number, h: number) => new CylinderGeometry(0.98, 0.98, h, 18).scale(1, 1, 1.42).translate(0, y, 0);
    this.bands = new InstancedMesh(weld([hoop(0), cap(-0.98, 0.5), cap(1.02, 0.34)]), new MeshStandardMaterial({ color: "#f6f6f2", roughness: 0.3 }), PODS);
    this.bands.castShadow = this.glass.castShadow = true;
    this.glass.frustumCulled = this.bands.frustumCulled = false;
    this.hung.group.add(this.glass, this.bands);
    root.add(this.hung.group);
    this.legs = [brickAt(world, x, floor + 39, z - 5)];
  }

  update(seconds: number) {
    const { x, y, z, r } = EYE, { hung, world } = this;
    if (hung.up) this.spin += TURNS * seconds;
    hung.update(seconds, this.legs.every(world.isHome), new Vector3(x, y, z), new Quaternion().setFromAxisAngle(FRONT, this.spin), () => ({ lin: new Vector3(-9, 0, 0), ang: new Vector3(0, 0, 0.75) }));
    // Pods hang level, however the wheel stands.
    if (hung.up) {
      const level = new Quaternion().setFromAxisAngle(FRONT, -this.spin), m = new Matrix4(), one = new Vector3(1, 1, 1);
      for (let i = 0; i < PODS; i++) { const a = (i / PODS) * Math.PI * 2; m.compose(new Vector3(-Math.sin(a) * (r + 1.5), Math.cos(a) * (r + 1.5), 0), level, one); this.glass.setMatrixAt(i, m); this.bands.setMatrixAt(i, m); }
      this.glass.instanceMatrix.needsUpdate = this.bands.instanceMatrix.needsUpdate = true;
    }
    // Rolling, it goes through whatever is in front of it.
    const body = hung.rolling;
    if (body && (this.struck -= seconds) < 0) {
      const v = body.linvel(), fast = Math.hypot(v.x, v.z), p = hung.group.position;
      if (fast > 3.5) { this.struck = 0.16; const way = new Vector3(v.x / fast, 0, v.z / fast); for (const up of [0.4, 5, 10]) { const out = Math.sqrt(Math.max(0, r * r - (p.y - up) ** 2)); world.ram(new Vector3(p.x + way.x * out, up, p.z + way.z * out), way, { blow: 70, reach: 2.4, most: 9, fling: 0.7 }); } }
    }
  }
}

/** One half of the road over the gap. It turns about its outer end. */
class Leaf {
  readonly hung: Hung;
  private readonly road: Collider;
  private readonly hinge: Vector3;
  private readonly holds: readonly Brick[];
  constructor(private readonly world: World, root: Group, private readonly right: boolean) {
    const half = BRIDGE.open / 2, s = new Sculpture().layer(0, sheet(half, 8, "slate"), { h: 1 });
    for (const z of [0, 7]) for (let x = 0; x < half; x += 2) s.put("brick", "azure", [x, 1, z], [2, 1, 1]).put("fence", "white", [x, 2, z], [2, 1, 3]);
    s.put("tile", "white", [2, 1, 3], [2, 1, 1]).put("tile", "white", [5, 1, 3], [2, 1, 1]);
    const model = mould(s.parts);
    // Its hinge is at 0, and it reaches out along +x.
    model.position.set(0, -PLATE, -4);
    this.hung = new Hung(world, () => RAPIER.ColliderDesc.cuboid(half / 2, 0.3, 4).setTranslation(half / 2, 0, 0));
    this.hung.group.add(model);
    root.add(this.hung.group);
    const x = BRIDGE.x + BRIDGE.gap + (right ? BRIDGE.open : 0), z = BRIDGE.z + BRIDGE.wide / 2, y = BRIDGE.deck * PLATE;
    this.hinge = new Vector3(x, y, z);
    this.road = world.physics.createCollider(RAPIER.ColliderDesc.cuboid(half / 2, 0.3, 4).setTranslation(x + (right ? -half / 2 : half / 2), y - 0.2, z).setFriction(0.7).setCollisionGroups(MEETS.set));
    this.holds = [brickAt(world, right ? x : x - 1, BRIDGE.deck - 1, z)];
  }
  update(seconds: number, open: number) {
    const { hung, right } = this, tilt = open * 1.28;
    hung.update(seconds, this.holds.every(this.world.isHome), this.hinge, new Quaternion().setFromAxisAngle(UP, right ? Math.PI : 0).multiply(new Quaternion().setFromAxisAngle(FRONT, tilt)));
    this.road.setEnabled(hung.up && open < 0.04);
  }
}

/** The blue chain along one side of the road, from the tower down to the bank. It hangs on the tower. */
class Chain {
  private readonly hung: Hung;
  private readonly home: Vector3;
  private readonly holds: readonly Brick[];
  constructor(private readonly world: World, root: Group, right: boolean, z: number) {
    const x = (at: number) => BRIDGE.x + (right ? BRIDGE.long - at : at), points = [[3.4, 0.5], ...CHAIN.map((high, i) => [4.5 + i * 2, high]), [14.6, 21]].map(([at, high]) => new Vector3(x(at!), (BRIDGE.deck + high!) * PLATE + 0.12, z + 0.5));
    this.home = points[3]!.clone();
    const line = new CatmullRomCurve3(points.map((p) => p.clone().sub(this.home)));
    this.hung = new Hung(world, () => RAPIER.ColliderDesc.cuboid(5, 0.4, 0.4));
    this.hung.group.add(tinted([[COLORS.azure, [new TubeGeometry(line, 24, 0.3, 7), ...points.slice(1, -1).map((p) => box(0.9, 0.5, 0.9, ...p.clone().sub(this.home).toArray(), 0.1))]]]));
    root.add(this.hung.group);
    this.holds = [brickAt(world, right ? BRIDGE.x + BRIDGE.long - 15 : BRIDGE.x + 14, BRIDGE.deck + 21, BRIDGE.z + 3)];
  }
  update(seconds: number) { this.hung.update(seconds, this.holds.every(this.world.isHome), this.home, new Quaternion()); }
}

/** Tower Bridge, as far as it moves. It sees a boat coming and lifts, and shuts again behind it. */
class Bridge {
  open = 0;
  private readonly leaves: readonly Leaf[];
  onMove: ((opening: boolean) => void) | null = null;
  private wants = false;
  private readonly chains: readonly Chain[];
  constructor(world: World, root: Group) {
    this.leaves = [new Leaf(world, root, false), new Leaf(world, root, true)];
    this.chains = [false, true].flatMap((right) => [4, 11].map((z) => new Chain(world, root, right, BRIDGE.z + z)));
  }
  private readonly middle = { x: BRIDGE.x + BRIDGE.long / 2, z: BRIDGE.z + BRIDGE.wide / 2 };

  /** Whether the road is in the way of a mast at this spot. */
  blocks = (x: number, z: number) => this.open < 0.62 && Math.abs(x - this.middle.x) < BRIDGE.open / 2 && Math.abs(z - this.middle.z) < 4 && this.leaves.some((l) => l.hung.up);

  update(seconds: number, boat: Spot | null) {
    const near = !!boat && Math.abs(boat.x - this.middle.x) < 34 && Math.abs(boat.z - this.middle.z) < (this.wants ? 66 : 58);
    if (near !== this.wants) { this.wants = near; this.onMove?.(near); }
    // Up quickly, down in its own time.
    this.open = Math.max(0, Math.min(1, this.open + (near ? seconds / 1.9 : -seconds / 3.4)));
    const ease = this.open * this.open * (3 - 2 * this.open);
    for (const l of this.leaves) l.update(seconds, ease);
    for (const c of this.chains) c.update(seconds);
  }
}

/** The hands on all four faces. They tell the time in London, wherever you are. */
class Clock {
  private readonly faces: { brick: Brick; hands: Group; hour: Mesh; minute: Mesh }[];
  private checked = -1;
  private hour = -1;
  onHour: (() => void) | null = null;
  constructor(world: World, root: Group, floor: number) {
    const { low, size } = CLOCK, y = floor + low + 5, half = size / 2;
    this.faces = [[6, 12], [6, -1], [12, 6], [-1, 6]].map(([x, z]) => {
      const brick = brickAt(world, TOWER.x + x!, y, TOWER.z + z!), hands = new Group();
      const hour = tinted([["#1d2126", [box(0.5, half * 0.62, 0.12, 0, half * 0.24, 0.6, 0.04)]]]), minute = tinted([["#1d2126", [box(0.32, half * 0.92, 0.12, 0, half * 0.38, 0.72, 0.04)]], ["#d79b2b", [new CylinderGeometry(0.34, 0.34, 0.3, 14).rotateX(Math.PI / 2).translate(0, 0, 0.7)]]]);
      hands.add(hour, minute);
      root.add(hands);
      return { brick, hands, hour, minute };
    });
  }
  update(seconds: number) {
    if ((this.checked -= seconds) < 0) {
      this.checked = 5;
      const [h = 0, m = 0] = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit", hour12: false }).format().split(":").map(Number);
      for (const f of this.faces) { f.minute.rotation.z = (-m / 60) * Math.PI * 2; f.hour.rotation.z = (-(h % 12) / 12 - m / 720) * Math.PI * 2; }
      if (this.hour >= 0 && h !== this.hour) this.onHour?.();
      this.hour = h;
    }
    // Printed on the brick, so wherever that goes they go too.
    for (const { brick, hands } of this.faces) { hands.position.copy(brick.p); hands.quaternion.copy(brick.q); }
  }
}

/** Everything in London that moves by itself. */
export class Sights {
  readonly root = new Group();
  readonly bridge: Bridge;
  readonly clock: Clock;
  private readonly eye: Eye;
  constructor(world: World, floor: number) { this.bridge = new Bridge(world, this.root); this.eye = new Eye(world, this.root, floor); this.clock = new Clock(world, this.root, floor); }
  /** `boat` is where somebody is sailing, if anybody is. */
  update(seconds: number, boat: Spot | null) { this.bridge.update(seconds, boat); this.eye.update(seconds); this.clock.update(seconds); }
  dispose() { melt(this.root); }
}
