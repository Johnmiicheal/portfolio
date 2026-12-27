import { CanvasTexture, CircleGeometry, Group, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, RingGeometry, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace, Vector3 } from "three";
import { SQUAD } from "./folk";
import { BOX, GOAL, MIDDLE, PITCH } from "./liverpool";
import { tinted } from "./mould";
import { PLATE } from "./parts";
import { weld } from "./soft";
import { fitText } from "../fit-text";

const THIN = 0.34, FLAT = -Math.PI / 2;

/** Every line on the pitch, painted on in one go. The curves are curves, however square the grass is. */
export function markings(): Mesh {
  const { x, z, w, d } = PITCH, cx = MIDDLE.x, cz = MIDDLE.z;
  const strip = (x0: number, z0: number, x1: number, z1: number) => new PlaneGeometry(x1 - x0, z1 - z0).rotateX(FLAT).translate((x0 + x1) / 2, 0, (z0 + z1) / 2);
  const box = (x0: number, z0: number, x1: number, z1: number) => [strip(x0, z0, x1, z0 + THIN), strip(x0, z1 - THIN, x1, z1), strip(x0, z0 + THIN, x0 + THIN, z1 - THIN), strip(x1 - THIN, z0 + THIN, x1, z1 - THIN)];
  const arc = (ax: number, az: number, r: number, from: number, by: number) => new RingGeometry(r - THIN, r, Math.ceil(by * 14), 1, from, by).rotateX(FLAT).translate(ax, 0, az);
  const dot = (ax: number, az: number) => new CircleGeometry(0.42, 18).rotateX(FLAT).translate(ax, 0, az);
  const open = Math.acos((BOX.deep - BOX.spot) / BOX.round);
  const lines = weld([
    ...box(x, z, x + w, z + d), strip(cx - THIN / 2, z + THIN, cx + THIN / 2, z + d - THIN), arc(cx, cz, BOX.round, 0, Math.PI * 2), dot(cx, cz),
    // The same at both ends, the other way round.
    ...[0, 1].flatMap((end) => {
      const line = end ? x + w : x, into = (by: number) => (end ? line - by : line + by), span = (deep: number, half: number) => box(Math.min(line, into(deep)), cz - half, Math.max(line, into(deep)), cz + half);
      return [...span(BOX.deep, BOX.half), ...span(BOX.six, BOX.near), dot(into(BOX.spot), cz), arc(into(BOX.spot), cz, BOX.round, (end ? Math.PI : 0) - open, open * 2)];
    }),
    ...([[x, z, -1], [x, z + d, 0], [x + w, z + d, 1], [x + w, z, 2]] as const).map(([ax, az, quarter]) => arc(ax, az, 1.5, (quarter * Math.PI) / 2, Math.PI / 2)),
  ]);
  const mesh = new Mesh(lines, new MeshStandardMaterial({ color: "#ffffff", roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
  mesh.position.y = 3 * PLATE + 0.012;
  mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
  return mesh;
}

/** The ball. In the snow it is the orange one, or nobody would find it. */
export function football(big: number, snowy: boolean): Mesh {
  const patches = new SphereGeometry(1, 5, 4).toNonIndexed().getAttribute("position"), spots = new Map<string, Vector3>();
  for (let i = 0; i < patches.count; i++) { const p = new Vector3().fromBufferAttribute(patches, i); spots.set(p.toArray().map((v) => v.toFixed(1)).join(), p); }
  return tinted([[snowy ? "#ff7a18" : "#f6f6f2", [new SphereGeometry(big, 22, 16)]], ["#1d2126", [...spots.values()].map((p) => new SphereGeometry(0.25, 8, 6).translate(...p.multiplyScalar(big * 0.76).toArray()))]]);
}

function drawing(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const texture = new CanvasTexture(c);
  texture.colorSpace = SRGBColorSpace; texture.anisotropy = 8;
  return texture;
}

/** What is on their backs, and the names over the heads of the ones you know. */
export class Shirts {
  readonly root = new Group();
  private readonly all: { back: Mesh<PlaneGeometry, MeshStandardMaterial>; tag: Sprite | null }[];
  private readonly flip = new Matrix4().makeRotationY(Math.PI).setPosition(0, 0.82, -0.512);

  constructor(font: string) {
    this.all = SQUAD.map(({ name, number }) => {
      const back = new Mesh(new PlaneGeometry(1.5, 1.42), new MeshStandardMaterial({ transparent: true, roughness: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, map: drawing(256, 242, (g) => {
        g.fillStyle = "#fff"; g.textAlign = "center";
        if (name) { g.font = `54px ${font}`; g.fillText(name.toUpperCase(), 128, 62, 236); }
        g.font = `190px ${font}`; g.fillText(String(number), 128, name ? 206 : 186);
      }) }));
      back.matrixAutoUpdate = false;
      this.root.add(back);
      if (!name) return { back, tag: null };
      // The same white tile as every other name on the island, held up over his head.
      const wide = 60 + name.length * 34, tag = new Sprite(new SpriteMaterial({ transparent: true, map: drawing(wide, 96, (g) => {
        g.fillStyle = "#d2d2c9"; g.fillRect(0, 8, wide, 78); g.fillStyle = "#fff"; g.fillRect(0, 0, wide, 76); g.fillStyle = "#1a1a18"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `76px ${font}`; fitText(g, name, wide / 2, 42, wide - 24);
      }) }));
      tag.scale.set((wide / 96) * 1.5, 1.5, 1);
      this.root.add(tag);
      return { back, tag };
    });
  }

  /** Puts them where the shirts are. One name can be lit up. */
  wear(shirts: readonly Matrix4[], lit: number | null) {
    this.all.forEach(({ back, tag }, i) => {
      back.matrix.multiplyMatrices(shirts[i]!, this.flip); back.matrixWorldNeedsUpdate = true;
      if (!tag) return;
      tag.position.setFromMatrixPosition(shirts[i]!).y += 4.6;
      tag.material.color.set(i === lit ? "#ffd23c" : "#ffffff");
    });
  }

  dispose() { for (const { back, tag } of this.all) { back.geometry.dispose(); for (const m of [back.material, tag?.material]) { m?.map?.dispose(); m?.dispose(); } } }
}

/** How high the underside of the bar is over the grass. */
export const BAR = GOAL.high * PLATE;
