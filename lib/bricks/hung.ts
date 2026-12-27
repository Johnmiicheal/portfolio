import RAPIER, { type ColliderDesc, type RigidBody } from "@dimforge/rapier3d-simd";
import { Group, Quaternion, Vector3 } from "three";
import { MEETS, type World } from "./world";

const BACK = 0.75;
export type Fling = { lin: Vector3; ang: Vector3 };

/**
 * Something that isn't made of loose bricks but is held up by them: a length of track, a wheel, half a bridge. When what
 * holds it goes, it drops and tumbles like anything else, and when that is back it flies home.
 */
export class Hung {
  readonly group = new Group();
  private body: RigidBody | null = null;
  private back = 1;
  private readonly from = { p: new Vector3(), q: new Quaternion() };
  /** What you bump into while it is in its place. */
  private readonly wall: RigidBody | null = null;

  /** `solid` is for things that are in the way of somebody walking. Track and road have their own, since those are walked on. */
  constructor(private readonly world: World, private readonly shape: () => ColliderDesc, solid = false) {
    if (!solid) return;
    this.wall = world.physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    // Loose bricks don't meet it, or it would push them through whatever is behind them.
    world.physics.createCollider(shape().setCollisionGroups(MEETS.polite).setFriction(0.4), this.wall);
  }

  /** In its place, and not on its way there. */
  get up() { return !this.body && this.back >= 1; }
  /** Where it is while it lies about. */
  get rolling() { return this.body; }

  /** `p` and `q` are where it belongs right now, which may be somewhere else every time. */
  update(seconds: number, held: boolean, p: Vector3, q: Quaternion, fling?: () => Fling) {
    this.move(seconds, held, p, q, fling);
    const { wall, group } = this;
    if (!wall) return;
    wall.setEnabled(this.up);
    if (this.up) { wall.setNextKinematicTranslation(group.position); wall.setNextKinematicRotation(group.quaternion); }
  }

  private move(seconds: number, held: boolean, p: Vector3, q: Quaternion, fling?: () => Fling) {
    const { group, from, world: { physics } } = this;
    if (!held && !this.body) {
      const any = (by: number) => (Math.random() - 0.5) * 2 * by, { lin, ang } = fling?.() ?? { lin: new Vector3(any(5), 3 + Math.random() * 5, any(5)), ang: new Vector3(any(2), any(2), any(2)) };
      if (this.back >= 1) { group.position.copy(p); group.quaternion.copy(q); }
      this.body = physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(group.position.x, group.position.y, group.position.z).setRotation(group.quaternion).setLinvel(lin.x, lin.y, lin.z).setAngvel(ang).setAngularDamping(0.35).setLinearDamping(0.08));
      physics.createCollider(this.shape().setCollisionGroups(MEETS.loose).setFriction(0.9).setRestitution(0.15).setDensity(0.12), this.body);
    }
    if (this.body) {
      group.position.copy(this.body.translation() as Vector3); group.quaternion.copy(this.body.rotation() as Quaternion);
      if (!held) return;
      from.p.copy(group.position); from.q.copy(group.quaternion);
      physics.removeRigidBody(this.body);
      this.body = null; this.back = 0;
    }
    if (this.back >= 1) { group.position.copy(p); group.quaternion.copy(q); return; }
    this.back = Math.min(1, this.back + seconds / BACK);
    const ease = this.back * this.back * (3 - 2 * this.back);
    group.position.lerpVectors(from.p, p, ease).y += Math.sin(Math.PI * ease) * 6;
    group.quaternion.slerpQuaternions(from.q, q, ease);
  }
}
