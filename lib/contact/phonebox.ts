import {
  BufferAttribute, BufferGeometry, CatmullRomCurve3, DirectionalLight, DynamicDrawUsage, ExtrudeGeometry, Group, InstancedMesh, type Material, Matrix4, Mesh, MeshPhysicalMaterial, type MeshStandardMaterial,
  NeutralToneMapping, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Raycaster, Scene, Shape, Vector2, Vector3, WebGLRenderer,
} from "three";
import { studGeometry } from "../bricks/shapes";
import { softBox } from "../bricks/soft";
import { studio } from "../bricks/studio";
import { fitText } from "../fit-text";
import { drawnStickers, funFonts } from "../home/drawn";
import { play } from "../sound";
import { CORD, createCord } from "./cord";
import { animeStickers, baseplate, FLOOR, ON_PHONE_BOX, paint, plastic, type Point, pressOn, ROOM, type Surface, tint } from "../home/signpost";

export type Phonebox = {
  /** It lifts off and away; done when it is out of sight. With less motion asked for, at once. */
  leave(): Promise<void>;
  dispose(): void;
};
type Options = { still: boolean; onCall(): void };

/**
 * The contact page's phone box: a red London one, built in bricks, the kind that stands on a corner covered in stickers.
 * Its door is left open and the handset hangs out of it on its curly cord, swinging. Point at the handset and it swings
 * harder; click it and you are writing an email. Scrolling turns the box round; left alone, it turns back.
 */
const RED = "#c91a09", BLACK = "#1b1b1b";
/** The box, in studs: half its width between the middles of its corner posts, how tall its glazed part is, and the step it stands on. */
const BOX = { half: 3, tall: 14.4, step: 0.9 };
/** Each side: a kick panel at the bottom, a rail at the top, a stile either side, and glass between, in panes, three across and eight up. */
const SIDE = { kick: 1.7, rail: 0.7, stile: 0.45, bar: 0.16, across: 3, up: 8 };
/** How far the door stands open, in radians: wide enough for the handset to hang out past its edge. */
const AJAR = 0.62;
/**
 * Where the camera is: down low, close and looking up, through a wide lens, so the box towers over you, its sides drawing
 * together towards its dome. Round from the front, how far off, how high off the ground the eye is and how high up the box
 * it looks, and how wide the lens is, in degrees.
 */
const VIEW = { round: -0.62, far: 31, eye: 1.6, at: 10.6, lens: 44 };
/** The page behind it, which the baseplate fades into. */
const PAGE = "#ffffff";
/** Turning it by scrolling, the same as the street sign: per pixel, how quickly it follows, how quickly it comes back, and after how long alone. */
const SPIN = { perPixel: 0.0026, follow: 9, back: 3, wait: 0.9 };
const UP = new Vector3(0, 1, 0);
/**
 * Its entrance: how long it falls and from how high, how far round it starts, and how high it bounces on landing. It
 * arrives whole, its stickers already on it.
 */
const ENTER = { fall: 0.5, high: 26, turned: -1.5, bounce: 0.5 };
/** Leaving: how long it takes to lift out of sight, how high that is, and how far round it turns on the way. */
const LEAVE = { time: 0.4, high: 48, turn: 0.7 };

/** The same every time: a simple generator, so the stickers land in the same places on every visit. */
function seeded(seed: number) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

/** Turns a direction square to a line, keeping as much of where it pointed as it can. */
function square(dir: Vector3, along: Vector3) {
  dir.addScaledVector(along, -dir.dot(along));
  if (dir.lengthSq() < 1e-8) dir.set(Math.abs(along.x) < 0.9 ? 1 : 0, 0, Math.abs(along.x) < 0.9 ? 0 : 1).addScaledVector(along, -along.x);
  return dir.normalize();
}

/**
 * The curly cord where it hangs free. Its middle line moves every frame, so the coil round it, and the tube round the
 * coil, are worked out again in place. Each frame starts its coil from where the last one did, so it never flips.
 */
