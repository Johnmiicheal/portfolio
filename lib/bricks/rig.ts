import { Euler, PerspectiveCamera, Quaternion, Vector3 } from "three";
import { type Box, PLATE } from "./parts";

export type Insets = { left: number; right: number; top: number; bottom: number };
export type Angle = { yaw: number; pitch: number };
export type View = Angle & { eye: Vector3 };

const PITCH = { low: 0.2, high: 1.35 };
const SETTLE = 5.2;
const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

export const corners = (b: Box) => [b.x0, b.x1].flatMap((x) => [b.y0 * PLATE, b.y1 * PLATE].flatMap((y) => [b.z0, b.z1].map((z) => new Vector3(x, y, z))));

/** The camera. It always drifts to where it was last told to look, and never overshoots. */
export class Rig {
  /** About what an eye sees, so the street ahead runs off into the distance. */
  readonly camera = new PerspectiveCamera(36, 1, 4, 1600);
  private readonly now: View = { eye: new Vector3(), yaw: 0, pitch: 0.7 };
  private readonly goal: View = { eye: new Vector3(0, 100, 100), yaw: 0, pitch: 0.7 };
  private readonly speed: View = { eye: new Vector3(), yaw: 0, pitch: 0 };
  private width = 1;
  private height = 1;
  private far = 200;
  private shaken = 0;
  private beat = 0;

  constructor(private readonly w: number, private readonly d: number) {}

