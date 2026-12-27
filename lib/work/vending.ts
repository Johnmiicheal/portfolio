import {
  Box3, BoxGeometry, CanvasTexture, CatmullRomCurve3, CylinderGeometry, DirectionalLight, Group, InstancedMesh, type Material, Matrix4, Mesh, MeshBasicMaterial,
  MeshPhysicalMaterial, type MeshStandardMaterial, NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Raycaster, Scene, SRGBColorSpace,
  TubeGeometry, Vector2, Vector3, WebGLRenderer,
} from "three";
import type { ModelId } from "../bricks/models";
import { type Packed, unpackParts } from "../bricks/pack";
import { melt, mould } from "../bricks/mould";
import { studGeometry } from "../bricks/shapes";
import { softBox } from "../bricks/soft";
import { studio } from "../bricks/studio";
import { fitText } from "../fit-text";
import { drawnStickers, funFonts } from "../home/drawn";
import { animeStickers, type Art, baseplate, FLOOR, ON_VENDING, paint, plastic, type Point, pressOn, ROOM, type Surface, tint } from "../home/signpost";
import { play } from "../sound";

export type Stocked = { slug: ModelId; name: string; pieces: number };
export type Vending = {
  /** The project being read on the page, shown on the machine's display unless one is being pointed at. */
  reading(slug: ModelId | null): void;
  /** Vends a project, as clicking its slot does. */
  vend(slug: ModelId): void;
  /** It lifts off the floor and away; done when it is out of sight. With less motion asked for, at once. */
  leave(): Promise<void>;
  dispose(): void;
};
type Options = { font: string; still: boolean; projects: readonly Stocked[]; onPoint(slug: ModelId | null): void; onVend(slug: ModelId): void };

/**
 * The work page's vending machine, built in bricks: every project is in it as its own little brick model, the same one that
 * stands on the playground's island, each in a slot with a code, A1 across to E1. Point at a slot and the display says what
 * is in it and how many pieces it took; click it and the coil turns, the model drops, lands in the tray with a knock, and
 * the page goes to that project. The slot is stocked again behind it.
 */
const YELLOW = "#f5c211", DARK = "#232329", STEEL = "#a3a7ad", PAGE = "#f4f4f1";
/** The cabinet, in studs: how wide, tall and deep. */
const BODY = { wide: 15, tall: 25, deep: 8 };
/** The window the slots are behind: its edges, and how many slots across and up. */
const WINDOW = { left: -6.6, right: 3.2, foot: 4.8, head: 22.6, across: 3, up: 5 };
const SLOT = { wide: (WINDOW.right - WINDOW.left) / WINDOW.across, tall: (WINDOW.head - WINDOW.foot) / WINDOW.up };
/** Where the camera is: round from the front, up from level, how high it looks and how far to one side, and its lens in degrees. */
const VIEW = { round: -0.4, up: 0.13, at: 13.6, aside: 1.3, lens: 30 };
/** Vending: how long the coil turns, how hard the model falls, how long it takes to come out into the tray, and when the slot is stocked again. */
const VEND = { turn: 0.7, gravity: 62, out: 0.3, restock: 0.55 };
/**
 * Arriving: it comes down from above and never through the floor, which is solid. How high it starts and how long it
 * falls; how high it bounces on landing and how far it rocks, heavy and tall as it is; when its stock starts going in,
 * and how long after one the next.
 */
const ARRIVE = { high: 44, fall: 0.55, bounce: 0.3, rock: 0.022, stock: 0.62, each: 0.07 };
/** Leaving, it goes back up the way it came: how long it takes to lift out of sight, and how high that is. */
const LEAVE = { time: 0.42, high: 50 };
const springy = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2);
const smooth = (k: number) => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };
const code = (i: number) => "ABCDE"[Math.floor(i / WINDOW.across)]! + ((i % WINDOW.across) + 1);
/** The same every time: a simple generator, so the stickers land in the same places on every visit. */
function seeded(seed: number) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

/**
 * How each model's bricks go together, as a list of parts. That is worked out when the site is built and fetched from
 * /work/models, since working it out here would freeze the page for a moment; fetched once, it is kept for as long as the
 * site is open. The models themselves are made from it afresh by every machine: once a model has been drawn its shape
 * belongs to the picture it was drawn in and can't be used by another, so one kept from an earlier visit would be empty.
 */
