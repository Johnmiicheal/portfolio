import {
  BackSide, BatchedMesh, BoxGeometry, type BufferGeometry, Color, DepthFormat, DepthTexture, DirectionalLight, Fog, InstancedMesh, LessEqualCompare, LinearFilter, type Material, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, NeutralToneMapping, type Object3D, PCFShadowMap, PlaneGeometry, PMREMGenerator, Quaternion, RedFormat, Scene, ShadowMaterial, Sphere, UnsignedShortType, Vector2, Vector3, WebGLRenderer, WebGLRenderTarget,
} from "three";
import { letters } from "./letters";
import type { Shift } from "./opening";
import { type Color as Paint, COLORS, dice, PLATE } from "./parts";
import { Post, toolsFor } from "./post";
import { printTexture, stampTexture } from "./prints";
import type { Quality } from "./quality";
import type { Rig } from "./rig";
import { type Detail, type Finish, forget, type Form, formOf, keyOf, piecesOf, shadowOf, studGeometry } from "./shapes";
import { handOver, softBoxes, weld } from "./soft";
import type { SetId, Town } from "./town";
import type { GpuClock } from "./gauges";
import { studio } from "./studio";
import { frost, type Weather, type WeatherLook } from "./weather";
import { type Brick, middle, type Spot, yaw } from "./world";

/** `page` is the blue behind everything as it is shown, and `table` is what turns into it on the way to the screen. */
export type Look = { sea: string; table: string; page: string };
/** One for the names of things and one for what is said about them. */
export type Fonts = { label: string; text: string };

const ONE = new Vector3(1, 1, 1);
const CHUNK = 24;
/** Bigger than this many dots across, a stud gets its soft edge and stamp. Smaller than the other, it is a pentagon and nobody knows. */
const FINE = 36, ROUGH = 13;
/** A row of studs this many dots high has gone flat. Any flatter and it would only flicker. */
const FLAT = 1, FULL = 2.4;
/** Over the same stretch the sea turns into sky, so there is no edge to the world. */
const HAZE = "0.6, 2.8";
/** The open sea is all studs and nothing else, so there they go sooner: at this many dots across. That is the map, not a walk on the beach. */
const CALM = 7;
/** How bright the sun and the room are in fine weather, and what grey cloud and a lightning flash are. */
const LIT = { sun: 2.7, room: 0.75 }, CLOUD = new Color("#7d8fa6"), FLASH = new Color("#eef4ff");
/** What the weather leaves on things. */
type Lies = Pick<Weather, "depth" | "wet">;
/** How much of the grass and of the roofs is white in the end. Not all of it, or nobody could tell one roof from another. */
const LYING = { lawn: 0.62, roof: 0.7 };
/** Near enough, in studs, to look into a brick that lies on its back. */
const BESIDE = 75;

/** Lets the page do whatever else it wants to, if it has been kept waiting. */
export function breather(most = 10) {
  let since = performance.now();
  return async () => { if (performance.now() - since < most) return; await new Promise<void>((go) => setTimeout(go)); since = performance.now(); };
}

/** Bricks of one material, drawn together. */
class Batch {
  mesh!: BatchedMesh;
  private readonly wanted = new Map<string, BufferGeometry>();
  private readonly ids = new Map<string, number>();
  instances = 0;
  constructor(readonly material: Material) {}
  want(name: string, g: BufferGeometry) { this.wanted.set(name, g); }
  build() {
    let vertices = 0, indices = 0;
    for (const g of this.wanted.values()) { vertices += g.getAttribute("position").count; indices += g.index!.count; }
    this.mesh = new BatchedMesh(Math.max(1, this.instances), Math.max(3, vertices), Math.max(3, indices), this.material);
    this.mesh.sortObjects = false;
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
    // Their sizes have to be known before the shapes themselves are handed over.
    for (const [name, g] of this.wanted) { const id = this.mesh.addGeometry(g); this.ids.set(name, id); this.mesh.getBoundingSphereAt(id, new Sphere()); }
    if (this.wanted.size) handOver(this.mesh.geometry);
    this.wanted.clear();
    return this.mesh;
  }
  id = (name: string) => this.ids.get(name)!;
}

