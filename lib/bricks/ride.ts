import RAPIER, { type Collider } from "@dimforge/rapier3d-simd";
import { BufferAttribute, BufferGeometry, CylinderGeometry, Group, Matrix4, Quaternion, SphereGeometry, Vector3 } from "three";
import { type Post, posts, type Rail, type Track, TRACKS, Train, type Way } from "./coaster";
import { Hung } from "./hung";
import { box, melt, mould, tinted } from "./mould";
import { COLORS, type Part, PLATE } from "./parts";
import { braze, engine, LEVER, MERGE, wagon } from "./places/braze";
import { brickAt } from "./sights";
import type { Spot, Town } from "./town";
import { type Brick, MEETS, type World } from "./world";

/** From the middle of the track to each rail. */
const GAUGE = 1.4;
const sideOf = ({ along, up }: Rail) => new Vector3().crossVectors(up, along);
const turnOf = (r: Rail) => new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(sideOf(r), r.up, r.along));

/** A tube that follows the track, this far to the side of it and this far above. */
function tube(rails: readonly Rail[], aside: number, above: number, radius: number, sides = 7): BufferGeometry {
  const spots: number[] = [], out: number[] = [], faces: number[] = [];
  rails.forEach((r, i) => {
    const side = sideOf(r);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2, n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(r.up, Math.sin(a)), p = r.p.clone().addScaledVector(side, aside).addScaledVector(r.up, above).addScaledVector(n, radius);
      spots.push(...p.toArray()); out.push(...n.toArray());
      if (i) { const at = i * sides + k, next = i * sides + ((k + 1) % sides); faces.push(at - sides, at, next, at - sides, next, next - sides); }
    }
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(spots), 3)); g.setAttribute("normal", new BufferAttribute(new Float32Array(out), 3)); g.setIndex(faces);
  return g;
}

/** A length of track, with whatever holds it up. `way` is set where red and blue have gone their own ways. */
type Stretch = { way: Way | null; from: number; to: number; hung: Hung; home: Vector3; holds: readonly Brick[]; solid: Collider[] };

function lay(world: World, root: Group, track: Track, way: Way | null, from: number, to: number, legs: readonly Post[]): Stretch {
  const steps = Math.max(2, Math.round((to - from) * 2)), rails = Array.from({ length: steps + 1 }, (_, i) => track.at(from + ((to - from) * i) / steps)), middle = track.at((from + to) / 2), n = Math.max(1, Math.round((to - from) / 1.8));
  const ties = Array.from({ length: n }, (_, i) => { const r = track.at(from + ((i + 0.5) * (to - from)) / n); return box(3.7, 0.34, 0.8, 0, -0.34, 0, 0.05).applyQuaternion(turnOf(r)).translate(...r.p.toArray()); });
  // From the underside of the track to the top of the post, whatever is left between the two.
  const feet = legs.map(({ far, x, z, top }) => { const under = track.at(far), head = under.p.clone().addScaledVector(under.up, -0.7), foot = new Vector3(x + 1, top * PLATE, z + 1), up = head.clone().sub(foot); return new CylinderGeometry(0.42, 0.8, up.length(), 10).applyQuaternion(new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), up.clone().normalize())).translate(...foot.clone().addScaledVector(up, 0.5).toArray()); });
  // The same brown ties and coloured rails as the ones on the ground.
  const made = tinted([[COLORS[way ?? "green"], [tube(rails, GAUGE, 0, 0.3), tube(rails, -GAUGE, 0, 0.3)]], [COLORS.brown, ties], ...(feet.length ? [[COLORS.white, feet] as const] : [])]);
  const home = middle.p.clone(), hung = new Hung(world, () => RAPIER.ColliderDesc.cuboid(1.8, 0.35, Math.max(1, (to - from) * 0.4)).setRotation(turnOf(middle)));
  made.position.copy(home).negate();
  hung.group.add(made);
  root.add(hung.group);
  // Low enough to walk into, so you can't walk through it.
  const solid: Collider[] = [];
  for (let far = from + 1; far < to; far += 2) { const r = track.at(far); if (r.p.y < 7.4 && r.up.y > 0.4) solid.push(world.physics.createCollider(RAPIER.ColliderDesc.cuboid(1.7, 0.35, 1.05).setTranslation(r.p.x, r.p.y - 0.1, r.p.z).setRotation(turnOf(r)).setCollisionGroups(MEETS.set))); }
  return { way, from, to, hung, home, holds: legs.map((p) => brickAt(world, p.x, p.top - 1, p.z)), solid };
}

/** Everything in the train, how far behind the middle of the engine it is, and how big. */
const SIZE = 0.8, TRAIN: readonly { parts: () => Part[]; long: number; behind: number }[] = [{ parts: engine, long: 8, behind: 0 }, { parts: () => wagon("red"), long: 4, behind: 5.6 }, { parts: () => wagon("blue"), long: 4, behind: 9.5 }];

/**
 * The train at Braze. It comes in on red or on blue, both run into green, and green runs up a hill, down, all the way over
 * and round again. The track up there stands on posts made of bricks: take a post away and its piece of track goes too,
 * and then so does the train.
 */
export class Ride {
  readonly root = new Group();
  readonly train = new Train();
  readonly lever: Spot;
  private readonly stretches: Stretch[] = [];
  private readonly coaches: readonly { hung: Hung; behind: number }[];
  /** The ties on the ground, which are bricks like any other. */
  private readonly ties: readonly { brick: Brick; x: number }[];
  private readonly corner: Spot;
  private off = false;
  private readonly handle = new Group();
  private pulled = 0;
  private clicked = 0;
  private swept = 0;
  onClack: ((at: Vector3) => void) | null = null;
  onCrash: ((at: Vector3) => void) | null = null;

