import RAPIER, { type Collider, type KinematicCharacterController, type RigidBody } from "@dimforge/rapier3d-simd";
import { Vector3 } from "three";
import type { Water } from "./town";
import type { World } from "./world";
import { MEETS } from "./world";

const RUN = 18, JUMP = 23, FALL = 62;
const TALL = 4.5, RADIUS = 0.85;
/** How long a jump pressed early still counts, and how long after a ledge you can still jump. */
const EARLY = 0.13, LATE = 0.1;
const STRIDE = 2.9;

/** The body the visitor walks around in. It climbs a brick without being asked, and has to jump for two. */
export class Walker {
  /** Where the feet are. */
  readonly at = new Vector3();
  readonly was = new Vector3();
  /** Which way to go, up to 1 long. */
  readonly want = new Vector3();
  facing = 0;
  speed = 0;
  rising = 0;
  grounded = false;
  frozen = false;
  onStride: (() => void) | null = null;
  onLand: ((hard: number) => void) | null = null;
  private readonly body: RigidBody;
  private readonly collider: Collider;
  private readonly legs: KinematicCharacterController;
  private readonly going = new Vector3();
  private asked = 0;
  private left = 0;
  private walked = 0;

  /** Swimming is slower than running. */
  pace = 1;

  constructor(private readonly world: World, private readonly town: { sea: Water }, start: { x: number; y: number; z: number }) {
    const { physics } = world;
    this.body = physics.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased());
    this.collider = physics.createCollider(RAPIER.ColliderDesc.capsule(TALL / 2 - RADIUS, RADIUS).setCollisionGroups(MEETS.person).setFriction(0), this.body);
    this.legs = physics.createCharacterController(0.05);
    this.legs.enableAutostep(1.35, 0.25, true);
    this.legs.enableSnapToGround(0.7);
    this.legs.setMaxSlopeClimbAngle(1);
    this.legs.setMinSlopeSlideAngle(1.05);
    this.legs.setApplyImpulsesToDynamicBodies(true);
    this.legs.setCharacterMass(2.5);
    this.teleport(start);
  }

  teleport({ x, y, z }: { x: number; y: number; z: number }) {
    this.at.set(x, y, z); this.was.copy(this.at); this.going.set(0, 0, 0); this.rising = 0; this.speed = 0;
    this.body.setTranslation({ x, y: y + TALL / 2, z }, true);
  }

  jump() { this.asked = EARLY; }

  step(seconds: number) {
    this.was.copy(this.at);
    if (this.frozen) { this.speed = 0; this.going.set(0, 0, 0); return; }
    this.asked -= seconds;
    this.left = this.grounded ? LATE : this.left - seconds;
    this.going.lerp(this.want.clone().multiplyScalar(RUN * this.pace), 1 - Math.exp(-(this.grounded ? 13 : 6) * seconds));
    this.rising -= FALL * seconds;
    if (this.asked > 0 && this.left > 0) { this.rising = JUMP; this.asked = this.left = 0; this.grounded = false; }

    const flew = !this.grounded, fell = -this.rising;
    this.legs.computeColliderMovement(this.collider, { x: this.going.x * seconds, y: this.rising * seconds, z: this.going.z * seconds }, undefined, MEETS.person);
    const moved = this.legs.computedMovement(), up = this.rising > 0;
    this.grounded = this.legs.computedGrounded() && !(up && moved.y > 0.01);
    if (this.grounded) { if (flew && fell > 8) this.onLand?.(fell); this.rising = -3; }
    else if (up && moved.y < this.rising * seconds * 0.4) this.rising = 0;

    const { sea } = this.town;
    this.at.set(Math.min(sea.x1 - 1, Math.max(sea.x0 + 1, this.at.x + moved.x)), this.at.y + moved.y, Math.min(sea.z1 - 1, Math.max(sea.z0 + 1, this.at.z + moved.z)));
    if (this.at.y < -8) this.at.y = 30;
    this.body.setNextKinematicTranslation({ x: this.at.x, y: this.at.y + TALL / 2, z: this.at.z });

    const dx = this.at.x - this.was.x, dz = this.at.z - this.was.z, far = Math.hypot(dx, dz);
    this.speed += (far / seconds - this.speed) * (1 - Math.exp(-18 * seconds));
    if (this.want.lengthSq() > 0.02) {
      const turn = Math.atan2(this.want.x, this.want.z) - this.facing;
      this.facing += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-13 * seconds));
    }
    if (this.grounded && (this.walked += far) > STRIDE) { this.walked = 0; this.onStride?.(); }
  }

  get way() { return new Vector3(Math.sin(this.facing), 0, Math.cos(this.facing)); }
}
