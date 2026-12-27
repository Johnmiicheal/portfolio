import { BoxGeometry, type BufferGeometry, Euler, Group, type Material, Mesh, MeshStandardMaterial, Quaternion, Vector3 } from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { melt, tinted } from "./mould";
import { studGeometry } from "./shapes";
import { softBox } from "./soft";

const PAINT = { skin: "#7a4527", hair: "#17110e", fade: "#3a241a", teal: "#1f6f86", white: "#f4f4f0", black: "#15171a", trousers: "#1c2740", olive: "#6f7444", strap: "#575c34", maroon: "#6d2230", sole: "#d9d9d2" };
type Paint = keyof typeof PAINT;

/** The glasses from the photo. One letter is one square of plastic. */
const SHADES = ["kkkkkkkkkkkkkkk", ".kwkwkk.kwkwkk.", ".kkwkwk.kkwkwk.", "..kkkk...kkkk.."];
const PIXEL = 0.122;

const AIM = new Quaternion(), OTHER = new Quaternion(), TURN = new Euler();

type Limb = { group: Group; home: Vector3 };
const box = (w: number, h: number, d: number, x: number, y: number, z: number, r = 0.06) => (r > 0.12 ? new RoundedBoxGeometry(w, h, d, 2, r) : r ? softBox(w, h, d, r) : new BoxGeometry(w, h, d)).translate(x, y, z);

/** Johnmicheal, as a figure of his own: teal jumper, white collar, black tie, and those glasses. Feet at 0, facing +z. */
export class Figure {
  readonly root = new Group();
  private readonly tilt = new Group();
  private readonly limbs: Record<"head" | "torso" | "pack" | "armL" | "armR" | "legL" | "legR", Limb>;
  private stride = 0;
  private built = 1;
  private readonly scatter = new Map<Limb, { from: Vector3; spin: Quaternion }>();
  private squash = 0;
  private kicking = 0;
  private waving = 0;
  private slid = 0;
  private lean = 0;
  private idle = 0;
  /** From standing in the water to swimming along it, and how far through a stroke. */
  private crawl = 0;
  private stroke = 0;

