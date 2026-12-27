import { BoxGeometry, type BufferGeometry, Color, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from "three";
import { dice } from "./parts";
import { studGeometry } from "./shapes";
import { handOver, softBox, weld } from "./soft";

const merged = (parts: BufferGeometry[], color: string, roughness = 0.4) => new Mesh(handOver(weld(parts)), new MeshStandardMaterial({ color: new Color(color), roughness }));

/** A cloud, in big bricks with their studs showing. */
function cloud(seed: number): Mesh {
  const roll = dice(seed), parts: BufferGeometry[] = [];
  const slab = (w: number, d: number, x: number, y: number, z: number) => {
    parts.push(softBox(w, 3, d, 0.25).translate(x, y, z));
    for (let i = 1.5; i < w; i += 3) for (let j = 1.5; j < d; j += 3) parts.push(studGeometry(false).scale(3, 3, 3).translate(x - w / 2 + i, y + 1.5, z - d / 2 + j));
  };
  const wide = 15 + Math.floor(roll() * 4) * 3;
  slab(wide, 9, 0, 0, 0); slab(wide - 6, 6, (roll() - 0.5) * 5, 3, 0); slab(6, 6, (roll() - 0.5) * 9, 6, 0);
  return merged(parts, "#dcecfb", 0.7);
}

/** A balloon, striped, in rings that get wider and then narrower again. */
function balloon(a: string, b: string): Group {
  const root = new Group(), rings = [2.4, 3.8, 5.2, 6.1, 6.5, 6.4, 5.7, 4.5, 2.8], one: BufferGeometry[] = [], two: BufferGeometry[] = [];
  rings.forEach((r, i) => (i % 2 ? one : two).push(new CylinderGeometry(r, r, 1.6, 20).translate(0, 6 + i * 1.6, 0)));
  for (let i = 0; i < 10; i++) { const turn = (i / 10) * Math.PI * 2; one.push(studGeometry(false).scale(2, 2, 2).translate(Math.cos(turn) * 1.8, 6 + rings.length * 1.6 - 0.8, Math.sin(turn) * 1.8)); }
  const ropes = [-1.1, 1.1].flatMap((x) => [-1.1, 1.1].map((z) => new BoxGeometry(0.16, 4, 0.16).translate(x, 3.4, z)));
  root.add(merged(one, a), merged(two, b), merged([softBox(3, 2, 3, 0.15).translate(0, 0.6, 0)], "#8a5230"), merged(ropes, "#f6f6f2"));
  return root;
}

const GULLS = 9;

/** What is up there: clouds going by, balloons, and gulls over the beach. */
export class Sky {
  readonly root = new Group();
  private readonly clouds: { mesh: Mesh; x: number; speed: number }[] = [];
  private readonly balloons: { root: Group; x: number; y: number; z: number }[] = [];
  private readonly gulls: InstancedMesh;
  private time = 0;

  constructor(private readonly w: number, d: number) {
    // Low, and off to the sides, where they are on the horizon but not behind the name.
    ([[-0.22, 17, -74], [-0.02, 24, -120], [1.04, 20, -96], [1.26, 15, -52], [0.94, 34, -170], [0.08, 36, -190], [-0.34, 13, 40], [1.36, 18, 60]] as const).forEach(([x, y, z], i) => {
      const mesh = cloud(i + 3);
      mesh.position.set(0, y, z);
      mesh.scale.setScalar(1 + (i % 3) * 0.35);
      this.clouds.push({ mesh, x: x * w, speed: 0.7 + (i % 4) * 0.35 });
      this.root.add(mesh);
    });
    ([["#e8418f", "#f6f6f2", -0.02, 12, -26], ["#f4b52e", "#1f7f92", 1.05, 16, 10], ["#c92a22", "#f4b52e", 1.0, 9, d * 0.96]] as const).forEach(([a, b, x, y, z]) => { const root = balloon(a, b); this.balloons.push({ root, x: x * w, y, z }); this.root.add(root); });
    const wing = new BoxGeometry(1.7, 0.12, 0.6).translate(0.85, 0, 0);
    this.gulls = new InstancedMesh(wing, new MeshStandardMaterial({ color: "#f6f6f2", roughness: 0.5 }), GULLS * 2);
    this.gulls.frustumCulled = false;
    this.root.add(this.gulls);
    this.shore = d;
  }
  private readonly shore: number;

  update(seconds: number) {
    const t = this.time += seconds, { w } = this;
    for (const c of this.clouds) c.mesh.position.x = c.x + Math.sin(t * 0.02 * c.speed) * 14;
    this.balloons.forEach(({ root, x, y, z }, i) => { root.position.set(x + Math.sin(t * 0.11 + i * 2) * 7, y + Math.sin(t * 0.5 + i) * 1.3, z); root.rotation.y = t * 0.12 + i; root.rotation.z = Math.sin(t * 0.6 + i) * 0.03; });
    const m = new Matrix4(), body = new Quaternion(), flap = new Quaternion(), p = new Vector3(), one = new Vector3(1, 1, 1), up = new Vector3(0, 1, 0), along = new Vector3(0, 0, 1);
    for (let i = 0; i < GULLS; i++) {
      const wide = 16 + (i % 3) * 9, turn = t * (0.34 + (i % 4) * 0.05) + i * 2.1, cx = w * (0.24 + (i % 3) * 0.26), beat = Math.sin(t * 7 + i * 1.7) * (Math.sin(t * 0.8 + i) > -0.2 ? 0.55 : 0.12);
      p.set(cx + Math.cos(turn) * wide, 12 + (i % 4) * 2 + Math.sin(t * 0.7 + i) * 1.5, this.shore - 16 + Math.sin(turn) * wide * 0.5);
      body.setFromAxisAngle(up, -turn);
      for (const side of [0, 1]) this.gulls.setMatrixAt(i * 2 + side, m.compose(p, body.clone().multiply(flap.setFromAxisAngle(up, side * Math.PI)).multiply(new Quaternion().setFromAxisAngle(along, 0.18 + beat)), one));
    }
    this.gulls.instanceMatrix.needsUpdate = true;
  }

  dispose() { this.root.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); (o.material as MeshStandardMaterial).dispose(); } }); }
}