let fetched: Promise<Record<string, Packed[]>> | null = null;
const plans = () => (fetched ??= fetch("/work/models").then((r) => {
  if (!r.ok) throw new Error(`The models didn't arrive: ${r.status}`);
  return r.json() as Promise<Record<string, Packed[]>>;
}).catch((e: unknown) => { fetched = null; throw e; }));
/** A model from its parts: stood on the ground at its middle, with how much to shrink it by to fit a slot. */
function make(packed: readonly Packed[]) {
  const root = mould(unpackParts(packed), true), box = new Box3(), size = new Vector3(), centre = new Vector3();
  box.setFromObject(root); box.getCenter(centre);
  for (const child of root.children) child.position.set(-centre.x, -box.min.y, -centre.z);
  box.setFromObject(root).getSize(size);
  root.traverse((o) => { if (o instanceof Mesh) o.castShadow = true; });
  return { root, fit: Math.min((SLOT.wide - 0.3) / Math.max(size.x, size.z), (SLOT.tall - 0.6) / size.y) };
}
const idle = () => new Promise<void>((done) => { if (typeof requestIdleCallback === "function") requestIdleCallback(() => done(), { timeout: 400 }); else setTimeout(done, 30); });
/** Fetches the parts lists ahead, from another page, so they are already here when the machine is wanted. */
export const warm = () => plans().then(() => undefined);