  constructor() {
    this.root.add(this.tilt);
    const studs = [-0.4, 0.4].flatMap((x) => [-0.36, 0.36].map((z) => studGeometry(true).scale(0.95, 0.9, 0.95).translate(x, 1.72, z)));
    const pixels = (letter: string) => SHADES.flatMap((row, y) => [...row].flatMap((c, x) => c === letter ? [box(PIXEL, PIXEL, 0.13, (x - 7) * PIXEL, 0.88 - y * PIXEL, 0.8, 0)] : []));
    const leg = (x: number) => this.limb([x, 1.7, 0], {
      trousers: [box(0.86, 1.3, 1, 0, -0.62, 0)], white: [box(0.88, 0.34, 1.3, 0, -1.42, 0.12, 0.1)], sole: [box(0.9, 0.12, 1.34, 0, -1.6, 0.12, 0.03)],
    });
    const arm = (side: 1 | -1) => this.limb([side * 1.2, 3.18, 0], {
      teal: [box(0.56, 1.18, 0.7, side * 0.1, -0.45, 0, 0.12)], white: [box(0.6, 0.14, 0.74, side * 0.1, -1.08, 0, 0.03)], skin: [box(0.5, 0.46, 0.56, side * 0.1, -1.34, 0.03, 0.14)],
    });
    this.limbs = {
      legL: leg(-0.48), legR: leg(0.48), armL: arm(-1), armR: arm(1),
      torso: this.limb([0, 1.7, 0], {
        trousers: [box(1.9, 0.36, 1.08, 0, 0.12, 0)], teal: [box(2.02, 1.5, 1.14, 0, 0.98, 0, 0.14)],
        white: [box(1.06, 0.2, 0.3, 0, 1.72, 0.44, 0.04), box(0.3, 0.34, 0.12, -0.26, 1.56, 0.56, 0.03), box(0.3, 0.34, 0.12, 0.26, 1.56, 0.56, 0.03)],
        black: [box(0.24, 0.2, 0.14, 0, 1.6, 0.6, 0.03), box(0.18, 0.42, 0.08, 0, 1.32, 0.6, 0.02)],
        strap: [box(0.24, 1.3, 0.1, -0.72, 1.06, 0.57, 0.03), box(0.24, 1.3, 0.1, 0.72, 1.06, 0.57, 0.03), box(0.24, 0.1, 1.2, -0.72, 1.72, 0, 0.03), box(0.24, 0.1, 1.2, 0.72, 1.72, 0, 0.03)],
      }),
      pack: this.limb([0, 2.62, -0.92], { olive: [box(1.5, 1.45, 0.66, 0, 0, 0, 0.14)], strap: [box(1.56, 0.42, 0.72, 0, 0.56, 0, 0.1)], maroon: [box(1, 0.55, 0.2, 0, -0.3, -0.36, 0.06)], white: [box(0.16, 0.16, 0.06, 0, 0.42, -0.38, 0.02)] }),
      head: this.limb([0, 3.42, 0], {
        skin: [box(1.72, 1.36, 1.5, 0, 0.68, 0, 0.26), box(0.16, 0.34, 0.34, -0.9, 0.7, 0.02, 0.05), box(0.16, 0.34, 0.34, 0.9, 0.7, 0.02, 0.05)],
        fade: [box(1.75, 0.34, 1.3, 0, 1.14, -0.13, 0.08)], hair: [box(1.78, 0.46, 1.58, 0, 1.5, -0.01, 0.2), box(0.62, 0.07, 0.06, 0, 0.36, 0.76, 0), ...studs],
        black: [...pixels("k"), box(0.08, 0.12, 0.9, -0.9, 0.88, 0.4, 0), box(0.08, 0.12, 0.9, 0.9, 0.88, 0.4, 0), box(0.44, 0.06, 0.04, 0, 0.22, 0.76, 0)], white: pixels("w"),
      }),
    };
  }