  resize(width: number, height: number) {
    this.width = width; this.height = height;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  private facing = ({ yaw, pitch }: Pick<View, "yaw" | "pitch">) => new Quaternion().setFromEuler(new Euler(-pitch, yaw, 0, "YXZ"));

  /**
   * Aims so these points just fit inside the insets. Turned into the camera's own axes every edge of the picture is a
   * straight line, so the closest eye that sees everything comes straight out, with no searching.
   */
  aim(points: readonly Vector3[], { yaw, pitch, insets, fill = "both" }: Angle & { insets: Insets; fill?: "both" | "width" }): View {
    const face = this.facing({ yaw, pitch }), back = face.clone().invert();
    const local = points.map((p) => p.clone().applyQuaternion(back));
    const tall = Math.tan((this.camera.fov * Math.PI) / 360), wide = tall * this.camera.aspect;
    const l = (-1 + (2 * insets.left) / this.width) * wide, r = (1 - (2 * insets.right) / this.width) * wide;
    const b = (-1 + (2 * insets.bottom) / this.height) * tall, t = (1 - (2 * insets.top) / this.height) * tall;
    const most = (f: (p: Vector3) => number) => Math.max(...local.map(f)), least = (f: (p: Vector3) => number) => Math.min(...local.map(f));
    const x1 = most((p) => p.x + r * p.z), x0 = least((p) => p.x + l * p.z);
    const y1 = most((p) => p.y + t * p.z), y0 = least((p) => p.y + b * p.z);
    const z = Math.max((x1 - x0) / (r - l), fill === "both" ? (y1 - y0) / (t - b) : 0);
    const x = (x1 - r * z + x0 - l * z) / 2;
    const y = fill === "both" ? (y1 - t * z + y0 - b * z) / 2 : y1 - t * z;
    return { eye: new Vector3(x, y, z).applyQuaternion(face), yaw, pitch };
  }

  go({ eye, yaw, pitch }: View) {
    this.goal.eye.copy(eye);
    this.goal.yaw = yaw;
    this.goal.pitch = pitch;
  }

  /** Call when the goal is the resting view, so zooming out stops there. */
  rememberFar() { this.far = this.reachOf(this.goal) * 1.12; }

  /** How tightly it holds on to where it should be. Loose on foot, tight behind a car. */
  hold = SETTLE;
  /** Widens or narrows what it sees, a bit at a time. */
  lens(wide: number, seconds: number) {
    const next = this.camera.fov + (wide - this.camera.fov) * (1 - Math.exp(-3 * seconds));
    if (Math.abs(next - this.camera.fov) < 0.002) return;
    this.camera.fov = next;
    this.camera.updateProjectionMatrix();
  }
  /** Forgets how many times it has gone round, so it doesn't spin all the way back. */
  unwind() { for (const v of [this.now, this.goal]) v.yaw = Math.atan2(Math.sin(v.yaw), Math.cos(v.yaw)); }

  jump() { this.now.eye.copy(this.goal.eye); this.now.yaw = this.goal.yaw; this.now.pitch = this.goal.pitch; this.speed.eye.set(0, 0, 0); this.speed.yaw = this.speed.pitch = 0; this.apply(); }

  private ahead = (v: View) => new Vector3(0, 0, -1).applyQuaternion(this.facing(v));
  private reachOf = (v: View) => v.eye.y / -this.ahead(v).y;
  private centre = (v: View) => v.eye.clone().addScaledVector(this.ahead(v), this.reachOf(v));
  /** How far away the ground in the middle of the picture is. */
  get reach() { return this.reachOf(this.now); }
  get yaw() { return this.now.yaw; }
  /** The ground in the middle of the picture. */
  get middle() { return this.centre(this.now); }

  /** Keeps a spot in the middle of the picture, from this far away. */
  follow(at: Vector3, { yaw, pitch }: Angle, reach: number) {
    this.goal.yaw = yaw; this.goal.pitch = pitch;
    this.goal.eye.copy(at).addScaledVector(this.ahead(this.goal), -reach);
  }

  /** Whether a spot is in the picture, or anywhere above its bottom edge, from this view. */
  shows(view: View, p: Vector3): boolean {
    const v = p.clone().sub(view.eye).applyQuaternion(this.facing(view).invert());
    return v.z < 0 && v.y > v.z * Math.tan((this.camera.fov * Math.PI) / 360);
  }

  /** Where a spot in the world is on the screen, how far off it is, and how many pixels a stud is there. */
  onScreen(p: Vector3) {
    const v = p.clone().applyMatrix4(this.camera.matrixWorldInverse), tall = Math.tan((this.camera.fov * Math.PI) / 360), far = -v.z, scale = this.height / (2 * tall * far);
    return { x: this.width / 2 + v.x * scale, y: this.height / 2 - v.y * scale, far, scale };
  }

  /** The direction from the eye through a point of the screen. */
  through(x: number, y: number, view: "now" | "goal" = "now"): { from: Vector3; along: Vector3 } {
    const v = this[view], tall = Math.tan((this.camera.fov * Math.PI) / 360);
    const along = new Vector3((x / this.width * 2 - 1) * tall * this.camera.aspect, (1 - y / this.height * 2) * tall, -1).normalize().applyQuaternion(this.facing(v));
    return { from: v.eye.clone(), along };
  }

  /** Where a point of the screen meets a level this high. */
  onLevel(x: number, y: number, level = 0, view: "now" | "goal" = "now"): Vector3 {
    const { from, along } = this.through(x, y, view);
    return from.addScaledVector(along, clamp((level - from.y) / Math.min(along.y, -0.02), 0, 1200));
  }

  private keepClose() {
    const c = this.centre(this.goal);
    this.goal.eye.x += clamp(c.x, 0, this.w) - c.x;
    this.goal.eye.z += clamp(c.z, 0, this.d) - c.z;
  }

  /** Slides so the point that was under the finger stays under it. */
  pan(held: Vector3, x: number, y: number) {
    const under = this.onLevel(x, y, 0, "goal");
    this.goal.eye.add(held.clone().sub(under).setY(0));
    this.keepClose();
    this.now.eye.copy(this.goal.eye);
    this.speed.eye.set(0, 0, 0);
  }

  zoom(by: number, x: number, y: number) {
    const reach = this.reachOf(this.goal), next = clamp(reach * by, 24, this.far), f = next / reach;
    const at = this.onLevel(x, y, 0, "goal");
    this.goal.eye.sub(at).multiplyScalar(f).add(at);
    this.keepClose();
  }

  orbit(dx: number, dy: number) {
    const at = this.centre(this.goal), reach = this.reachOf(this.goal);
    this.goal.yaw -= dx * 0.006;
    this.goal.pitch = clamp(this.goal.pitch + dy * 0.005, PITCH.low, PITCH.high);
    this.goal.eye.copy(at).addScaledVector(this.ahead(this.goal), -reach);
  }

  /** Rattles the picture, the way a table does when something lands on it. */
  jolt(by: number) { this.shaken = by; }

  private apply(seconds = 0) {
    this.shaken *= Math.exp(-7 * seconds);
    this.beat += seconds;
    const by = this.shaken < 0.01 ? 0 : this.shaken;
    this.camera.position.copy(this.now.eye).add(new Vector3(Math.sin(this.beat * 71) * 0.4, Math.cos(this.beat * 58), 0).multiplyScalar(by));
    this.camera.quaternion.copy(this.facing(this.now));
    this.camera.updateMatrixWorld();
    this.camera.matrixWorldInverse.copy(this.camera.matrixWorld).invert();
  }

  update(seconds: number): boolean {
    const k = this.hold, decay = Math.exp(-k * seconds);
    const drift = (at: number, speed: number, goal: number): [number, number] => {
      const off = at - goal, push = (speed + k * off) * seconds;
      return [goal + (off + push) * decay, (speed - k * push) * decay];
    };
    for (const axis of ["x", "y", "z"] as const) [this.now.eye[axis], this.speed.eye[axis]] = drift(this.now.eye[axis], this.speed.eye[axis], this.goal.eye[axis]);
    [this.now.yaw, this.speed.yaw] = drift(this.now.yaw, this.speed.yaw, this.goal.yaw);
    [this.now.pitch, this.speed.pitch] = drift(this.now.pitch, this.speed.pitch, this.goal.pitch);
    this.apply(seconds);
    return this.now.eye.distanceTo(this.goal.eye) > 0.004 || Math.abs(this.now.yaw - this.goal.yaw) + Math.abs(this.now.pitch - this.goal.pitch) > 0.0002;
  }

  get place() { return { x: this.middle.x, wide: this.reach * 0.66 }; }
}