export async function createVending(canvas: HTMLCanvasElement, { font, still, projects, onPoint, onVend }: Options): Promise<Vending> {
  const [pics, fun] = await Promise.all([Promise.all(ON_VENDING.map(async (name) => (await animeStickers([name]))[0])), funFonts(), document.fonts.load(`80px ${font}`).catch(() => undefined)]);
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = NeutralToneMapping;
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene(), camera = new PerspectiveCamera(VIEW.lens, 1, 1, 400), env = studio(renderer, ROOM);
  scene.environment = env;
  const key = new DirectionalLight("#fff6ea", 2.3);
  key.position.set(-14, 34, 24); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
  Object.assign(key.shadow.camera, { left: -16, right: 16, top: 20, bottom: -18, near: 4, far: 100 });
  key.target.position.set(0, FLOOR + 10, 0);
  scene.add(key, key.target, ...baseplate("#e9e9e4", PAGE, { value: 1 }));
  camera.layers.enable(1);

  const muted = tint(), mat = (c: string, more = {}) => plastic(c, muted, more);
  const yellow = mat(YELLOW), dark = mat(DARK, { roughness: 0.5 }), steel = mat(STEEL, { roughness: 0.3, metalness: 0.5 }), white = mat("#fbfaf5");
  const machine = new Group(), y0 = FLOOR + 0.6;
  machine.position.y = y0; scene.add(machine);
  const block = (parent: Group, m: Material, w: number, h: number, d: number, x: number, y: number, z: number, round = 0.1) => {
    const mesh = new Mesh(softBox(w, h, d, Math.min(round, h / 2.5, w / 2.5, d / 2.5)), m);
    mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh);
    return mesh;
  };
  const front = BODY.deep / 2, middle = (WINDOW.left + WINDOW.right) / 2, across = WINDOW.right - WINDOW.left, up = WINDOW.head - WINDOW.foot;

  // The cabinet: a back, a wall at the left, a solid block at the right for the display and the keys, a top and a bottom,
  // and the window between them, dark inside, with a shelf under every row.
  block(machine, yellow, BODY.wide, BODY.tall, 0.6, 0, BODY.tall / 2, -front + 0.3, 0.12);
  block(machine, yellow, 0.9, BODY.tall, BODY.deep, -BODY.wide / 2 + 0.45, BODY.tall / 2, 0, 0.14);
  block(machine, yellow, BODY.wide / 2 - WINDOW.right - 0.2, BODY.tall, BODY.deep, (BODY.wide / 2 + WINDOW.right + 0.2) / 2, BODY.tall / 2, 0, 0.14);
  block(machine, yellow, BODY.wide, BODY.tall - WINDOW.head, BODY.deep, 0, (BODY.tall + WINDOW.head) / 2, 0, 0.14);
  block(machine, yellow, BODY.wide, WINDOW.foot, BODY.deep, 0, WINDOW.foot / 2, 0, 0.14);
  block(machine, dark, across, up, 0.3, middle, (WINDOW.foot + WINDOW.head) / 2, -front + 0.75, 0.04);
  for (let r = 1; r <= WINDOW.up; r++) block(machine, steel, across, 0.22, 5.4, middle, WINDOW.head - SLOT.tall * r + 0.11, -0.6, 0.05);
  for (const x of [-1, 1]) for (const z of [-1, 1]) block(machine, dark, 1.6, 0.6, 1.6, x * (BODY.wide / 2 - 1.2), -0.3, z * (front - 1.1), 0.1);
  // The glass, and a black frame round it.
  const glass = new Mesh(new PlaneGeometry(across, up), new MeshPhysicalMaterial({ color: "#cfe4ea", roughness: 0.05, transparent: true, opacity: 0.13, clearcoat: 1, depthWrite: false }));
  glass.position.set(middle, (WINDOW.foot + WINDOW.head) / 2, front - 0.22); machine.add(glass);
  block(machine, dark, across + 0.5, 0.3, 0.3, middle, WINDOW.head + 0.02, front - 0.05, 0.06); block(machine, dark, across + 0.5, 0.3, 0.3, middle, WINDOW.foot - 0.02, front - 0.05, 0.06);
  block(machine, dark, 0.3, up + 0.4, 0.3, WINDOW.left - 0.1, (WINDOW.foot + WINDOW.head) / 2, front - 0.05, 0.06); block(machine, dark, 0.3, up + 0.4, 0.3, WINDOW.right + 0.1, (WINDOW.foot + WINDOW.head) / 2, front - 0.05, 0.06);
  // Studs along the top, as any brick has.
  const studs = new InstancedMesh(studGeometry(true), yellow, 14), place = new Matrix4();
  for (let i = 0; i < 14; i++) studs.setMatrixAt(i, place.makeTranslation(-6 + (i % 7) * 2, BODY.tall, i < 7 ? -1.5 : 1.5));
  studs.castShadow = true; machine.add(studs);

  // The sign across the top, lit: what the machine sells.
  const lit = (w: number, h: number, map: CanvasTexture, x: number, y: number, z: number) => {
    map.colorSpace = SRGBColorSpace;
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ map, toneMapped: false }));
    m.position.set(x, y, z); machine.add(m);
    return m;
  };
  block(machine, white, 12.8, 1.7, 0.3, 0, (BODY.tall + WINDOW.head) / 2, front + 0.08, 0.08);
  lit(12.4, 1.34, paint(1024, 110, (g) => {
    g.fillStyle = "#fbfaf5"; g.fillRect(0, 0, 1024, 110);
    g.fillStyle = "#d8261b"; g.font = `96px ${font}`; g.textAlign = "center"; g.textBaseline = "middle"; fitText(g, "PROJECTS & WORK", 512, 60, 960);
  }), 0, (BODY.tall + WINDOW.head) / 2, front + 0.24);

  // On the block at the right: the display, a pad of keys, the slot for a coin and the button to get it back.
  const side = (BODY.wide / 2 + WINDOW.right + 0.2) / 2;
  block(machine, dark, 3.3, 2.5, 0.3, side, 19.3, front + 0.06, 0.1);
  const screen = document.createElement("canvas"); screen.width = 330; screen.height = 230;
  const pen = screen.getContext("2d")!, shown = new CanvasTexture(screen);
  lit(3, 2.1, shown, side, 19.3, front + 0.22);
  /** What the display says: a code, a name and how many pieces; or, with nothing chosen, to choose. */
  const display = (i: number | null) => {
    pen.fillStyle = "#0c1410"; pen.fillRect(0, 0, 330, 230);
    pen.fillStyle = "#58f08a"; pen.textAlign = "center"; pen.textBaseline = "middle";
    if (i === null) { pen.font = `74px ${font}`; pen.fillText("PICK", 165, 80); pen.fillText("ONE", 165, 150); }
    else {
      const p = projects[i]!;
      pen.font = `96px ${font}`; pen.fillText(code(i), 165, 62);
      pen.font = `46px ${font}`; fitText(pen, p.name.toUpperCase(), 165, 136, 300);
      pen.fillStyle = "#2fa85c"; pen.font = `40px ${font}`; pen.fillText(`${p.pieces} PCS`, 165, 190);
    }
    shown.needsUpdate = true;
  };
  display(null);
  block(machine, steel, 3.3, 4.5, 0.2, side, 14.9, front + 0.04, 0.08);
  const keyGeometry = new CylinderGeometry(0.33, 0.33, 0.3, 20).rotateX(Math.PI / 2), keys: Mesh[] = [];
  for (let r = 0; r < 4; r++) for (let c = 0; c < 3; c++) {
    const k = new Mesh(keyGeometry, r === 3 && c !== 1 ? mat(c ? "#2fb84a" : "#e8352b") : dark);
    k.position.set(side + (c - 1) * 0.98, 16.4 - r * 0.98, front + 0.24); k.castShadow = true; machine.add(k); keys.push(k);
  }
  block(machine, steel, 1.5, 2, 0.16, side, 10.9, front + 0.03, 0.08); block(machine, dark, 0.24, 1.15, 0.2, side, 10.9, front + 0.08, 0.04);
  const knob = new Mesh(keyGeometry, mat("#e8352b")); knob.position.set(side, 8.6, front + 0.2); knob.scale.setScalar(1.3); machine.add(knob);

  // The tray: a dark opening low in the front with a flap over it, and a ledge under it that what is vended comes out onto.
  const trayY = 1.15, trayX = middle;
  block(machine, dark, across - 1.4, 3, 0.3, trayX, 2.75, front + 0.02, 0.08);
  block(machine, mat("#d2a40a"), across - 1, 0.5, 2.3, trayX, trayY - 0.25, front + 1.05, 0.1);
  const flap = new Group(); flap.position.set(trayX, 4.2, front + 0.22); machine.add(flap);
  const door = new Mesh(softBox(across - 1.6, 2.8, 0.12, 0.05), new MeshPhysicalMaterial({ color: "#8c9299", roughness: 0.15, transparent: true, opacity: 0.55, clearcoat: 1 }));
  door.position.y = -1.4; flap.add(door);

  // The slots: for each project a coil along its shelf, a label with its code on the shelf's edge, and the room its model
  // stands in. What is pointed at is found by a box round the whole slot, which isn't drawn.
  type Slot = { i: number; slug: ModelId; x: number; y: number; coil: Mesh; holder: Group; model: Group | null; fit: number; born: number; hit: Mesh; label: Mesh };
  const coilPath = new CatmullRomCurve3(Array.from({ length: 97 }, (_, n) => { const t = n / 96, a = t * 6 * Math.PI * 2; return new Vector3(Math.cos(a) * 0.27, Math.sin(a) * 0.27, -2.6 + t * 4.7); }));
  const coilGeometry = new TubeGeometry(coilPath, 240, 0.05, 6, false), hitGeometry = new BoxGeometry(SLOT.wide - 0.1, SLOT.tall - 0.15, 5.6);
  const slots: Slot[] = projects.map((p, i) => {
    const col = i % WINDOW.across, row = Math.floor(i / WINDOW.across);
    const x = WINDOW.left + SLOT.wide * (col + 0.5), y = WINDOW.head - SLOT.tall * (row + 1) + 0.22;
    const coil = new Mesh(coilGeometry, steel); coil.position.set(x, y + 0.29, 0); coil.castShadow = true; machine.add(coil);
    const holder = new Group(); holder.position.set(x, y, 0.5); machine.add(holder);
    const hit = new Mesh(hitGeometry); hit.position.set(x, y + SLOT.tall / 2 - 0.2, 0.9); hit.visible = false; hit.userData.slot = i; machine.add(hit);
    block(machine, white, 1.25, 0.5, 0.1, x, y - 0.36, 2.2, 0.04);
    const label = lit(1.1, 0.4, paint(110, 40, (g) => { g.fillStyle = "#fbfaf5"; g.fillRect(0, 0, 110, 40); g.fillStyle = "#141414"; g.font = `40px ${font}`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(code(i), 55, 22); }), x, y - 0.36, 2.27);
    return { i, slug: p.slug, x, y, coil, holder, model: null, fit: 1, born: Infinity, hit, label };
  });
  const bySlug = new Map(slots.map((s) => [s.slug, s]));

  // Stickers, as on everything else he has built, and none that is on anything else: the Going Merry, Zoro's cut, Naruto
  // in sage mode and the rest of the pictures dealt to the machine, and a few of the drawn ones. Spread out, not heaped:
  // down the side that faces you, on the front under the keys, and on the glass in front of the two slots that are empty.
  // They are part of the machine, so they arrive with it.
  const pic = Object.fromEntries(ON_VENDING.map((name, i) => [name, pics[i]])) as Record<(typeof ON_VENDING)[number], Art | undefined>;
  const drawn = drawnStickers(fun), flat = (points: Point[]): Surface => ({ inner: points, outer: points, top: 0.01, ledge: 0.01, side: 0.3 });
  const face = (x: number, y: number, z: number, turn: number) => { const g = new Group(); g.position.set(x, y, z); g.rotation.y = turn; machine.add(g); return g; };
  /**
   * Stickers thrown at a surface the way a person puts them on: nobody measures. Each lands wherever it happens to,
   * any way up, some big and some small; it is tried in a few places and put where it sits least on the ones already
   * there, which is all the care anyone takes, so they bunch in places, leave bare patches in others, and overlap where
   * they land close. `size` is how much of the surface each covers, not how wide it is, so a tall one isn't a giant.
   * The same every visit.
   */
  const rand = seeded(29);
  const scatter = (on: Group, surface: Surface, [x0, x1, y0, y1]: readonly [number, number, number, number], list: readonly (readonly [Art | undefined, number])[]) => {
    const down: { x: number; y: number; r: number }[] = [];
    list.forEach(([art, size], i) => {
      if (!art) return;
      // Never bigger than what it is stuck on.
      const area = size * (0.8 + rand() * 0.5), wide = Math.min(Math.sqrt(area * art.aspect), (x1 - x0) * 0.94, (y1 - y0) * 0.94 * art.aspect), tall = wide / art.aspect, r = Math.hypot(wide, tall) * 0.4;
      const mx = Math.min(wide * 0.42, (x1 - x0) / 2 - 0.05), my = Math.min(tall * 0.42, (y1 - y0) / 2 - 0.05);
      let at = { x: 0, y: 0 }, least = Infinity;
      for (let tries = 0; tries < 7; tries++) {
        const x = x0 + mx + rand() * (x1 - x0 - mx * 2), y = y0 + my + rand() * (y1 - y0 - my * 2);
        const over = down.reduce((sum, p) => sum + Math.max(0, p.r + r - Math.hypot(p.x - x, p.y - y)), 0) + rand() * 0.6;
        if (over < least) { least = over; at = { x, y }; }
      }
      down.push({ ...at, r });
      // Mostly a little crooked; now and then one is well round.
      const s = pressOn(art, muted, { ...at, wide, turn: (rand() - 0.5) * (rand() < 0.22 ? 1.5 : 0.55) }, surface);
      s.position.z = i * 0.004; on.add(s);
    });
  };
  // The side: across is front to back, up is up. His own pictures are the big ones.
  const half = BODY.deep / 2 - 0.2;
  scatter(face(-BODY.wide / 2 - 0.005, 0, 0, -Math.PI / 2), flat([[-half, 0.4], [half, 0.4], [half, BODY.tall - 0.4], [-half, BODY.tall - 0.4]]), [-half, half, 0.6, BODY.tall - 0.6], [
    [pic.merry, 17], [pic.sage, 11], [pic.striker, 11], [pic.frieren, 10], [pic.muichiro, 8], [drawn.games, 3],
  ]);
  // The front, on the block under the keys and the coin slot.
  scatter(face(side, 0, front + 0.005, 0), flat([[-1.95, 0.3], [1.95, 0.3], [1.95, 7.6], [-1.95, 7.6]]), [-1.9, 1.9, 0.4, 7.4], [
    [pic.yuji, 5.5], [pic.power, 4.5], [drawn.apps, 2.6], [drawn.bolt, 1.4],
  ]);
  // The glass, low down, where there is nothing behind it.
  scatter(face(middle, 0, front - 0.2, 0), flat([[-across / 2, WINDOW.foot], [across / 2, WINDOW.foot], [across / 2, WINDOW.head], [-across / 2, WINDOW.head]]),
    [-1.6, across / 2 - 0.1, WINDOW.foot + 0.1, WINDOW.foot + SLOT.tall - 0.2], [[pic.zoro1062, 8], [drawn.star, 1.8], [drawn.alien, 1.2]]);

  // The models are all made before the machine is shown, one at a time in the page's idle moments, so nothing stutters
  // while it arrives; stocking a slot, now or again after a vend, is then only a copy of one.
  const all = await plans(), kept = new Map<ModelId, { root: Group; fit: number }>();
  for (const p of projects) { const packed = all[p.slug]; if (packed) { await idle(); kept.set(p.slug, make(packed)); } }
  const model = (slug: ModelId) => { const one = kept.get(slug); return one ? { root: one.root.clone(true), fit: one.fit } : null; };
  /** The models' shapes, to tell them from the machine's own when it is taken down. */
  const bricks = new Set<unknown>();
  for (const { root } of kept.values()) root.traverse((o) => { if (o instanceof Mesh) bricks.add(o.geometry); });
  let time = 0, toStock = 0;
  const stock = (s: Slot, born: number) => {
    // A model that didn't arrive leaves its slot empty; the rest of the machine works.
    const made = model(s.slug);
    if (!made) return;
    const { root, fit } = made;
    root.rotation.y = -0.35; root.scale.setScalar(still ? fit : 0.001);
    s.holder.add(root); s.model = root; s.fit = fit; s.born = born;
  };
  if (still) for (const s of slots) stock(s, -9);

  // Seen from the front and a little to one side, far enough off that the whole machine fits whatever shape its space is.
  const view = { x: 0, y: 0 }, aim = new Vector2();
  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    const half = Math.tan((VIEW.lens * Math.PI) / 360), far = Math.max((BODY.tall + 12) / (2 * half), (BODY.wide + 10) / (2 * half * camera.aspect));
    const round = VIEW.round + (still ? 0 : view.x * 0.1), lift = VIEW.up - (still ? 0 : view.y * 0.04);
    // It stands a little left of the middle and a little low, clear of the list of pages in the top right corner.
    camera.position.set(VIEW.aside + Math.sin(round) * Math.cos(lift) * far, y0 + VIEW.at + Math.sin(lift) * far, Math.cos(round) * Math.cos(lift) * far);
    camera.lookAt(VIEW.aside, y0 + VIEW.at, 0); camera.updateProjectionMatrix();
  };
  const watch = new ResizeObserver(fit); watch.observe(canvas);

  // Pointing and clicking. What is pointed at wins over what is being read on the page.
  const ray = new Raycaster(), pointer = new Vector2(9, 9), hits = slots.map((s) => s.hit);
  let hovered: Slot | null = null, read: Slot | null = null, on: Slot | null = null;
  const light = () => { const next = hovered ?? flying?.slot ?? read; if (next !== on) { on = next; display(on ? on.i : null); } };
  const move = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    aim.set((e.clientX / innerWidth - 0.5) * 2, (e.clientY / innerHeight - 0.5) * 2);
    const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
    ray.setFromCamera(pointer, camera);
    const hit = inside ? ray.intersectObjects(hits, false)[0] : undefined, next = hit ? slots[hit.object.userData.slot as number]! : null;
    if (next !== hovered) {
      hovered = next; light(); onPoint(next?.slug ?? null);
      if (next) { canvas.dataset.cursor = "press"; play("select"); } else delete canvas.dataset.cursor;
    }
  };
  const leave = () => { if (hovered) { hovered = null; light(); onPoint(null); } delete canvas.dataset.cursor; };

  // Vending: the coil turns and carries the model to the front of its shelf; it drops, tumbling, behind the glass and out
  // of sight into the bottom of the machine; then it comes out through the flap onto the tray's ledge. One at a time.
  type Flight = { slot: Slot; item: Group; fit: number; since: number; landed: number; fell: number; vy: number };
  let flying: Flight | null = null, inTray: { item: Group; fit: number; gone: number } | null = null;
  const restocking: { slot: Slot; at: number }[] = [];
  // Asked for while another is on its way down, or while its slot is being stocked: remembered, and vended next. Only the
  // last one asked for is kept, so hammering the machine doesn't queue up a run of them.
  let next: Slot | null = null;
  const vend = (slot: Slot) => {
    if (flying || !slot.model) { next = slot; return; }
    next = null;
    const item = slot.holder;
    // The slot gets a new, empty place to stand a model in; the old one, with its model, is what flies.
    slot.holder = new Group(); slot.holder.position.set(slot.x, slot.y, 0.5); machine.add(slot.holder); slot.model = null;
    flying = { slot, item, fit: slot.fit, since: time, landed: -1, fell: 0, vy: 0 };
    keys[(slot.i * 5) % 9]!.userData.pressed = time;
    light(); play("press");
    if (still) { land(flying); finish(flying); }
  };
  const land = (f: Flight) => {
    if (inTray) { inTray.gone = time; leaving.push(inTray); }
    f.landed = time; f.item.rotation.set(0, 0, 0); f.item.position.set(trayX + (f.slot.x - trayX) * 0.35, trayY, front - 1.2);
    play("toggle-on");
  };
  const leaving: { item: Group; fit: number; gone: number }[] = [];
  const finish = (f: Flight) => {
    f.item.position.z = front + 1.05; flap.rotation.x = 0;
    inTray = { item: f.item, fit: f.fit, gone: -1 };
    restocking.push({ slot: f.slot, at: time + VEND.restock });
    flying = null; light();
    onVend(f.slot.slug);
  };
  const click = () => { if (hovered) vend(hovered); };
  canvas.addEventListener("click", click); canvas.addEventListener("pointerleave", leave); addEventListener("pointermove", move);

  let running = true, frame = 0, last = performance.now(), arriving = !still, lifting: { at: number; from: number; tipped: number; gone(): void } | null = null;
  if (arriving) machine.position.y = y0 + ARRIVE.high;
  let landed = !arriving;
  const seen = new IntersectionObserver(([entry]) => { running = !!entry?.isIntersecting; last = performance.now(); });
  seen.observe(canvas);
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    if (!running || document.hidden) { last = now; return; }
    const seconds = Math.min(0.05, (now - last) / 1000);
    last = now; time += seconds;
    const ease = 1 - Math.exp(-4 * seconds);
    view.x += (aim.x - view.x) * ease; view.y += (aim.y - view.y) * ease;
    // Arriving, it drops onto the floor from above, faster and faster as things fall, and lands with a knock: a short
    // bounce and a rock back and forth, as something tall and heavy does. Its stock goes in one after another once it is
    // down. It is never anywhere but over the floor.
    if (arriving) {
      const after = time - ARRIVE.fall;
      if (after < 0) machine.position.y = y0 + ARRIVE.high * (1 - (time / ARRIVE.fall) ** 2);
      else {
        if (!landed) { landed = true; play("press"); }
        machine.position.y = y0 + ARRIVE.bounce * Math.exp(-8 * after) * Math.abs(Math.sin(after * 13));
        machine.rotation.x = ARRIVE.rock * Math.exp(-5 * after) * Math.sin(after * 11);
      }
      if (toStock < slots.length && time > ARRIVE.stock + toStock * ARRIVE.each) { stock(slots[toStock]!, time); toStock++; }
      if (toStock >= slots.length && after > 1.3) { arriving = false; machine.position.y = y0; machine.rotation.x = 0; }
    }
    // Leaving, it goes back up the way it came, slowly and then fast, tipping a little as it lifts.
    if (lifting) {
      const k = Math.min(1, (time - lifting.at) / LEAVE.time);
      machine.position.y = lifting.from + LEAVE.high * k * k;
      machine.rotation.x = lifting.tipped + ARRIVE.rock * 1.5 * Math.sin(Math.min(1, k * 2.2) * Math.PI);
      // Out of sight a little before it has finished going, and the page needn't wait for what can't be seen.
      if (k >= 0.8) lifting.gone();
    }
    for (const s of slots) {
      if (!s.model) continue;
      // A model pops into its slot; the one pointed at, or being read, stands a little forward and turns to show itself.
      const k = springy((time - s.born) / 0.36), chosen = s === on && !flying;
      s.model.scale.setScalar(Math.max(0.001, s.fit * k));
      s.model.rotation.y += ((chosen ? s.model.rotation.y + seconds * 1.4 : -0.35) - s.model.rotation.y) * (chosen ? 1 : 1 - Math.exp(-6 * seconds));
      s.holder.position.z += ((chosen ? 0.95 : 0.5) - s.holder.position.z) * (1 - Math.exp(-12 * seconds));
    }
    for (const k of keys) { const since = time - ((k.userData.pressed as number | undefined) ?? -9); k.position.z = front + 0.24 - (since < 0.25 ? 0.12 * Math.sin((since / 0.25) * Math.PI) : 0); }
    if (flying) {
      const f = flying, t = time - f.since;
      if (t < VEND.turn) {
        const k = smooth(t / VEND.turn);
        f.slot.coil.rotation.z = -k * Math.PI * 4; f.item.position.z = 0.5 + 2.35 * k;
      } else if (f.landed < 0) {
        f.slot.coil.rotation.z = 0;
        f.vy -= VEND.gravity * seconds; f.item.position.y += f.vy * seconds; f.item.rotation.x += seconds * 7; f.item.rotation.z += seconds * 2.2;
        if (f.item.position.y <= trayY) land(f);
      } else {
        // Out through the flap, with a little hop as it settles on the ledge.
        const k = Math.min(1, (time - f.landed) / VEND.out), e = 1 - (1 - k) ** 3;
        f.item.position.z = front - 1.2 + 2.25 * e; f.item.position.y = trayY + 0.5 * Math.sin(Math.PI * k) * (1 - k);
        flap.rotation.x = -1.05 * Math.sin(Math.PI * Math.min(1, k * 1.15));
        if (k >= 1) finish(f);
      }
    }
    for (let i = leaving.length - 1; i >= 0; i--) {
      const l = leaving[i]!, k = Math.min(1, (time - l.gone) / 0.2);
      l.item.scale.setScalar(Math.max(0.001, 1 - k * k));
      if (k >= 1) { machine.remove(l.item); leaving.splice(i, 1); }
    }
    for (let i = restocking.length - 1; i >= 0; i--) if (time >= restocking[i]!.at) { const r = restocking[i]!; if (!r.slot.model) stock(r.slot, still ? -9 : time); restocking.splice(i, 1); }
    if (next && !flying && next.model && time - next.born > 0.4) vend(next);
    fit();
    renderer.render(scene, camera);
    if (!("ready" in canvas.dataset)) canvas.dataset.ready = "";
  };
  fit();
  await renderer.compileAsync(scene, camera).catch(() => undefined);
  frame = requestAnimationFrame(tick);

  return {
    reading(slug) { read = slug ? bySlug.get(slug) ?? null : null; light(); },
    vend(slug) { const s = bySlug.get(slug); if (s) vend(s); },
    leave() {
      if (still || lifting) return Promise.resolve();
      arriving = false;
      return new Promise<void>((gone) => { lifting = { at: time, from: machine.position.y, tipped: machine.rotation.x, gone }; });
    },
    dispose() {
      cancelAnimationFrame(frame); watch.disconnect(); seen.disconnect();
      canvas.removeEventListener("click", click); canvas.removeEventListener("pointerleave", leave); removeEventListener("pointermove", move);
      delete canvas.dataset.cursor;
      // The models' one material is shared by everything made of bricks on the site, so it is left alone; their shapes go.
      for (const { root } of kept.values()) melt(root);
      scene.traverse((o) => { if (o instanceof Mesh && !bricks.has(o.geometry)) { o.geometry.dispose(); for (const m of ([] as Material[]).concat(o.material)) { (m as MeshStandardMaterial).map?.dispose(); m.dispose(); } } });
      env.dispose(); renderer.dispose();
    },
  };
}