  /** The same plastic, lit from inside: every part gives off its own colour, warmed up a little. Made the first time it is needed. */
  private glow: { material: MeshStandardMaterial; amount: { value: number } } | null = null;
  private plain: Material | null = null;
  /** How big he is, as a multiple of his size, and how lit up, from 0 to 1. */
  power(size: number, lit: number) {
    this.root.scale.setScalar(size);
    if (lit > 0.001 && !this.glow) {
      const amount = { value: 0 }, material = new MeshStandardMaterial({ vertexColors: true, roughness: 0.3 });
      material.onBeforeCompile = (shader) => {
        shader.uniforms.glow = amount;
        shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float glow;")
          .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += (vColor.rgb * 0.6 + vec3(0.1, 0.08, 0.03)) * glow;");
      };
      this.glow = { material, amount };
    }
    if (this.glow) this.glow.amount.value = lit;
    this.root.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      this.plain ??= o.material as Material;
      const wear = lit > 0.001 ? this.glow!.material : this.plain;
      if (o.material !== wear) o.material = wear;
    });
  }

  private limb([x, y, z]: [number, number, number], made: Partial<Record<Paint, BufferGeometry[]>>): Limb {
    const group = new Group(), home = new Vector3(x, y, z);
    group.add(tinted((Object.entries(made) as [Paint, BufferGeometry[]][]).map(([paint, parts]) => [PAINT[paint], parts] as const)));
    group.position.copy(home);
    this.tilt.add(group);
    return { group, home };
  }

  /** Falls apart and snaps back together. */
  assemble() {
    this.built = 0;
    for (const limb of Object.values(this.limbs)) this.scatter.set(limb, {
      from: new Vector3((Math.random() - 0.5) * 9, 5 + Math.random() * 7, (Math.random() - 0.5) * 9),
      spin: new Quaternion().random(),
    });
  }
  land(hard: number) { this.squash = Math.min(0.32, hard * 0.012); }
  boot() { this.kicking = 1; }
  /** An arm in the air, for a second or so. */
  wave() { this.waving = 1.3; }
  get whole() { return this.built >= 1; }

  /** Says whether it is still moving, so the page knows to draw it. */
  update(seconds: number, at: { x: number; y: number; z: number; facing: number; speed: number; grounded: boolean; rising: number; /** At the wheel, and how far it is turned. */ steering?: number; /** On a bench, taking it easy. */ sitting?: boolean; /** How deep in the water, from 0 on the beach to 1 up to the neck. */ swimming?: number; /** Going in feet first. */ sliding?: boolean; /** How far back the foot is, from 0 to 1. */ winding?: number }): void {
    const { head, torso, pack, armL, armR, legL, legR } = this.limbs, go = Math.min(1, at.speed / 13);
    this.root.position.set(at.x, at.y, at.z);
    this.root.rotation.y = at.facing;
    this.stride += at.speed * seconds * 0.82;
    this.idle += seconds;
    this.squash *= Math.exp(-11 * seconds);
    this.kicking = Math.max(0, this.kicking - seconds * 3.4);
    this.lean += ((at.grounded ? go * 0.13 : 0.05) - this.lean) * (1 - Math.exp(-10 * seconds));

    const swing = Math.sin(this.stride) * go, bob = Math.abs(Math.cos(this.stride)) * go * 0.16, breathe = Math.sin(this.idle * 1.9) * 0.02 * (1 - go);
    const air = at.grounded ? 0 : 1, up = Math.max(-1, Math.min(1, at.rising / 18));
    this.tilt.rotation.x = this.lean;
    this.tilt.position.y = at.grounded ? bob : 0;
    this.tilt.scale.set(1 + this.squash * 0.5, 1 - this.squash, 1 + this.squash * 0.5);
    legL.group.rotation.x = air ? 0.5 + up * 0.35 : swing * 0.95;
    legR.group.rotation.x = air ? -0.35 - up * 0.25 : -swing * 0.95;
    if (at.winding) legR.group.rotation.x += (1.15 - legR.group.rotation.x) * Math.min(1, at.winding * 1.6);
    if (this.kicking) legR.group.rotation.x = -Math.sin(this.kicking * Math.PI) * 1.7;
    armL.group.rotation.set(air ? -2.2 - up * 0.5 : -swing * 0.85, 0, -0.08 - go * 0.05 - air * 0.4);
    armR.group.rotation.set(air ? -2.2 - up * 0.5 : swing * 0.85, 0, 0.08 + go * 0.05 + air * 0.4);
    this.waving = Math.max(0, this.waving - seconds);
    if (this.waving) armR.group.rotation.set(0, 0, 2.6 + Math.sin(this.idle * 14) * 0.3);
    torso.group.rotation.y = swing * 0.09;
    pack.group.position.copy(pack.home).setY(pack.home.y + breathe + bob * 0.4);
    // Chin up, so you can see the glasses from above.
    head.group.rotation.set(-0.24 - this.lean * 0.7, -swing * 0.05, Math.sin(this.stride) * go * 0.03);
    head.group.position.copy(head.home).setY(head.home.y + breathe);

    this.slid += ((at.sliding ? 1 : 0) - this.slid) * (1 - Math.exp(-(at.sliding ? 20 : 11) * seconds));
    if (this.slid > 0.02) {
      const s = this.slid;
      this.tilt.rotation.x = this.lean * (1 - s) - 1.15 * s; this.tilt.position.y += 0.4 * s;
      legL.group.rotation.x = -0.4 * s; legR.group.rotation.x = 0.15 * s;
      armL.group.rotation.set(0.9 * s, 0, -0.08 - 0.7 * s); armR.group.rotation.set(0.9 * s, 0, 0.08 + 0.7 * s);
      head.group.rotation.x = 0.4 * s;
    }

    pack.group.visible = at.steering === undefined && !at.sitting;
    if (at.sitting) {
      // Swings his feet, looks around.
      this.tilt.rotation.x = -0.06;
      legL.group.rotation.x = -1.45 + Math.max(0, Math.sin(this.idle * 1.7)) * 0.32; legR.group.rotation.x = -1.45 + Math.max(0, -Math.sin(this.idle * 1.7)) * 0.32;
      armL.group.rotation.set(-0.5, 0, -0.12); armR.group.rotation.set(-0.5, 0, 0.12);
      head.group.rotation.set(-0.12, Math.sin(this.idle * 0.45) * 0.5, 0);
    }
    // In deep water he lies down and swims when he is going somewhere, and stands up in it when he isn't.
    const wet = at.swimming ?? 0;
    this.crawl += ((wet > 0.75 ? Math.min(1, at.speed / 5) : 0) - this.crawl) * (1 - Math.exp(-4.5 * seconds));
    this.tilt.position.z = 0;
    if (wet > 0.001) {
      const { crawl } = this, mix = (a: number, b: number) => a + (b - a) * crawl, beat = this.stroke += seconds * mix(2.3, 6.4), bob = Math.sin(this.idle * 2.1) * 0.1;
      this.root.position.y -= wet * mix(2.45 + bob, 0.95 + bob * 0.5);
      this.tilt.rotation.set(wet * mix(0.08, 1.2), 0, Math.sin(beat) * 0.12 * crawl);
      this.tilt.position.set(0, 0, -1.7 * crawl);
      // Round and round for the crawl, and out to the sides to stay up.
      const scull = Math.sin(beat) * 0.35;
      for (const [arm, side, turn] of [[armL, -1, beat], [armR, 1, beat + Math.PI]] as const) {
        const still = [-0.7 + scull * 0.5, side * (0.95 + scull * 0.4)] as const, round = Math.atan2(Math.sin(turn), Math.cos(turn));
        arm.group.quaternion.slerp(AIM.setFromEuler(TURN.set(still[0], 0, still[1])).slerp(OTHER.setFromEuler(TURN.set(round, 0, side * 0.22)), crawl), wet);
      }
      legL.group.rotation.x = Math.sin(beat * 2.2) * mix(0.3, 0.36) * wet; legR.group.rotation.x = -legL.group.rotation.x;
      head.group.rotation.set(-0.24 - wet * mix(0.02, 0.85), 0, 0);
    }
    if (at.steering !== undefined) {
      this.tilt.rotation.x = 0;
      legL.group.rotation.x = legR.group.rotation.x = -1.5;
      armL.group.rotation.set(-1.2 + at.steering * 0.4, 0, 0.3); armR.group.rotation.set(-1.2 - at.steering * 0.4, 0, -0.3);
      head.group.rotation.set(0.04, at.steering * 0.35, at.steering * -0.08);
    }

    if (this.built < 1) {
      this.built = Math.min(1, this.built + seconds * 1.35);
      let i = 0;
      for (const limb of [legL, legR, torso, pack, armL, armR, head]) {
        const t = Math.max(0, Math.min(1, (this.built * 1.9 - i++ * 0.15) / 1)), ease = t === 1 ? 1 : t * t * (2.6 * t - 1.6), { from, spin } = this.scatter.get(limb)!;
        limb.group.position.lerpVectors(from, limb.home, ease);
        limb.group.quaternion.slerpQuaternions(spin, new Quaternion(), Math.min(1, t * 1.15));
      }
    } else for (const limb of [legL, legR, torso, armL, armR]) limb.group.position.copy(limb.home);
  }

  dispose() { melt(this.root); this.glow?.material.dispose(); }
}