  constructor(private readonly world: World, town: Town) {
    const lot = this.corner = town.lots.get("braze")!, { level } = town.ground, floor = level(lot.x + 4, lot.z + 4), made = braze();
    const all = posts(level, (x, z) => made.some((p) => x >= p.x + lot.x && x < p.x + lot.x + p.w && z >= p.z + lot.z && z < p.z + lot.z + p.d));
    const { red, blue } = TRACKS;
    /** Every post holds the track up to halfway to the next one. */
    const between = (track: Track, way: Way | null, from: number, to: number) => {
      const legs = all.filter((p) => p.far >= from && p.far < to && (way ?? "red") === p.way);
      legs.forEach((p, i) => this.stretches.push(lay(world, this.root, track, way, i ? (legs[i - 1]!.far + p.far) / 2 : from, i < legs.length - 1 ? (p.far + legs[i + 1]!.far) / 2 : to, [p])));
    };
    between(red, null, red.ground, red.fork); between(red, "red", red.fork, red.length); between(blue, "blue", blue.fork, blue.length);
    this.ties = made.filter((p) => p.color === "bark" && p.y === 0).map((p) => ({ brick: brickAt(world, lot.x + p.x, floor, lot.z + p.z), x: lot.x + p.x + 0.5 }));

    this.coaches = TRAIN.map(({ parts, long, behind }) => {
      const model = mould(parts()), turn = new Group(), hung = new Hung(world, () => RAPIER.ColliderDesc.cuboid(1.5, 1.6, (long / 2) * SIZE).setTranslation(0, 1.8, 0), true);
      // Built with its nose to the right, and turned to point along the track.
      model.position.set(-long / 2, 0, -2);
      turn.rotation.y = -Math.PI / 2; turn.scale.setScalar(SIZE); turn.position.y = 0.24;
      turn.add(model); hung.group.add(turn);
      this.root.add(hung.group);
      return { hung, behind };
    });
    this.lever = { x: lot.x + LEVER.x, z: lot.z + LEVER.z };
    this.handle.add(tinted([["#a9b0b6", [box(0.26, 2.4, 0.26, 0, 1.2, 0, 0.05)]], [COLORS.red, [new SphereGeometry(0.46, 14, 10).translate(0, 2.5, 0)]]]));
    this.handle.position.set(this.lever.x, (floor + 4) * PLATE, this.lever.z);
    this.root.add(this.handle);
  }

  /** Sends the train off. */
  pull() { this.pulled = 1; this.train.go(); }

  /** Somebody on the ground in front of the train, near enough that it had better stop. */
  private ahead({ x, z }: Spot): boolean {
    const track = TRACKS[this.train.way];
    for (let on = 0; on < 11; on += 1.5) { const { p } = track.at(this.train.far + 4 + on); if (p.y < 5 && Math.hypot(p.x - x, p.z - z) < 2.8) return true; }
    return false;
  }
  /** Whether there is no track at this spot. */
  private missing(way: Way, far: number): boolean {
    const track = TRACKS[way], on = ((far % track.length) + track.length) % track.length;
    if (on < track.ground) { const { p } = track.at(on); return p.x < this.corner.x + MERGE.long && this.ties.some(({ brick, x }) => Math.abs(x - p.x) < 1.2 && !this.world.isHome(brick)); }
    return this.stretches.some((s) => !s.hung.up && (!s.way || s.way === way) && on >= s.from && on < s.to);
  }

  update(seconds: number, walker: Spot | null) {
    const { world, train } = this, still = new Quaternion();
    for (const s of this.stretches) {
      s.hung.update(seconds, s.holds.every(world.isHome), s.home, still);
      for (const c of s.solid) c.setEnabled(s.hung.up);
    }
    const whole = this.stretches.every((s) => s.hung.up) && this.ties.every((t) => world.isHome(t.brick));
    if (!this.off) train.step(seconds, !!walker && this.ahead(walker));
    if (!whole && !this.off && this.coaches.some((c) => this.missing(train.way, train.far - c.behind))) { this.off = true; this.onCrash?.(TRACKS[train.way].at(train.far).p); }
    if (whole) this.off = false;
    for (const { hung, behind } of this.coaches) {
      const rail = TRACKS[train.way].at(train.far - behind);
      hung.update(seconds, !this.off, rail.p, turnOf(rail), () => ({ lin: rail.along.clone().multiplyScalar(train.speed).add(new Vector3(0, 4, 0)), ang: new Vector3(Math.random() * 4 - 2, Math.random() * 4 - 2, Math.random() * 4 - 2) }));
    }
    // Loose bricks on the line don't stop it.
    if (!this.off && train.speed > 1 && (this.swept -= seconds) < 0) { this.swept = 0.1; const nose = TRACKS[train.way].at(train.far + 3.4); world.sweep(nose.p, nose.along, 3.2); }
    // The chain, on the way up.
    const { ground, crest } = TRACKS.red;
    if (!this.off && train.speed > 1 && train.far > ground + 6 && train.far < crest && (this.clicked += seconds) > 0.13) { this.clicked = 0; this.onClack?.(TRACKS.red.at(train.far).p); }
    this.pulled = Math.max(0, this.pulled - seconds * 0.9);
    this.handle.rotation.z = 0.55 - Math.sin((Math.min(1, this.pulled * 1.6) * Math.PI) / 2) * 1.1;
  }

  dispose() { melt(this.root); }
}