function liveCoil(turns: number, wind: number, thick: number, material: Material) {
  const steps = Math.round(turns * 22), sides = 6, ring = sides + 1;
  const position = new BufferAttribute(new Float32Array((steps + 1) * ring * 3), 3).setUsage(DynamicDrawUsage);
  const normal = new BufferAttribute(new Float32Array((steps + 1) * ring * 3), 3).setUsage(DynamicDrawUsage);
  const index: number[] = [];
  for (let i = 1; i <= steps; i++) for (let j = 1; j <= sides; j++) {
    const a = ring * (i - 1) + (j - 1), b = ring * i + (j - 1), c = ring * i + j, d = ring * (i - 1) + j;
    index.push(a, b, d, b, c, d);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", position); geometry.setAttribute("normal", normal); geometry.setIndex(index);
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = true;
  const line = new CatmullRomCurve3([]), middle = Array.from({ length: steps + 1 }, () => new Vector3()), curl = Array.from({ length: steps + 1 }, () => new Vector3());
  const t = new Vector3(), n = new Vector3(), b = new Vector3(), m = new Vector3(), k = new Vector3(), out = new Vector3(), start = new Vector3(1, 0, 0);
  return {
    mesh,
    set(points: Vector3[]) {
      line.points = points;
      for (let i = 0; i <= steps; i++) line.getPoint(i / steps, middle[i]);
      for (let i = 0; i <= steps; i++) {
        t.subVectors(middle[Math.min(steps, i + 1)]!, middle[Math.max(0, i - 1)]!).normalize();
        if (i === 0) n.copy(start);
        square(n, t);
        if (i === 0) start.copy(n);
        b.crossVectors(t, n);
        const a = (i / steps) * turns * Math.PI * 2;
        curl[i]!.copy(middle[i]!).addScaledVector(n, Math.cos(a) * wind).addScaledVector(b, Math.sin(a) * wind);
      }
      m.copy(start);
      for (let i = 0; i <= steps; i++) {
        t.subVectors(curl[Math.min(steps, i + 1)]!, curl[Math.max(0, i - 1)]!).normalize();
        square(m, t); k.crossVectors(t, m);
        for (let j = 0; j <= sides; j++) {
          const v = (j / sides) * Math.PI * 2;
          out.copy(m).multiplyScalar(-Math.cos(v)).addScaledVector(k, Math.sin(v));
          normal.setXYZ(i * ring + j, out.x, out.y, out.z);
          position.setXYZ(i * ring + j, curl[i]!.x + out.x * thick, curl[i]!.y + out.y * thick, curl[i]!.z + out.z * thick);
        }
      }
      position.needsUpdate = true; normal.needsUpdate = true;
      geometry.computeBoundingSphere();
    },
  };
}


export async function createPhonebox(canvas: HTMLCanvasElement, { still, onCall }: Options): Promise<Phonebox> {
  const [art, fun] = await Promise.all([animeStickers(ON_PHONE_BOX), funFonts()]);
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = NeutralToneMapping;
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene(), camera = new PerspectiveCamera(VIEW.lens, 1, 1, 300), env = studio(renderer, ROOM);
  scene.environment = env;
  const key = new DirectionalLight("#fff6ea", 2.3);
  key.position.set(-12, 28, 18); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
  Object.assign(key.shadow.camera, { left: -14, right: 14, top: 16, bottom: -16, near: 4, far: 80 });
  key.target.position.set(0, FLOOR, 0);
  scene.add(key, key.target, ...baseplate("#e9e9e4", PAGE, { value: 1 }));
  camera.layers.enable(1);

  const muted = tint(), red = plastic(RED, muted), black = plastic(BLACK, muted, { roughness: 0.5 });
  const glass = new MeshPhysicalMaterial({ color: "#b9d2da", roughness: 0.06, metalness: 0, transparent: true, opacity: 0.26, clearcoat: 1, depthWrite: false });
  const box = new Group(), y0 = FLOOR + BOX.step, top = y0 + BOX.tall;
  scene.add(box);
  const block = (parent: Group, m: Material, w: number, h: number, d: number, x: number, y: number, z: number, round = 0.08) => {
    const mesh = new Mesh(softBox(w, h, d, Math.min(round, h / 2.5, w / 2.5, d / 2.5)), m);
    mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh);
    return mesh;
  };

  // The step it stands on, and the four corner posts.
  block(box, black, BOX.half * 2 + 1.4, BOX.step, BOX.half * 2 + 1.4, 0, FLOOR + BOX.step / 2, 0, 0.1);
  for (const x of [-1, 1]) for (const z of [-1, 1]) block(box, red, 1, BOX.tall, 1, x * BOX.half, y0 + BOX.tall / 2, z * BOX.half, 0.12);

  /**
   * One side: its frame, glass and glazing bars, in its own flat coordinates, x across, y up from its foot and z out; and
   * the surface it gives stickers, which step down off the bars onto the glass.
   */
  const side = (door: boolean) => {
    const group = new Group(), w = BOX.half * 2 - 1, gw = w - SIDE.stile * 2, gh = BOX.tall - SIDE.kick - SIDE.rail, gy = SIDE.kick;
    block(group, red, w, SIDE.kick, 0.3, 0, SIDE.kick / 2, 0);
    block(group, red, w, SIDE.rail, 0.3, 0, BOX.tall - SIDE.rail / 2, 0);
    for (const s of [-1, 1]) block(group, red, SIDE.stile, BOX.tall, 0.3, s * (w / 2 - SIDE.stile / 2), BOX.tall / 2, 0);
    const pane = new Mesh(new PlaneGeometry(gw, gh), glass);
    pane.position.set(0, gy + gh / 2, -0.02); group.add(pane);
    for (let i = 1; i < SIDE.across; i++) block(group, red, SIDE.bar, gh, 0.22, -gw / 2 + (gw * i) / SIDE.across, gy + gh / 2, 0, 0.05);
    for (let j = 1; j < SIDE.up; j++) block(group, red, gw, SIDE.bar, 0.22, 0, gy + (gh * j) / SIDE.up, 0, 0.05);
    if (door) block(group, black, 0.2, 1.3, 0.24, -w / 2 + 0.24, 7.4, 0.2, 0.08);
    const outline: Point[] = [[-w / 2, 0], [w / 2, 0], [w / 2, BOX.tall], [-w / 2, BOX.tall]];
    const onBar = (x: number, y: number) => {
      if (Math.abs(x) > gw / 2 || y < gy || y > gy + gh) return true;
      const cx = ((x + gw / 2) / (gw / SIDE.across)) % 1, cy = ((y - gy) / (gh / SIDE.up)) % 1, bx = SIDE.bar / (gw / SIDE.across) / 2, by = SIDE.bar / (gh / SIDE.up) / 2;
      return cx < bx || cx > 1 - bx || cy < by || cy > 1 - by;
    };
    const surface: Surface = { inner: outline, outer: outline, top: 0.15, ledge: 0.15, side: 0.3, height: (x, y) => (onBar(x, y) ? 0.15 : -0.02) };
    return { group, surface, w };
  };

  // The door, at the front, hinged on the right and standing open; the back; and the two sides.
  const front = side(true), hinge = new Group();
  front.group.position.x = -front.w / 2;
  hinge.add(front.group); hinge.position.set(front.w / 2, y0, BOX.half); hinge.rotation.y = AJAR;
  box.add(hinge);
  const faces = [front, ...[Math.PI, -Math.PI / 2, Math.PI / 2].map((turn) => {
    const s = side(false);
    s.group.rotation.y = turn; s.group.position.set(Math.sin(turn) * BOX.half, y0, Math.cos(turn) * BOX.half);
    box.add(s.group);
    return s;
  })];

  // Inside: the telephone on the back wall, black, with its coin box under it.
  block(box, black, 1.5, 2.4, 0.6, -0.8, y0 + 8, -BOX.half + 0.45, 0.14);
  block(box, black, 1.2, 1.3, 0.5, -0.8, y0 + 6.1, -BOX.half + 0.4, 0.12);

  // Over the glass: the band with TELEPHONE on each side, the cornice, the arched top on every side, the dome and its studs.
  const word = paint(1024, 200, (g) => {
    g.fillStyle = "#f7f4ea"; g.fillRect(0, 0, 1024, 200);
    g.fillStyle = "#1b1b1b"; g.font = `500 136px Georgia, "Times New Roman", serif`; g.textAlign = "center"; g.textBaseline = "middle"; fitText(g, "TELEPHONE", 512, 108, 940);
  });
  block(box, red, BOX.half * 2 + 1, 1.8, BOX.half * 2 + 1, 0, top + 0.9, 0, 0.12);
  for (let k = 0; k < 4; k++) {
    const turn = (k * Math.PI) / 2, sign = new Mesh(new PlaneGeometry(4.6, 0.95), plastic("#ffffff", muted, { map: word, emissiveMap: word, emissive: "#ffffff", emissiveIntensity: 0.25 }));
    sign.position.set(Math.sin(turn) * (BOX.half + 0.505), top + 0.92, Math.cos(turn) * (BOX.half + 0.505)); sign.rotation.y = turn;
    box.add(sign);
    const arch = new Shape();
    arch.moveTo(-3.35, 0); arch.lineTo(3.35, 0); arch.quadraticCurveTo(0, 3.1, -3.35, 0);
    const crown = new Mesh(new ExtrudeGeometry(arch, { depth: 0.5, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08, bevelSegments: 2, curveSegments: 24 }), red);
    crown.position.set(Math.sin(turn) * (BOX.half + 0.05), top + 2.15, Math.cos(turn) * (BOX.half + 0.05)); crown.rotation.y = turn; crown.castShadow = true;
    box.add(crown);
  }
  block(box, red, BOX.half * 2 + 1.6, 0.45, BOX.half * 2 + 1.6, 0, top + 1.95, 0, 0.12);
  // The dome rises between the arches, filling the corners where they meet.
  block(box, red, 6.6, 1.55, 6.6, 0, top + 2.9, 0, 0.7);
  block(box, red, 4.4, 0.7, 4.4, 0, top + 3.95, 0, 0.33);
  const studs = new InstancedMesh(studGeometry(true), red, 4), place = new Matrix4();
  [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].forEach(([x, z], i) => studs.setMatrixAt(i, place.makeTranslation(x!, top + 4.3, z!)));
  studs.castShadow = true; box.add(studs);

  // The handset, hung out of the open door on its cord. The whole cord is one springy length, from the telephone inside,
  // out through the doorway to a clip on the door's free edge that holds it, and down from there to the handset. All of it
  // is worked out as it would really move (lib/contact/cord.ts): it sags, sways, bounces, swings out when the box is
  // turned, and the handset twists round after it.
  const HANDSET = 2.4, hingeAt = new Vector3(front.w / 2, 0, BOX.half), spin = { at: 0, to: 0, idle: 99 };
  const clipAt = new Vector3(-front.w - 0.75, y0 + 5.2, 0).applyAxisAngle(new Vector3(0, 1, 0), AJAR).add(hingeAt);
  // The clip: a little arm off the door's edge with a jaw at its end.
  block(front.group, black, 0.95, 0.22, 0.22, -front.w / 2 - 0.42, 5.2, 0, 0.06);
  block(front.group, black, 0.3, 0.5, 0.42, -front.w / 2 - 0.78, 5.2, 0, 0.1);
  const hung = createCord({
    phone: new Vector3(-1.4, y0 + 6.9, -BOX.half + 0.7), clip: clipAt, inside: 9.1, hanging: 1.8, handset: HANDSET,
    half: BOX.half, top, ground: FLOOR, floor: y0, hinge: hingeAt, ajar: AJAR, door: front.w,
  });
  const handset = new Group(), cord = liveCoil(Math.round((hung.line.length - 1) * CORD.length * 4.2), 0.12, 0.05, black);
  block(handset, black, 0.42, HANDSET, 0.42, 0, -HANDSET / 2, 0, 0.16);
  block(handset, black, 0.82, 0.55, 0.8, 0, -0.3, 0.22, 0.24);
  block(handset, black, 0.82, 0.55, 0.8, 0, -2.1, 0.22, 0.24);
  box.add(handset, cord.mesh);
  // The handset faces the way it hangs when the box stands still, and twists on the cord when the box turns.
  const across = new Vector3(), facing = new Vector3(), sideways = new Vector3(), basis = new Matrix4();
  const pose = () => {
    cord.set(hung.line);
    across.subVectors(hung.top, hung.bottom).normalize();
    square(facing.set(Math.sin(0.7 + hung.twist), 0, Math.cos(0.7 + hung.twist)), across);
    basis.makeBasis(sideways.crossVectors(across, facing), across, facing);
    handset.quaternion.setFromRotationMatrix(basis); handset.position.copy(hung.top);
  };
  let time = 0;
  // Arriving, the box drops onto its plate from above, a quarter-turn round; it lands with a knock and a short bounce, the
  // handset thrown about on its cord, and turns the rest of the way home. Without motion it is simply there.
  let arriving = still ? Infinity : 0, landed = still;
  if (!still) { spin.at = ENTER.turned; box.position.y = ENTER.high; }
  // The cord is let settle before it is first seen, so it starts hanging still rather than dropping.
  hung.settle(spin.at);
  pose();
  const arrive = (seconds: number) => {
    arriving += seconds;
    const after = arriving - ENTER.fall;
    box.position.y = after < 0 ? ENTER.high * (1 - (arriving / ENTER.fall) ** 2) : ENTER.bounce * Math.exp(-7 * after) * Math.abs(Math.sin(after * 13));
    // What the cord feels: the box falling away from under it, then, the moment it lands, stopping short.
    let heave = after < 0 ? (-2 * ENTER.high) / ENTER.fall ** 2 : 0;
    if (after >= 0 && !landed) { landed = true; heave = (2 * ENTER.high) / ENTER.fall / Math.max(seconds, 1 / 120); play("press"); }
    if (after > 0.9) { arriving = Infinity; box.position.y = 0; }
    return heave;
  };
  // Leaving, it goes the way it came: straight up off its plate, slowly and then fast, turning a little, the handset
  // dragged up after it on its cord.
  let leaving: { from: number; turned: number; for: number; gone(): void } | null = null;
  const lift = (seconds: number) => {
    const l = leaving!, k = Math.min(1, (l.for += seconds) / LEAVE.time);
    box.position.y = l.from + LEAVE.high * k * k;
    spin.at = spin.to = l.turned + LEAVE.turn * k * k; spin.idle = 0;
    // Out of sight a little before it has finished going, and the page needn't wait for what it can't see.
    if (k >= 0.78) l.gone();
    return (2 * LEAVE.high) / LEAVE.time ** 2;
  };

  // Stickers all over it, thickest on the door, each a little crooked, many overlapping, the way the real ones get covered;
  // and a few on the band with TELEPHONE on it, at its ends. His anime is dealt round all four sides, so it's seen
  // whichever way the box is turned, each picture once and put on last, over the others; the drawn ones fill the rest,
  // none more than three times over, dealt shuffled. Nothing is lined up: each goes wherever it happens to land.
  const rand = seeded(11), photos = [...art], designs = Object.values(drawnStickers(fun));
  const deck = [...designs, ...designs, ...designs].map((d) => [rand(), d] as const).sort((a, b) => a[0] - b[0]).map(([, d]) => d);
  let dealt = 0;
  const next = () => deck[dealt++ % deck.length]!;
  const many = [24, 6, 17, 17], pictures = [5, 1, 4, 4];
  // There are a lot of them, and pressing each onto the glass takes a moment. The box isn't shown until they are all on,
  // so they are put on a few at a time, with a breath between, and the page it is arriving on never stops for them.
  let since = performance.now();
  const breathe = async () => { if (performance.now() - since > 6) { await new Promise((go) => setTimeout(go)); since = performance.now(); } };
  for (const [k, f] of faces.entries()) {
    for (let i = 0; i < many[k]!; i++) {
      await breathe();
      const photo = i >= many[k]! - pictures[k]! ? photos.shift() : undefined, pick = photo ?? next();
      // A picture takes up about the same room whatever its shape, so a tall one isn't a giant beside a wide one.
      const wide = photo ? Math.min(f.w - 0.6, Math.sqrt((3.4 + rand() * 2.2) * photo.aspect)) : 1 + rand() * 1;
      const stuck = pressOn(pick, muted, { x: (rand() - 0.5) * (f.w - 0.4), y: 0.5 + rand() * (BOX.tall - 1), wide, turn: (rand() - 0.5) * 0.9 }, f.surface);
      stuck.position.z = i * 0.004;
      f.group.add(stuck);
    }
  }
  const band: Point[] = [[-BOX.half - 0.5, -0.9], [BOX.half + 0.5, -0.9], [BOX.half + 0.5, 0.9], [-BOX.half - 0.5, 0.9]];
  for (let k = 0; k < 4; k++) {
    const turn = (k * Math.PI) / 2, at = new Group();
    at.position.set(Math.sin(turn) * (BOX.half + 0.5), top + 0.9, Math.cos(turn) * (BOX.half + 0.5)); at.rotation.y = turn;
    for (const end of [-1, 1]) {
      const pick = next();
      at.add(pressOn(pick, muted, { x: end * (BOX.half - 0.2 + rand() * 0.4), y: (rand() - 0.5) * 0.6, wide: 0.9 + rand() * 0.4, turn: (rand() - 0.5) * 0.7 }, { inner: band, outer: band, top: 0.01, ledge: 0.01, side: 0.4 }));
    }
    box.add(at);
  }

  // Seen from the front and a little to the left, so the open door and the handset hanging out of it face you.
  const view = { x: 0, y: 0 }, aim = new Vector2();
  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    // With no room at all there is nothing to fit to, and dividing by it would put the camera nowhere: it stays as it was.
    if (!w || !h) return;
    renderer.setSize(w, h, false); camera.aspect = w / h;
    // Far enough off that the whole box fits the height, and the width too when the space is narrow.
    const far = VIEW.far * Math.max(1, 0.82 / (w / h));
    // The pointer moves the eye a little: round the box, and up and down, never under the ground.
    const round = VIEW.round + (still ? 0 : view.x * 0.14), eye = Math.max(0.5, VIEW.eye - (still ? 0 : view.y * 1.1));
    camera.position.set(Math.sin(round) * far, FLOOR + eye, Math.cos(round) * far);
    camera.lookAt(0, FLOOR + VIEW.at, 0); camera.updateProjectionMatrix();
  };
  const watch = new ResizeObserver(fit); watch.observe(canvas);

  // Pointing at the handset or its cord knocks it sideways, across the view, so it swings.
  const ray = new Raycaster(), pointer = new Vector2(9, 9), grabbable: Mesh[] = [cord.mesh];
  handset.traverse((o) => { if (o instanceof Mesh) grabbable.push(o); });
  const knock = () => hung.knock(sideways.setFromMatrixColumn(camera.matrixWorld, 0).applyAxisAngle(UP, -spin.at).multiplyScalar(5));
  let over = false;
  const move = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    aim.set(((e.clientX / innerWidth) - 0.5) * 2, ((e.clientY / innerHeight) - 0.5) * 2);
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects(grabbable, false).length > 0;
    if (hit && !over && !still) knock();
    over = hit;
    if (hit) canvas.dataset.cursor = "press"; else delete canvas.dataset.cursor;
  };
  const leave = () => { over = false; delete canvas.dataset.cursor; };
  const click = () => { if (over) onCall(); };
  const turnRound = (e: WheelEvent) => {
    const by = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
    spin.to += by * SPIN.perPixel; spin.idle = 0;
  };
  canvas.addEventListener("pointermove", move); canvas.addEventListener("pointerleave", leave); canvas.addEventListener("click", click);
  addEventListener("pointermove", move); addEventListener("wheel", turnRound, { passive: true });

  let running = true, frame = 0, last = performance.now();
  const seen = new IntersectionObserver(([entry]) => { running = !!entry?.isIntersecting; last = performance.now(); });
  seen.observe(canvas);
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    if (!running || document.hidden) { last = now; return; }
    const seconds = Math.min(0.05, (now - last) / 1000);
    last = now; time += seconds;
    const ease = 1 - Math.exp(-4 * seconds);
    view.x += (aim.x - view.x) * ease; view.y += (aim.y - view.y) * ease;
    spin.idle += seconds;
    if (spin.idle > SPIN.wait) spin.to = Math.round(spin.to / (Math.PI * 2)) * Math.PI * 2;
    spin.at = still ? spin.to : spin.at + (spin.to - spin.at) * (1 - Math.exp(-(spin.idle > SPIN.wait ? SPIN.back : SPIN.follow) * seconds));
    box.rotation.y = spin.at;
    // Without motion it just hangs where it settled, turning with the box.
    if (!still) { hung.step(seconds, spin.at, time, landed ? 1 : 0, leaving ? lift(seconds) : arriving < Infinity ? arrive(seconds) : 0); pose(); }
    fit();
    renderer.render(scene, camera);
    // Shown from its first picture on, so it is never seen half made.
    if (!("ready" in canvas.dataset)) canvas.dataset.ready = "";
  };
  fit();
  await renderer.compileAsync(scene, camera).catch(() => undefined);
  frame = requestAnimationFrame(tick);

  return {
    leave() {
      if (still || leaving) return Promise.resolve();
      arriving = Infinity;
      return new Promise<void>((gone) => { leaving = { from: box.position.y, turned: spin.at, for: 0, gone }; });
    },
    dispose() {
      cancelAnimationFrame(frame); watch.disconnect(); seen.disconnect();
      canvas.removeEventListener("pointermove", move); canvas.removeEventListener("pointerleave", leave); canvas.removeEventListener("click", click);
      removeEventListener("pointermove", move); removeEventListener("wheel", turnRound);
      scene.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); for (const m of ([] as Material[]).concat(o.material)) { (m as MeshStandardMaterial).map?.dispose(); m.dispose(); } } });
      env.dispose(); renderer.dispose();
    },
  };
}