type Slot = { batch: Batch; instance: number; piece: number; color: Color };
/** How a brick is drawn: its pieces, its shape, and which version of the shape it has on. */
type Worn = { slots: Slot[]; form: string; quarters: Quaternion; finish: Finish; shape: string; lot: Lot; shadow: number };
/** Bricks that stand together, and so are near or far together. */
type Lot = { at: Vector3; bricks: Brick[]; near: boolean };

export class Stage {
  readonly renderer: WebGLRenderer;
  readonly scene = new Scene();
  /** What draws it, for guessing how fast that is. */
  readonly card: string;
  private readonly worn = new Map<Brick, Worn>();
  private readonly lots: Lot[] = [];
  private readonly inked: { brick: Brick; mesh: Mesh; local: Matrix4 }[] = [];
  private readonly sun = new DirectionalLight(0xfff4e6, LIT.sun);
  private readonly ghosts: Mesh[] = [];
  private readonly ghostInk = new MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false });
  private readonly studs: InstancedMesh[] = [];
  private readonly studShapes = { near: weld([studGeometry(true)]), far: weld([studGeometry(false)]), tiny: weld([studGeometry(false, 5)]) };
  /** How many dots a stud's width is from one stud away. The studs flatten out by it. */
  private readonly dots = { value: 1 };
  private readonly shade = new Batch(new MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  private post: Post | null = null;
  private quality: Quality;
  private wide = 1;
  private high = 1;
  private ratio = 1;
  private frame = 0;
  private closed = false;

  constructor(canvas: HTMLCanvasElement, private readonly bricks: readonly Brick[], private readonly rig: Rig, private readonly look: Look, quality: Quality) {
    const renderer = this.renderer = new WebGLRenderer({ canvas, powerPreference: "high-performance", antialias: false, stencil: false });
    this.quality = quality;
    // Asking whether each one worked means waiting for it. They were all checked long ago.
    renderer.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
    renderer.toneMapping = NeutralToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    const gl = renderer.getContext(), more = gl.getExtension("WEBGL_debug_renderer_info");
    this.card = String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    this.scene.environment = studio(renderer);
    this.scene.environmentIntensity = LIT.room;
    this.scene.background = new Color(look.table);
    this.backdrop.set(look.table); this.sky.set(look.table);
    // Always there, so turning it up or down never has to build a shader again. Clear weather keeps it past the edge of the world.
    this.scene.fog = new Fog(this.sky, 1e5, 2e5);
    const { sun, scene } = this;
    sun.castShadow = true;
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.03;
    sun.shadow.radius = 3;
    scene.add(sun, sun.target);
  }

  /** Builds everything that is made of bricks, a little at a time, ready for whatever the weather leaves on it. */
  async build(town: Town, fonts: Fonts, weather: Lies) {
    const stamp = stampTexture(fonts.label), pressed = { normalMap: stamp, normalScale: new Vector2(0.55, 0.55) }, breathe = breather(), plastic = new MeshStandardMaterial({ roughness: 0.3, ...pressed });
    frost(plastic, weather, { cover: LYING.roof });
    this.setGround(town, pressed, weather);
    await breathe();
    await this.setBricks({
      plastic: new Batch(plastic),
      glass: new Batch(new MeshStandardMaterial({ roughness: 0.06, transparent: true, opacity: 0.55, ...pressed })),
      glow: new Batch(new MeshStandardMaterial({ roughness: 0.5, emissive: new Color("#ffb84d"), emissiveIntensity: 0.55, ...pressed })),
    }, breathe);
    await breathe();
    this.setInk(fonts);
    forget();
  }

  private setGround(town: Town, pressed: { normalMap: ReturnType<typeof stampTexture>; normalScale: Vector2 }, weather: Lies) {
    const { ground, sea: { x0, x1, z0, z1 } } = town, { look, scene } = this, w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, roll = dice(8);
    // Only the shadows on the table are drawn. The rest is the background, so it runs into the distance without an edge.
    const table = new Mesh(new PlaneGeometry(1200, 1200).rotateX(-Math.PI / 2), new ShadowMaterial({ color: "#062444", opacity: 0.38 }));
    table.position.set(cx, -PLATE, cz);
    const deep = new MeshStandardMaterial({ color: look.sea, roughness: 0.3 }), { sky } = this;
    // Where its studs have gone flat it turns into sky, so there is no edge to the world.
    deep.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { dots: this.dots, sky: { value: sky } });
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 spot;").replace("#include <begin_vertex>", "#include <begin_vertex>\nspot = (modelMatrix * vec4(position, 1.0)).xyz;");
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 spot;\nuniform float dots;\nuniform vec3 sky;")
        .replace("#include <opaque_fragment>", `vec3 away = spot - cameraPosition;\noutgoingLight = mix(sky, outgoingLight, smoothstep(${HAZE}, dots * abs(away.y) / dot(away, away)));\n#include <opaque_fragment>`);
    };
    const sea = new Mesh(handOver(softBoxes([{ size: [w, PLATE, d], at: [cx, -PLATE / 2, cz] }], 0.12, "sunk")), deep);
    sea.castShadow = true;

    // The land, in plates you can see the seams between.
    const tint = new Color(), slabs = ground.slabs((c) => c.smooth ? 4 : 16, (a, b) => a.level === b.level && a.color === b.color && a.smooth === b.smooth).map(({ x, z, w: sw, d: sd, cell }) => {
      const high = cell.level * PLATE;
      const { r, g, b } = tint.set(COLORS[cell.color]).multiplyScalar(0.95 + roll() * 0.09);
      return { size: [sw - 0.03, high, sd - 0.03], at: [x + sw / 2, high / 2, z + sd / 2], color: [r, g, b], rough: !cell.smooth } as const;
    });
    const land = new Mesh(handOver(softBoxes(slabs, 0.045, "sunk")), new MeshStandardMaterial({ vertexColors: true, roughness: 0.34 }));
    frost(land.material, weather, { cover: LYING.lawn, lawn: true, cleared: true });
    for (const mesh of [table, sea, land]) { mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.updateMatrix(); scene.add(mesh); }

    // Its studs, in squares, so the ones out of sight cost nothing.
    const plastic = new MeshStandardMaterial({ roughness: 0.34, ...pressed }), water = new MeshStandardMaterial({ roughness: 0.34, color: look.sea, ...pressed }), m = new Matrix4(), blue = new Color(look.sea);
    plastic.onBeforeCompile = this.sink; water.onBeforeCompile = this.sink; water.defines = { ...water.defines, CALM: CALM.toFixed(1) };
    frost(plastic, weather, { cover: LYING.lawn, lawn: true });
    // Every square of open sea is the same one, so they share a single list of studs.
    let open: InstancedMesh | null = null;
    for (let sz = z0; sz < z1; sz += CHUNK) for (let sx = x0; sx < x1; sx += CHUNK) {
      const spots: { x: number; z: number; y: number; color: Paint | null }[] = [];
      for (let z = 0; z < CHUNK; z++) for (let x = 0; x < CHUNK; x++) { const c = ground.at(sx + x, sz + z); if (!c?.smooth) spots.push({ x, z, y: (c?.level ?? 0) * PLATE, color: c?.color ?? null }); }
      if (!spots.length) continue;
      const wet = spots.length === CHUNK * CHUNK && spots.every((s) => !s.color), mesh: InstancedMesh = new InstancedMesh(this.studShapes.far, wet ? water : plastic, wet && open ? 0 : spots.length);
      if (wet && open) { mesh.count = open.count; mesh.instanceMatrix = open.instanceMatrix; mesh.boundingSphere = open.boundingSphere; }
      else {
        spots.forEach(({ x, y, z, color }, i) => { mesh.setMatrixAt(i, m.makeTranslation(x + 0.5, y, z + 0.5)); if (!wet) mesh.setColorAt(i, color ? tint.set(COLORS[color]) : blue); });
        mesh.computeBoundingSphere();
        if (wet) open = mesh;
      }
      mesh.userData.open = wet;
      mesh.position.set(sx, 0, sz);
      mesh.matrixAutoUpdate = false; mesh.updateMatrix();
      mesh.receiveShadow = true;
      this.studs.push(mesh);
      scene.add(mesh);
    }
  }

  /** Far away, or looked at from the side, studs sink into their plate. Too small to see, all they could do is flicker. */
  private readonly sink = (shader: { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string }) => {
    Object.assign(shader.uniforms, { dots: this.dots, sky: { value: this.sky } });
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\n#ifdef CALM\nvarying float clear;\nuniform vec3 sky;\n#endif").replace("#include <opaque_fragment>", "#ifdef CALM\noutgoingLight = mix(sky, outgoingLight, clear);\n#endif\n#include <opaque_fragment>");
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nuniform float dots;\n#ifdef CALM\nvarying float clear;\n#endif").replace("#include <begin_vertex>", `#include <begin_vertex>
      vec3 stud = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
      float off = distance(stud, cameraPosition), up = smoothstep(${FLAT.toFixed(1)}, ${FULL.toFixed(1)}, dots * abs(cameraPosition.y - stud.y) / (off * off));
      #ifdef CALM
        up *= smoothstep(CALM, CALM + 1.5, dots / off);
        clear = smoothstep(${HAZE}, dots * abs(cameraPosition.y - stud.y) / (off * off));
      #endif
      transformed.y = transformed.y * up - (1.0 - up) * 0.03;`);
  };

  /** Soft edges and stamps on the studs you are close to, plain ones further off, and none where they have gone flat. */
  private sharpen() {
    const { x, y, z } = this.rig.camera.position, { dots: { value }, quality } = this, half = CHUNK / 2;
    for (const mesh of this.studs) {
      const { position: p } = mesh, dx = Math.max(0, Math.abs(p.x + half - x) - half), dz = Math.max(0, Math.abs(p.z + half - z) - half), far = Math.max(1, Math.hypot(dx, y, dz)), size = value / far;
      mesh.visible = (size * y) / far > FLAT && !(mesh.userData.open && size < CALM);
      mesh.geometry = size > FINE && far < quality.close ? this.studShapes.near : size > ROUGH ? this.studShapes.far : this.studShapes.tiny;
    }
  }

  private async setBricks(batches: { plastic: Batch; glass: Batch; glow: Batch }, breathe: () => Promise<void>) {
    const roll = dice(3), forms = new Map<string, Form>(), lots = new Map<string, Lot>();
    const batchFor = (paint: Paint) => paint === "glass" ? batches.glass : paint === "glow" ? batches.glow : batches.plastic;
    const details: Detail[] = [{ finish: "full", near: true }, { finish: "bald", near: true }, { finish: "loose", near: true }, { finish: "full", near: false }, { finish: "bald", near: false }];
    for (const brick of this.bricks) {
      const { form, quarters } = formOf(brick.cell), key = keyOf(form);
      if (!forms.has(key)) { forms.set(key, form); this.shade.want(key, shadowOf(form)); await breathe(); }
      const slots = piecesOf(form, details[0]!).map(({ tint }, piece): Slot => {
        const paint = tint ?? brick.cell.color, batch = batchFor(paint);
        for (const detail of details) batch.want(`${key} ${detail.finish} ${detail.near} ${piece}`, piecesOf(form, detail)[piece]!.g);
        return { batch, instance: batch.instances++, piece, color: new Color(COLORS[paint]).multiplyScalar(0.96 + roll() * 0.08) };
      });
      const home = "cell" in brick.home ? middle(brick.home.cell) : brick.home.drop, cx = Math.floor(home.x / CHUNK), cz = Math.floor(home.z / CHUNK), name = `${cx} ${cz}`;
      let lot = lots.get(name);
      if (!lot) lots.set(name, lot = { at: new Vector3((cx + 0.5) * CHUNK, 4, (cz + 0.5) * CHUNK), bricks: [], near: false });
      lot.bricks.push(brick);
      this.worn.set(brick, { slots, form: key, quarters: yaw(quarters - brick.cell.turn), finish: "full", shape: "full false", lot, shadow: this.shade.instances++ });
    }
    this.lots.push(...lots.values());
    for (const [name, batch] of Object.entries(batches)) { const mesh = batch.build(); mesh.receiveShadow = true; mesh.renderOrder = name === "glass" ? 1 : 0; this.scene.add(mesh); await breathe(); }
    const shade = this.shade.build();
    shade.castShadow = true;
    this.scene.add(shade);
    const nowhere = new Matrix4().makeScale(0, 0, 0);
    for (const { slots, form } of this.worn.values()) {
      for (const { batch, piece, color } of slots) { const id = batch.mesh.addInstance(batch.id(`${form} full false ${piece}`)); batch.mesh.setMatrixAt(id, nowhere); batch.mesh.setColorAt(id, color); }
      shade.setMatrixAt(shade.addInstance(this.shade.id(form)), nowhere);
    }
  }

  private setInk(fonts: Fonts) {
    for (const brick of this.bricks) {
      const { print, w, d, h, turn } = brick.cell;
      if (!print) continue;
      const [bw, bd] = turn % 2 ? [d, w] : [w, d], high = h * PLATE, [pw, ph] = print.face === "top" ? [bw, bd] : [bw, high];
      const stands = brick.cell.kind === "round" ? 0.205 : 0.004;
      const local = print.face === "top" ? new Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, high / 2 + stands, 0) : new Matrix4().setPosition(0, 0, bd / 2 - 0.011);
      const put = (mesh: Mesh) => { mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; this.inked.push({ brick, mesh, local }); this.scene.add(mesh); };
      // Words are built. Drawings and captions are printed.
      if (print.art === "text") put(new Mesh(letters(print, pw, ph, fonts.label), new MeshStandardMaterial({ color: COLORS[print.ink], roughness: 0.34 })));
      if (print.art !== "text" || print.sub) put(new Mesh(new PlaneGeometry(pw - 0.12, ph - 0.12), new MeshStandardMaterial({
        map: printTexture(print, pw, ph, fonts.text), transparent: true, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false,
      })));
    }
  }

  private finishOf(brick: Brick): Finish {
    if (brick.where.at === "loose") return "loose";
    if (brick.where.at === "air") return "full";
    const { w, d, y, h } = brick.cell;
    let covered = 0;
    for (const [b, studs] of brick.over) if (b.cell.y === y + h) covered += studs;
    return covered >= w * d ? "bald" : "full";
  }
  /**
   * Gives a brick the shape for how it lies and how near it is. A brick has no bottom, so one lying about can land on its
   * back and be looked into: if it is anywhere near, it has an inside. That goes by where it lies now, not where it came from.
   */
  private dress(brick: Brick, worn: Worn, finish: Finish) {
    worn.finish = finish;
    if (finish === "loose") this.lying.add(brick); else this.lying.delete(brick);
    // Near enough means near compared with whatever the camera is looking at, however far back it has been pulled.
    const { near } = worn.lot, inside = finish === "loose" && (near || brick.p.distanceTo(this.rig.camera.position) < Math.max(BESIDE, Math.min(this.rig.reach, 140) * 1.5));
    const shape = inside ? "loose true" : near ? `${finish === "loose" ? "full" : finish} true` : `${finish === "bald" ? "bald" : "full"} false`;
    if (shape === worn.shape) return;
    worn.shape = shape;
    for (const s of worn.slots) s.batch.mesh.setGeometryIdAt(s.instance, s.batch.id(`${worn.form} ${shape} ${s.piece}`));
  }
  /** Bricks get finer as you come closer, a neighbourhood at a time. Loose ones are looked at one by one, because they could be anywhere. */
  private approach() {
    const { camera } = this.rig, { close } = this.quality;
    for (const lot of this.lots) {
      const near = lot.at.distanceTo(camera.position) < close + (lot.near ? 12 : 0);
      if (near === lot.near) continue;
      lot.near = near;
      for (const brick of lot.bricks) { const worn = this.worn.get(brick)!; this.dress(brick, worn, worn.finish); }
    }
    for (const brick of this.lying) { const worn = this.worn.get(brick)!; this.dress(brick, worn, worn.finish); }
  }
  /** Bricks that are lying about. */
  private readonly lying = new Set<Brick>();

  /** Redraws the bricks that moved. `nudge` shifts one for show without moving it in the world. */
  sync(nudge: (b: Brick) => Shift | undefined): boolean {
    this.sharpen();
    if (this.frame % 5 === 0) this.approach();
    const m = new Matrix4(), q = new Quaternion(), p = new Vector3();
    let any = false;
    for (const brick of this.bricks) {
      if (!brick.moved) continue;
      const worn = this.worn.get(brick)!, shift = nudge(brick), finish = shift?.apart ? "full" : this.finishOf(brick);
      if (finish !== worn.finish) this.dress(brick, worn, finish);
      brick.moved = false;
      any = true;
      p.copy(brick.p); q.copy(brick.q);
      if (shift) { p.add(shift.by); if (shift.spin) q.premultiply(shift.spin); }
      m.compose(p, q.multiply(worn.quarters), ONE);
      for (const s of worn.slots) s.batch.mesh.setMatrixAt(s.instance, m);
      this.shade.mesh.setMatrixAt(worn.shadow, m);
    }
    if (!any) return false;
    for (const { brick, mesh, local } of this.inked) {
      const shift = nudge(brick);
      p.copy(brick.p); q.copy(brick.q);
      if (shift) { p.add(shift.by); if (shift.spin) q.premultiply(shift.spin); }
      mesh.matrix.compose(p, q, ONE).multiply(local);
      mesh.matrixWorldNeedsUpdate = true;
    }
    return true;
  }

  /** Brightens one place. */
  light(set: SetId | null) {
    const c = new Color(), white = new Color(1, 1, 1);
    for (const [brick, { slots }] of this.worn) if (brick.from) for (const { batch, instance, color } of slots) batch.mesh.setColorAt(instance, brick.from === set ? c.copy(color).lerp(white, 0.13) : color);
  }

  /** Points the sun at a spot, with shadows sharp enough for how far you can see. */
  shine(at: Vector3, reach: number, far = 330) {
    const { sun } = this, cam = sun.shadow.camera, dot = (reach * 2) / sun.shadow.mapSize.x, jumped = cam.right !== reach || cam.far !== far;
    if (this.frame % this.quality.every && !jumped) return;
    // Moving in whole dots keeps the shadow edges from crawling as you walk.
    const x = Math.round(at.x / dot) * dot, z = Math.round(at.z / dot) * dot;
    sun.target.position.set(x, at.y, z);
    sun.position.set(x - 62, at.y + 135, z + 48);
    if (jumped) { cam.left = cam.bottom = -reach; cam.right = cam.top = reach; cam.near = 20; cam.far = far; cam.updateProjectionMatrix(); }
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Shows where the held bricks would land. */
  ghost(spot: Spot | null) {
    const lowest = spot ? [...spot.cells].sort(([, a], [, b]) => a.y - b.y).slice(0, 60) : [];
    lowest.forEach(([brick, cell], i) => {
      let mesh = this.ghosts[i];
      if (!mesh) { mesh = this.ghosts[i] = new Mesh(undefined, this.ghostInk); this.scene.add(mesh); }
      const { form, quarters } = formOf(brick.cell);
      mesh.geometry = piecesOf(form, { finish: "full", near: true })[0]!.g;
      mesh.position.copy(middle(cell));
      mesh.quaternion.copy(yaw(cell.turn + quarters - brick.cell.turn));
      mesh.visible = true;
    });
    for (const mesh of this.ghosts.slice(lowest.length)) mesh.visible = false;
  }

  add(...things: Object3D[]) { this.scene.add(...things); }

  // ---- How good it looks

  resize(width: number, height: number) {
    this.wide = width; this.high = height;
    this.ratio = Math.min(devicePixelRatio, 2, Math.max(0.5, Math.sqrt(this.quality.dots / (width * height))));
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(width, height, false);
    this.post?.setSize(Math.floor(width * this.ratio), Math.floor(height * this.ratio));
  }

  /**
   * Changes how much work goes into each picture. Whatever has to be fetched or prepared for that is, and until then it
   * carries on the way it was. If it can't be fetched, that is how it stays.
   */
  async choose(quality: Quality): Promise<void> {
    this.quality = quality;
    const tools = quality.smooth === "none" ? null : await toolsFor(quality).catch(() => null);
    if (this.closed || this.quality !== quality) return;
    if (tools || quality.smooth === "none") {
      const post = tools && new Post(this.renderer, this.scene, this.rig.camera, tools, new Color(this.look.table).multiplyScalar(0.12), Math.sqrt(quality.dots / (this.wide * this.high)) > 1.25);
      await this.prepare(post?.target ?? null);
      if (this.closed || this.quality !== quality) { post?.dispose(); return; }
      this.post?.dispose();
      this.post = post;
      // Drawn straight to the screen, the background is the one thing that skips the colours.
      this.backdrop.set(post ? this.look.table : this.look.page);
    }
    this.setShadow(quality.shadow);
    this.resize(this.wide, this.high);
  }

  /** Gets every material ready without holding up the page. The browser can do that at its own pace, as long as nobody asks how it is going. */
  private async prepare(target: WebGLRenderTarget | null) {
    const { renderer } = this, was = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    const done = renderer.compileAsync(this.scene, this.rig.camera);
    renderer.setRenderTarget(was);
    await done;
  }

  /** How far away things are, and nothing else, in half the usual size. The library would keep a full colour picture next to it. */
  private setShadow(size: number) {
    const { shadow } = this.sun;
    if (shadow.map?.width === size) return;
    shadow.map?.depthTexture?.dispose(); shadow.map?.dispose();
    shadow.mapSize.setScalar(size);
    const map = shadow.map = new WebGLRenderTarget(size, size, { format: RedFormat }), depth = map.depthTexture = new DepthTexture(size, size, UnsignedShortType);
    depth.format = DepthFormat; depth.compareFunction = LessEqualCompare; depth.minFilter = depth.magFilter = LinearFilter;
    this.renderer.shadowMap.needsUpdate = true;
  }

  /** Times the graphics card, if somebody asks. */
  clock: GpuClock | null = null;

  /** What the sea fades into at the edge of the world, what the fog is, and what the background would be in fine weather. */
  private readonly sky = new Color();
  private readonly backdrop = new Color();
  /**
   * Greyer and dimmer under cloud, white for a moment in a lightning flash, and fog that closes in with the camera: as thick
   * walking about as it looks, and thinner from the map, where it would hide the very thing you came to see.
   */
  weather({ overcast, fog, flash }: WeatherLook, reach: number, map: boolean) {
    const grey = Math.min(0.75, overcast * 0.68 + fog * 0.4);
    this.sky.set(this.look.table).lerp(CLOUD, grey).lerp(FLASH, flash * 0.35);
    (this.scene.background as Color).copy(this.backdrop).lerp(CLOUD, grey).lerp(FLASH, flash * 0.35);
    this.sun.intensity = LIT.sun * (1 - 0.45 * overcast) + flash * 5;
    this.scene.environmentIntensity = LIT.room * (1 - 0.3 * overcast) + flash * 1.1;
    const f = fog * (map ? 0.35 : 1), mist = this.scene.fog as Fog;
    // It keeps a colour of its own, so it is told every time.
    mist.color.copy(this.sky);
    // Clear up to whatever the camera is looking at, then thicker and thicker behind it.
    mist.near = f < 0.01 ? 1e5 : reach * (0.95 + (1 - f) * 12);
    mist.far = f < 0.01 ? 2e5 : reach * (2.3 + (1 - f) * 30);
  }

  render() {
    this.frame++;
    this.dots.value = (this.high * this.ratio) / (2 * Math.tan((this.rig.camera.fov * Math.PI) / 360));
    // Counted over the whole frame, every pass of it, not just the last one.
    this.renderer.info.autoReset = false; this.renderer.info.reset();
    this.clock?.start();
    if (this.post) this.post.render(); else this.renderer.render(this.scene, this.rig.camera);
    this.clock?.stop();
  }

  /** How many dots a frame has, and how much a dot is worth on this screen. */
  get size() { const { x, y } = this.renderer.getDrawingBufferSize(new Vector2()); return { dots: x * y, ratio: this.renderer.getPixelRatio() }; }

  dispose() {
    this.closed = true;
    this.scene.traverse((o) => { if (o instanceof Mesh) { o.geometry?.dispose(); (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => m.dispose()); if (o instanceof BatchedMesh || o instanceof InstancedMesh) o.dispose(); } });
    for (const g of Object.values(this.studShapes)) g.dispose();
    this.sun.shadow.map?.depthTexture?.dispose(); this.sun.shadow.map?.dispose();
    this.scene.environment?.dispose();
    this.post?.dispose();
    this.renderer.dispose();
  }
}
