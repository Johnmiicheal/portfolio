import {
  Box3, type BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, Color, CylinderGeometry, DirectionalLight, ExtrudeGeometry, Group, InstancedMesh, type Material, Matrix4, Mesh,
  MeshPhysicalMaterial, MeshStandardMaterial, NeutralToneMapping, type Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Raycaster, RepeatWrapping, Scene, Shape, ShapeGeometry, SRGBColorSpace,
  type Texture, TorusGeometry, TubeGeometry, Vector2, Vector3, VideoTexture, WebGLRenderer,
} from "three";
import { studGeometry } from "../bricks/shapes";
import { fitText } from "../fit-text";
import { drawnStickers, funFonts } from "./drawn";
import { Lines } from "./lines";
import { softBox } from "../bricks/soft";
import { studio } from "../bricks/studio";
import { type Season, season } from "../bricks/weather";

/** What each sign is for. The one at the top is just him. */
export type SignId = "me" | "play" | "work" | "hi" | "about";
export type Signpost = { dispose(): void; point(id: SignId | null): void; flyTo(id: SignId): Promise<void> };
/**
 * The building instructions, played the first time somebody comes. `stage` is what holds the canvas: it is told when the
 * sign settles into its half of the page. `layer` is where the step numbers go, styled with `look`.
 */
export type Intro = { stage: HTMLElement; layer: HTMLElement; look: { box: string; number: string; label: string }; onSettle(): void; onDone(): void };
/** `stage` holds the canvas; it is told where the sign being pointed at is, as --sign-left, --sign-top and so on. */
/** `arrive`: come back to the page by way of this sign, so the camera starts right up close on it and pulls back. */
type Options = { font: string; still: boolean; stage: HTMLElement | null; intro: Intro | null; arrive?: SignId | null; onHover(id: SignId | null, x: number, y: number): void; onPick(id: SignId): void };
/** How long the camera takes to pull back from the sign you came back by, in seconds. */
const BACK = 1.05;
/**
 * Turning the sign by scrolling: how far a pixel of scroll turns it, in radians; how quickly it follows, and how quickly it
 * comes back round to the front once left alone for `wait` seconds.
 */
const SPIN = { perPixel: 0.0026, follow: 9, back: 3, wait: 0.9 };
/**
 * The room the sign is lit in: bright white all round, with a big soft light above and two softer ones either side, so the
 * plastic looks clean and bright, the way new bricks do on a white table, with soft highlights rather than hard streaks.
 */
export const ROOM = {
  walls: 0.5, floor: 0.35,
  lights: [
    { power: 3.6, size: [18, 0.5, 14], at: [-3, 18, 4] }, { power: 2.4, size: [0.5, 16, 10], at: [-16, 4, 10] },
    { power: 1.2, size: [0.5, 16, 10], at: [16, 4, 8] },
  ],
} as const;
/** How long it takes to fly in at a chosen sign, in seconds. */
const CLOSE = 0.5;
/** How fast the other signs go grey when one is pointed at: about 130ms to all the way, most of it in the first frame. */
const GREY = 45;

/** The blue the instructions are drawn in. */
const BLUE = "#2a8bff";
/** The instructions, in seconds: drawn, a step every so often, how long a step takes, and the sign settling into its place. */
const PLAN = { draw: 0.9, every: 0.42, step: 0.95, settle: 1.2 };
/** How big the sign is drawn while it is being built, foot to top, and once it is in its place. */
const FIT = { drawing: 24.6, raise: 2.4, placed: { tall: 22.5, wide: 17 } };
/**
 * Where the camera stands once the sign is in its place: close in and a little below, looking up at it from the right,
 * so it fills its half of the page and runs off the bottom like a real one, the way you'd look up at a street sign.
 */
const PLACED = { round: 0.42, up: -0.05, raise: 3.6 };
/** The top of the diamond, the highest thing on it. */
const TOP = 19.6;

const clamp = (t: number) => Math.min(1, Math.max(0, t));
const inOut = (t: number) => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
const out = (t: number, p = 3) => 1 - (1 - t) ** p;

/** The plastics. The pole and its clips are white; the traffic light is purple, with white hoods over its lights. */
const INK = "#141414", WHITE = "#f4f4f0", CLIP = "#ecece7", HOUSING = "#7c4ddb";
/** The arrow's blue and the work sign's amber, as bright as the bricks come. */
const BLUE_SIGN = "#1a6dff", AMBER = "#ffab0f";
/** The arrow on the back: the green of a British road sign, as bright as the bricks come. */
const GREEN_SIGN = "#11834a";
/** The page behind it, which the baseplate fades into. The same as the stage's background in the stylesheet. */
export const PAGE = "#f4f4f1";
/** Where the baseplate is, and how far out it goes from the pole, in studs. */
export const FLOOR = -6;
const SPREAD = 26;
/** The pole is two by two round bricks, and the signs sit this far out in front of its middle. */
const ROUND = 0.95, FRONT = ROUND + 0.62;
const TIME = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", hour: "2-digit", minute: "2-digit" });
/** How thick a sign is: a plate. */
const THICK = 0.32;

/**
 * How a part is painted right now. `muted` greys it out while something else is pointed at. `wipe` is how much of it has
 * been built: wherever a·x + b·y on the screen is more than c, it is still the white of the paper in the instructions.
 */
export type Tint = { muted: { value: number }; wipe: { value: Vector3 } };
export const tint = (muted = { value: 0 }): Tint => ({ muted, wipe: { value: new Vector3(0, 0, 1) } });
/** Built, and not yet built. */
const BUILT = new Vector3(0, 0, 1), UNBUILT = new Vector3(0, 0, -1);

/** Plastic that can go grey when something else is being pointed at, or be paper before it is built. */
export function plastic(color: string, { muted, wipe }: Tint, more: ConstructorParameters<typeof MeshPhysicalMaterial>[0] = {}): MeshStandardMaterial {
  // Shiny, the way new bricks are: a hard clear coat over the colour that catches the lights in bright streaks.
  const m = new MeshPhysicalMaterial({ color, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.06, ...more });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.muted = muted;
    shader.uniforms.wipe = wipe;
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nuniform float muted;\nuniform vec3 wipe;").replace("#include <dithering_fragment>", `#include <dithering_fragment>
      if (dot(wipe.xy, gl_FragCoord.xy) > wipe.z) gl_FragColor.rgb = vec3(1.0);
      float grey = dot(gl_FragColor.rgb, vec3(0.299, 0.587, 0.114));
      gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(grey * 0.26 + 0.66), muted);`);
  };
  m.customProgramCacheKey = () => "tinted";
  return m;
}

export function paint(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d")!);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace; t.anisotropy = 8;
  return t;
}

/** A polygon with its corners rounded off, the way moulded plastic comes out. */
function rounded(points: readonly (readonly [number, number])[], r: number): Shape {
  const s = new Shape(), n = points.length;
  points.forEach((p, i) => {
    const prev = points[(i + n - 1) % n]!, next = points[(i + 1) % n]!;
    const into = (a: readonly [number, number], b: readonly [number, number]) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return [a[0] + (dx / l) * r, a[1] + (dy / l) * r] as const; };
    const a = into(p, prev), b = into(p, next);
    if (i === 0) s.moveTo(a[0], a[1]); else s.lineTo(a[0], a[1]);
    s.quadraticCurveTo(p[0], p[1], b[0], b[1]);
  });
  s.closePath();
  return s;
}

/** The flat face of a shape, with its picture stretched over it from corner to corner. */
function face(shape: Shape): BufferGeometry {
  const g = new ShapeGeometry(shape, 12), pos = g.getAttribute("position"), uv = g.getAttribute("uv");
  g.computeBoundingBox();
  const { min, max } = g.boundingBox!;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - min.x) / (max.x - min.x), (pos.getY(i) - min.y) / (max.y - min.y));
  return g;
}

/** A sign: a plate cut to a shape, with a picture on the front. */
/** A polygon pushed out by `by` all round, edges kept parallel: for the white rim a sign sits on. */
function grown(points: readonly (readonly [number, number])[], by: number): [number, number][] {
  const n = points.length, area = points.reduce((sum, p, i) => sum + p[0] * points[(i + 1) % n]![1] - points[(i + 1) % n]![0] * p[1], 0), turn = area > 0 ? 1 : -1;
  const normal = (a: readonly [number, number], b: readonly [number, number]) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); return [(dy / l) * turn, (-dx / l) * turn] as const; };
  return points.map((p, i) => {
    const before = normal(points[(i + n - 1) % n]!, p), after = normal(p, points[(i + 1) % n]!), k = by / (1 + before[0] * after[0] + before[1] * after[1]);
    return [p[0] + (before[0] + after[0]) * k, p[1] + (before[1] + after[1]) * k];
  });
}

/**
 * A sign: a plate cut to a shape, with a picture on the front, standing proud of a white rim the same shape a little
 * bigger, like a sticker cut out with a border.
 */
function sign(points: readonly (readonly [number, number])[], round: number, color: string, picture: CanvasTexture, muted: Tint): Group {
  const group = new Group(), shape = rounded(points, round);
  const body = new Mesh(new ExtrudeGeometry(shape, { depth: THICK, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.06, bevelSegments: 2, curveSegments: 12 }).translate(0, 0, -THICK / 2), plastic(color, muted));
  const rim = new Mesh(new ExtrudeGeometry(rounded(grown(points, 0.34), round + 0.3), { depth: THICK, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.05, bevelSegments: 2, curveSegments: 12 }).translate(0, 0, -THICK / 2 - 0.1), plastic("#fbfbf8", muted));
  const front = new Mesh(face(shape), plastic(WHITE, muted, { map: picture }));
  // Clear of the bevel by enough that the two never fight over which is in front as it turns.
  front.position.z = THICK / 2 + 0.05 + 0.025;
  group.add(rim, body, front);
  return group;
}

/** Outlines and words for the faces, in the same squares as every label on the island. */
function signFace(w: number, h: number, fill: string, draw: (g: CanvasRenderingContext2D) => void) {
  return paint(w, h, (g) => { g.fillStyle = fill; g.fillRect(0, 0, w, h); draw(g); });
}

export type Point = readonly [number, number];
const lerp = (a: Point, b: Point, k: number): Point => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const smooth = (k: number) => k * k * (3 - 2 * k);
const settle = (k: number) => 1 - (1 - k) ** 3;
/** Faster and faster, for a slam. */
const slam = (k: number) => k * k * k;
/** Past the end and back, the way something popped up overshoots before it settles. */
const overshoot = (k: number) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;

/**
 * The figure's bones, in its own units, about one tall: a body, a round head clear of it, arms and legs in two parts each.
 * They never change length: the joints bend to reach, and what can't be reached isn't.
 */
const BONES = { body: 0.32, head: 0.12, upper: 0.2, fore: 0.19, thigh: 0.22, shin: 0.21, brick: { w: 0.22, h: 0.1 } };
/** How thick each part is drawn: bold, the way a road sign's figure is, so it still reads small. The body widens to the shoulders. */
const THICKNESS = { hips: 0.15, shoulders: 0.22, leg: 0.15, arm: 0.12 };
/**
 * Where one part of the figure crosses another, a thin line of the sign's colour keeps them apart, the way it does on a
 * road sign, so the legs and arms still read at this size.
 */
const GAP = 0.024;
/** One step: long, the way a sign's walker strides. Standing, the feet are half a step either side of the hips. */
const STEP = 0.19;
const FEET: Point[] = [[-STEP / 2, 0], [STEP / 2, 0]];
/** Along the ground: the tower; where they stand to build it, a reach short of it; where they stand to take from the heap. Two steps apart. */
const TOWER = 0.42, BUILD = 0.16, TAKE = BUILD - STEP * 2;
/** The tower, brick by brick from the bottom, never quite straight: each one a little off to one side and a little skew. */
const WOBBLE: Point[] = [[0, 0.03], [0.028, -0.05], [-0.022, 0.06], [0.034, -0.08]];
/** Where the bricks land when the tower is kicked over, past where they take them from: two on the ground, two thrown on top, crooked. */
const HEAP: { x: number; y: number; turn: number }[] = [{ x: -0.6, y: 0, turn: 0.06 }, { x: -0.4, y: 0, turn: -0.09 }, { x: -0.51, y: -0.1, turn: 0.14 }, { x: -0.54, y: -0.2, turn: -0.1 }];
/**
 * The story, in seconds. Pointed at, the figure stands back from the finished tower, pleased with it; kicks it over, the
 * bricks flying over their head into a heap behind them; then walks to the heap and back for each brick, one at a time,
 * and stacks them up again, crooked; and it all goes again.
 */
const STORY = { admire: 1, kick: 1.4, fetch: 2.72 };
const LOOP = STORY.admire + STORY.kick + STORY.fetch * 4;
/**
 * Within a fetch, in seconds: turned to the heap, walked there, bent and come up with a brick, turned back, walked back, and
 * how long setting it down takes. Each walk is two steps in 0.8s, an unhurried stride, the pace a sign's walker keeps.
 */
const FETCH = { turned: 0.16, there: 0.96, up: 1.46, round: 1.62, back: 2.42, down: 0.3 };

/**
 * A beat of the story: where the hips are and how far the body tips towards the way they face; where both hands are
 * reaching, together, in the scene, or nowhere, and they hang and swing free; the front foot, as they face; and how the
 * figure is eased into this beat from the last.
 */
/** `wave`: the hands wave about while they reach, left and right in turn. `hop`: how far both feet are off the ground. */
type Beat = { at: number; hip: Point; lean: number; hands: Point | null; spread?: number; foot?: Point; wave?: boolean; hop?: number; ease?: (k: number) => number };
const STAND: Omit<Beat, "at"> = { hip: [0, -0.4], lean: 0.05, hands: null };
/** Where the story is between two beats. Hands blend where both beats reach; where either hangs free, they let go halfway. */
function between(beats: Beat[], u: number) {
  const n = beats.findIndex((b) => b.at > u), to = beats[n < 0 ? beats.length - 1 : Math.max(1, n)]!, from = beats[beats.indexOf(to) - 1] ?? to;
  const e = (to.ease ?? smooth)(clamp((u - from.at) / Math.max(1e-6, to.at - from.at)));
  const hands = from.hands && to.hands ? lerp(from.hands, to.hands, e) : e < 0.5 ? from.hands : to.hands;
  return {
    hip: lerp(from.hip, to.hip, e), lean: mix(from.lean, to.lean, e), hands, spread: mix(from.spread ?? 0.035, to.spread ?? 0.035, e), foot: lerp(from.foot ?? FEET[1]!, to.foot ?? FEET[1]!, e),
    wave: !!(from.wave && to.wave), hop: mix(from.hop ?? 0, to.hop ?? 0, e),
  };
}
/** How far down and forward to go for something at height `y`: lower things need a deeper bend. */
const bendFor = (y: number) => { const k = clamp((-y - 0.05) / 0.3); return { y: mix(-0.25, -0.37, k), lean: mix(1.1, 0.45, k) }; };
/** A point pulled towards where it should be, carrying its speed: what lets hands lag, swing past and settle. */
type Spring = { p: [number, number]; v: [number, number] };
function pull(s: Spring, to: Point, stiff: number, damp: number, dt: number) {
  for (let i = 0; i < 2; i++) { s.v[i] = s.v[i]! + (stiff * (to[i]! - s.p[i]!) - damp * s.v[i]!) * dt; s.p[i] = s.p[i]! + s.v[i]! * dt; }
}
/** How springy each part is: hands holding a brick follow closely; hands hanging free flop about, each a little differently. */
const SPRINGS = { holding: { stiff: 380, damp: 21 }, free: [{ stiff: 60, damp: 3.4 }, { stiff: 46, damp: 3 }], walking: { stiff: 150, damp: 9 }, head: { stiff: 170, damp: 9 }, squash: { stiff: 300, damp: 10 } };

/**
 * Where the middle joint and the end of a two-part limb go, from `from` reaching for `to`. The parts keep their length:
 * too far, and the limb points that way as far as it goes. `bend` is which way the joint sticks out, 1 or -1.
 */
function reach(from: Point, to: Point, first: number, second: number, bend: number): [Point, Point] {
  const dx = to[0] - from[0], dy = to[1] - from[1], far = Math.hypot(dx, dy) || 1e-6, d = Math.min(far, first + second - 1e-4), ux = dx / far, uy = dy / far;
  const along = (first * first - second * second + d * d) / (2 * d), out = Math.sqrt(Math.max(0, first * first - along * along));
  const joint: Point = [from[0] + ux * along - uy * out * bend, from[1] + uy * along + ux * out * bend];
  return [joint, [from[0] + ux * d, from[1] + uy * d]];
}

/**
 * Somebody building a tower of bricks, drawn the way road-sign figures are, chunky: a round head clear of the body, and a
 * body, arms and legs of the same thick rounded stroke, all in the figure's own units, about one tall, with the ground at 0
 * and up negative. The returned function draws them at `time`, how long they have been pointed at, in seconds; without it,
 * they stand by the finished tower. See STORY for what happens. The bricks are always somewhere real: on the tower, in the
 * air, in the heap or in their hands.
 *
 * They move like something with weight. The hands are springs: holding a brick they follow it closely, and free they hang
 * and flop about as the body moves, swinging past and settling. Turning round, they turn through facing the front, legs
 * stepping round, rather than flipping. The head lags the body a little and nods when a brick lands; the body squashes
 * under the blow and springs back.
 */
function makeBuilder() {
  const rest = (): Spring[] => [{ p: [BUILD + 0.08, -0.36], v: [0, 0] }, { p: [BUILD + 0.05, -0.35], v: [0, 0] }];
  const hands = rest();
  const head = { a: 0.05, v: 0 }, body = { s: 0, v: 0 };
  let last: number | null = null, before = { phase: "", u: 0 };
  return (g: CanvasRenderingContext2D, time: number | null) => {
    if (time === null) { hands.splice(0, 2, ...rest()); Object.assign(head, { a: 0.05, v: 0 }); Object.assign(body, { s: 0, v: 0 }); }
    const dt = time === null || last === null || time < last ? 0 : Math.min(1 / 30, time - last);
    last = time;
    builderFrame(g, time, dt, { hands, head, body, before }, (next) => { before = next; });
  };
}

type Rig = { hands: Spring[]; head: { a: number; v: number }; body: { s: number; v: number }; before: { phase: string; u: number } };
function builderFrame(g: CanvasRenderingContext2D, time: number | null, dt: number, rig: Rig, remember: (b: { phase: string; u: number }) => void) {
  g.fillStyle = INK; g.strokeStyle = INK; g.lineCap = "round"; g.lineJoin = "round";
  const { w, h } = BONES.brick;
  // A thick round stroke; `apart`, it is first cut out of whatever is behind it by a thin line of the sign's colour.
  const line = (width: number, apart: boolean, ...points: Point[]) => {
    const path = () => { g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); };
    if (apart) { g.strokeStyle = AMBER; g.lineWidth = width + GAP * 2; path(); g.stroke(); g.strokeStyle = INK; }
    g.lineWidth = width; path(); g.stroke();
  };
  // A brick with its bottom middle at x, y, turned by `turn`, squashed by `squash` and grown by `grow`.
  const brick = (x: number, y: number, turn = 0, squash = 1, grow = 1) => {
    const bw = w * grow * (2 - squash), bh = h * grow * squash;
    g.save(); g.translate(x, y); g.rotate(turn);
    g.beginPath(); g.roundRect(-bw / 2, -bh, bw, bh, 0.016); g.fill();
    for (const k of [-0.24, 0.24]) { g.beginPath(); g.roundRect(k * bw - 0.028 * grow, -bh - 0.032 * grow, 0.056 * grow, 0.036 * grow, 0.008); g.fill(); }
    g.restore();
  };
  const level = (i: number) => ({ x: TOWER + WOBBLE[i]![0], y: -i * h, turn: WOBBLE[i]![1] });
  const t = time === null ? null : time % LOOP;
  // Where along the ground they are; which way they face, 1 the tower's way and -1 the heap's, and while they turn round,
  // from which to which and how far; and while they walk, how far they have come this time, which the feet follow.
  let x = BUILD, turn = { from: 1, to: 1, k: 0 }, walked: number | null = null, beat: ReturnType<typeof between>, held = false;
  let squashed: { i: number; by: number } | null = null, phase = "admire", u = 0;
  const bricks: { x: number; y: number; turn: number }[] = [];
  // A pose held, not travelled to; a brick held out in front at the chest, wherever they are and whichever way they face;
  // and how far along a walk between the heap and the tower they are, setting off and slowing to a stop.
  const pose = (p: Omit<Beat, "at">) => between([{ at: 0, ...p }], 0);
  const carry = (at: number, face: number): Point => [at + 0.15 * face, -0.6];
  const walk = (k: number) => smooth(clamp(k)) * (BUILD - TAKE);
  if (t === null || t < STORY.admire) {
    // The tower stands; hands on hips, leaning back, pleased with it, a bob, and let go, ready to knock it down again.
    u = t === null ? 0 : t / STORY.admire;
    const proud = { hands: [BUILD, -0.43] as Point, spread: 0.08 };
    beat = between([
      { at: 0, ...STAND },
      { at: 0.22, hip: [-0.01, -0.4], lean: -0.06, ...proud, ease: settle },
      { at: 0.5, hip: [-0.01, -0.385], lean: -0.1, ...proud },
      { at: 0.74, hip: [-0.01, -0.4], lean: -0.06, ...proud },
      { at: 1, ...STAND },
    ], u);
    for (let i = 0; i < 4; i++) bricks.push(level(i));
  } else if (t < STORY.admire + STORY.kick) {
    // Wind up, kick the bottom of the tower, then arms up as it all goes over their head, then let them drop.
    phase = "kick"; u = (t - STORY.admire) / STORY.kick;
    const hit = 0.26;
    beat = between([
      { at: 0, ...STAND },
      // The leg drawn well back and the body leaning away from it first, so the kick is seen coming.
      { at: 0.18, hip: [-0.06, -0.37], lean: -0.22, hands: null, foot: [-0.13, -0.12] },
      { at: 0.27, hip: [0.01, -0.42], lean: 0.15, hands: null, foot: [TOWER - BUILD - 0.03, -0.13], ease: slam },
      // A little jump for joy, arms up in a V and waving, and down again.
      { at: 0.42, hip: [0, -0.41], lean: 0, hands: [BUILD + 0.02, -1.02], spread: 0.22, foot: FEET[1], wave: true, ease: settle },
      { at: 0.56, hip: [0, -0.5], lean: -0.04, hands: [BUILD + 0.03, -1.08], spread: 0.25, wave: true, hop: 0.09, ease: settle },
      { at: 0.68, hip: [0, -0.39], lean: 0.02, hands: [BUILD + 0.02, -1.0], spread: 0.22, wave: true, hop: 0, ease: slam },
      { at: 0.78, hip: [0, -0.41], lean: 0, hands: [BUILD + 0.02, -1.0], spread: 0.22, wave: true },
      { at: 1, ...STAND },
    ], u);
    // The kick jolts the free arms back and up.
    if (rig.before.phase === "kick" && rig.before.u < hit && u >= hit) for (const hand of rig.hands) { hand.v[0] -= 2.6; hand.v[1] -= 1.4; }
    // Each brick, top first, flies in an arc over their head to its place in the heap, turning over as it goes, and bumps down.
    for (let i = 0; i < 4; i++) {
      const from = level(i), to = HEAP[3 - i]!, k = clamp((u - hit - (3 - i) * 0.035) / 0.4);
      if (k <= 0) { bricks.push(from); continue; }
      const arc = 4 * k * (1 - k), bump = k > 0.86 ? 0.03 * Math.sin(Math.PI * (k - 0.86) / 0.14) : 0, e = smooth(k);
      bricks.push({ x: mix(from.x, to.x, e), y: mix(from.y, to.y, k) - arc * (1 - i * 0.12) - bump, turn: mix(from.turn, to.turn + (i % 2 ? -1 : 1) * Math.PI * 2, e) });
    }
  } else {
    // Fetching brick `n`: turn to the heap and walk there, bend and take the top brick, come up with it, turn and walk back
    // to the tower carrying it, and set it down hard.
    const into = t - STORY.admire - STORY.kick, n = Math.floor(into / STORY.fetch), s = into - n * STORY.fetch, from = HEAP[3 - n]!, to = level(n);
    phase = `fetch${n}`; u = s / STORY.fetch;
    const pick = bendFor(from.y - h / 2), put = bendFor(to.y - h / 2), grab: Point = [from.x, from.y - h / 2], place: Point = [to.x, to.y - h / 2];
    const CARRYING = { hip: [0, -0.4] as Point, lean: 0.02 }, took = FETCH.there + (FETCH.up - FETCH.there) * 0.44, landed = FETCH.back + FETCH.down * 0.47;
    if (s < FETCH.turned) {
      // Turning starts briskly and slows into the new way, rather than easing in from a standstill.
      turn = { from: 1, to: -1, k: settle(s / FETCH.turned) };
      beat = pose(STAND);
    } else if (s < FETCH.there) {
      // Off to the heap, leaning into it as they get going and straightening as they stop.
      const k = (s - FETCH.turned) / (FETCH.there - FETCH.turned);
      turn = { from: -1, to: -1, k: 0 }; walked = walk(k); x = BUILD - walked;
      beat = pose({ ...STAND, lean: STAND.lean + 0.17 * Math.sin(Math.PI * k) });
    } else if (s < FETCH.up) {
      x = TAKE; turn = { from: -1, to: -1, k: 0 };
      beat = between([
        { at: 0, ...STAND },
        { at: 0.44, hip: [0, pick.y], lean: pick.lean, hands: grab },
        { at: 0.6, hip: [0, pick.y], lean: pick.lean, hands: grab },
        { at: 1, ...CARRYING, hands: carry(TAKE, -1), ease: overshoot },
      ], (s - FETCH.there) / (FETCH.up - FETCH.there));
    } else if (s < FETCH.round) {
      // Turning back with it, the brick coming round in front of them.
      const k = settle((s - FETCH.up) / (FETCH.round - FETCH.up));
      x = TAKE; turn = { from: -1, to: 1, k };
      beat = pose({ ...CARRYING, hands: carry(TAKE, mix(-1, 1, k)) });
    } else if (s < FETCH.back) {
      // Back to the tower with it, upright under the weight.
      turn = { from: 1, to: 1, k: 0 }; walked = walk((s - FETCH.round) / (FETCH.back - FETCH.round)); x = TAKE + walked;
      beat = pose({ ...CARRYING, hands: carry(x, 1) });
    } else {
      beat = between([
        { at: 0, ...CARRYING, hands: carry(BUILD, 1) },
        { at: 0.47, hip: [0, put.y], lean: put.lean, hands: place, ease: slam },
        { at: 1, ...STAND, ease: settle },
      ], (s - FETCH.back) / FETCH.down);
    }
    // The brick lands: the body takes the blow and the head nods.
    const landing = landed / STORY.fetch;
    if (rig.before.phase === phase && rig.before.u < landing && u >= landing) { rig.body.v -= 3.2; rig.head.v += 4.5; }
    for (let i = 0; i < n; i++) bricks.push(level(i));
    for (let i = 3 - n - 1; i >= 0; i--) bricks.push(HEAP[i]!);
    if (s < took) bricks.push(from);
    else if (s < landed) held = true;
    else { bricks.push(to); squashed = { i: bricks.length - 1, by: 1 - 0.3 * Math.sin(Math.PI * clamp((s - landed) / 0.1)) }; }
  }
  remember({ phase, u });
  bricks.forEach((b, i) => brick(b.x, b.y, b.turn, squashed?.i === i ? squashed.by : 1));

  // The feet. Walking, each is planted while the body passes over it, then lifts and swings through to the next step, and
  // the hips rise as they pass over the planted foot, twice a stride. Standing, they are half a step apart.
  const stride = walked === null ? null : walked / (STEP * 2);
  const gait = (i: number) => {
    if (stride === null) return { off: 0, lift: 0 };
    const p = (stride + (i ? 0 : 0.5)) % 1;
    if (p < 0.5) return { off: STEP / 2 - (p / 0.5) * STEP, lift: 0 };
    const q = (p - 0.5) / 0.5;
    return { off: -STEP / 2 + smooth(q) * STEP, lift: 0.075 * Math.sin(Math.PI * q) };
  };
  const steps = [gait(0), gait(1)], bob = stride === null ? 0 : 0.03 * (1 - Math.cos(stride * Math.PI * 4)) / 2;

  // The body, as it would be seen from the side facing `face`, and from the front; part way round, in between.
  // Standing, never quite still while pointed at: a little bounce of the weight and a sway, the way someone at work fidgets.
  const fidget = time === null || stride !== null ? 0 : 1;
  const hip: Point = [x + beat.hip[0] + fidget * 0.008 * Math.sin(time! * 9.1), beat.hip[1] - bob - fidget * 0.014 * Math.abs(Math.sin(time! * 6.9))];
  const lean = beat.lean + fidget * 0.035 * Math.sin(time! * 5.3), foot = beat.foot;
  // The head sits clear of the body, with a gap, the way it does on a sign.
  const up = 0.08 + BONES.head, length = BONES.body * (1 + rig.body.s);
  type Frame = { neck: Point; head: Point; shoulders: [Point, Point]; feet: [Point, Point]; bends: { legs: [number, number]; arms: [number, number] } };
  const side = (face: number): Frame => {
    const dir: Point = [Math.sin(lean) * face, -Math.cos(lean)], neck: Point = [hip[0] + dir[0] * length, hip[1] + dir[1] * length];
    const nod = rig.head.a, shoulder: Point = [neck[0] - dir[0] * 0.05, neck[1] - dir[1] * 0.05];
    const feet: [Point, Point] = stride === null
      ? [[x + FEET[0]![0] * face, -beat.hop], [x + foot[0] * face, foot[1] - beat.hop]]
      : [[x + steps[0]!.off * face, -steps[0]!.lift], [x + steps[1]!.off * face, -steps[1]!.lift]];
    return { neck, head: [neck[0] + Math.sin(nod) * face * up, neck[1] - Math.cos(nod) * up], shoulders: [shoulder, shoulder], feet, bends: { legs: [-face, -face], arms: [face, face] } };
  };
  const front: Frame = {
    neck: [hip[0], hip[1] - length], head: [hip[0], hip[1] - length - up], shoulders: [[hip[0] - 0.08, hip[1] - length + 0.05], [hip[0] + 0.08, hip[1] - length + 0.05]],
    feet: [[x - STEP / 2, 0], [x + STEP / 2, 0]], bends: { legs: [1, -1], arms: [1, -1] },
  };
  const blend = (a: Frame, b: Frame, k: number): Frame => ({
    neck: lerp(a.neck, b.neck, k), head: lerp(a.head, b.head, k), shoulders: [lerp(a.shoulders[0], b.shoulders[0], k), lerp(a.shoulders[1], b.shoulders[1], k)],
    // The foot that moves is lifted as it steps round.
    feet: [lerp(a.feet[0], b.feet[0], k), lerp(a.feet[1], b.feet[1], k)].map((f, i) => [f[0], f[1] - (i ? 0.05 : 0.02) * Math.sin(Math.PI * k)] as Point) as [Point, Point],
    bends: k < 0.5 ? a.bends : b.bends,
  });
  const k = turn.k, frontness = turn.from === turn.to ? 0 : 1 - Math.abs(2 * k - 1), face = k < 0.5 ? turn.from : turn.to;
  const frame = turn.from === turn.to ? side(face) : k < 0.5 ? blend(side(turn.from), front, smooth(k * 2)) : blend(front, side(turn.to), smooth(k * 2 - 1));

  // The hands: reaching for the brick together, or hanging free from the shoulders, a little forward, swinging.
  const sub = dt / 4;
  for (let step = 0; step < 4 && dt > 0; step++) {
    rig.hands.forEach((hand, i) => {
      // Holding, both on the brick, or apart as `spread` says; free, one hangs a little forward and the other a little back.
      const s = frame.shoulders[i]!, spread = (i ? beat.spread : -beat.spread) * (1 - frontness * 0.3);
      const waving = beat.wave && time !== null ? [0.045 * Math.sin(time * 13 + i * Math.PI), 0.06 * Math.sin(time * 13 + i * Math.PI + 1.2)] : [0, 0];
      if (beat.hands) pull(hand, [beat.hands[0] + spread + waving[0]!, beat.hands[1] + waving[1]!], SPRINGS.holding.stiff, SPRINGS.holding.damp, sub);
      else {
        // Walking, each arm swings against the leg on its side, wide, the way a sign's walker does, and follows the stride
        // closely enough to keep up with it; standing, it hangs loose and flops.
        const swing = stride === null ? 0 : -steps[i]!.off * 2.6 * face, loose = stride === null ? SPRINGS.free[i]! : SPRINGS.walking;
        pull(hand, [s[0] + mix((i ? -0.06 : 0.1) * face, i ? 0.03 : -0.03, frontness) + swing, s[1] + 0.34], loose.stiff, loose.damp, sub);
      }
    });
    const target = mix(0.05, lean * 0.6, 0.6) * (1 - frontness);
    rig.head.v += (SPRINGS.head.stiff * (target - rig.head.a) - SPRINGS.head.damp * rig.head.v) * sub; rig.head.a += rig.head.v * sub;
    rig.body.v += (SPRINGS.squash.stiff * -rig.body.s - SPRINGS.squash.damp * rig.body.v) * sub; rig.body.s += rig.body.v * sub;
  }
  if (dt === 0) rig.hands.forEach((hand, i) => { const s = frame.shoulders[i]!; if (beat.hands) hand.p = [beat.hands[0] + (i ? beat.spread : -beat.spread), beat.hands[1]]; else hand.p = [s[0] + (i ? -0.06 : 0.1) * face, s[1] + 0.34]; });
  // A hand can't be further from its shoulder than the arm is long.
  const reachOf = BONES.upper + BONES.fore - 1e-3;
  rig.hands.forEach((hand, i) => { const s = frame.shoulders[i]!, dx = hand.p[0] - s[0], dy = hand.p[1] - s[1], d = Math.hypot(dx, dy); if (d > reachOf) hand.p = [s[0] + (dx / d) * reachOf, s[1] + (dy / d) * reachOf]; });

  // The body: wider at the shoulders than at the hips, its corners rounded, the way a sign's figure is.
  const torso = (from: Point, to: Point) => {
    const dx = to[0] - from[0], dy = to[1] - from[1], d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d, round = 0.035;
    const a = THICKNESS.hips / 2 - round, b = THICKNESS.shoulders / 2 - round;
    g.lineWidth = round * 2; g.beginPath();
    g.moveTo(from[0] + nx * a, from[1] + ny * a); g.lineTo(to[0] + nx * b, to[1] + ny * b); g.lineTo(to[0] - nx * b, to[1] - ny * b); g.lineTo(from[0] - nx * a, from[1] - ny * a);
    g.closePath(); g.fill(); g.stroke();
  };
  // Draw, all one ink, the way a sign's figure is: the far arm behind everything; the far leg, then the near leg cut out of
  // it; the body over the tops of both, so the hips stay whole; the head; and the near arm cut out of the body.
  const arm = (i: number) => { const s = frame.shoulders[i]!, [elbow, end] = reach(s, rig.hands[i]!.p, BONES.upper, BONES.fore, frame.bends.arms[i]!); line(THICKNESS.arm, i === 0, s, elbow, end); };
  arm(1);
  frame.feet.forEach((f, i) => { const [knee, end] = reach(hip, f, BONES.thigh, BONES.shin, frame.bends.legs[i]!); line(THICKNESS.leg, i === 1, hip, knee, end, [end[0] + 0.06 * (frontness > 0.5 ? (i ? 1 : -1) * 0.4 : face), end[1]]); });
  torso(hip, frame.neck);
  g.beginPath(); g.arc(frame.head[0], frame.head[1], BONES.head, 0, Math.PI * 2); g.fill();
  arm(0);
  if (held) {
    // Held in front, cut out of the arms and body behind it.
    const [a, b] = rig.hands, at: Point = [(a!.p[0] + b!.p[0]) / 2, (a!.p[1] + b!.p[1]) / 2 + h / 2];
    g.strokeStyle = AMBER; g.lineWidth = GAP * 2; g.beginPath(); g.roundRect(at[0] - w / 2, at[1] - h, w, h, 0.016); g.stroke(); g.strokeStyle = INK;
    brick(at[0], at[1]);
  }
}

/** Chevrons pointing left, the way the arrow sign does, in thick round strokes. */
function chevrons(g: CanvasRenderingContext2D, x: number, y: number, size: number, count: number) {
  g.lineWidth = size * 0.26; g.lineCap = "round"; g.lineJoin = "round";
  for (let i = 0; i < count; i++) {
    const left = x + i * size * 0.78;
    g.beginPath(); g.moveTo(left + size * 0.42, y - size * 0.5); g.lineTo(left, y); g.lineTo(left + size * 0.42, y + size * 0.5); g.stroke();
  }
}

/** What the middle light shows, for the weather the season brings. */
function weather(g: CanvasRenderingContext2D, of: Season, cx: number, cy: number, u: number) {
  const dot = (x: number, y: number, c: string) => { g.fillStyle = c; g.fillRect(cx + x * u, cy + y * u, u * 0.86, u * 0.86); };
  if (of === "winter") { for (let i = -4; i <= 4; i++) { dot(i, 0, "#bfe8ff"); dot(0, i, "#bfe8ff"); if (Math.abs(i) <= 3) { dot(i, i, "#7fd0ff"); dot(i, -i, "#7fd0ff"); } } }
  else if (of === "summer") { for (let a = 0; a < 8; a++) { const t = (a / 8) * Math.PI * 2; dot(Math.round(Math.cos(t) * 4.2), Math.round(Math.sin(t) * 4.2), "#ffd23c"); } for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) if (x * x + y * y < 6) dot(x, y, "#ffb000"); }
  else { for (let x = -4; x <= 4; x++) for (let y = -3; y <= 0; y++) if ((x * x) / 18 + ((y + 1.5) * (y + 1.5)) / 3 < 1) dot(x, y, "#dfe6ee"); for (const [x, y] of [[-3, 2], [-1, 3], [1, 2], [3, 3], [-2, 4], [2, 4]] as const) dot(x, y, "#6fb7ff"); }
}

/** A tall stack of round bricks on a round plate, the sort a LEGO street sign stands on, with the stud left showing at the top. */
function pole(muted: Tint): { parts: Object3D[]; stripes: CanvasTexture } {
  // White round bricks, glossy like new ones.
  const material = plastic(WHITE, muted), parts: Object3D[] = [], to = 18;
  const foot = new Mesh(new CylinderGeometry(ROUND + 0.8, ROUND + 0.8, 0.38, 40), plastic(CLIP, muted));
  foot.position.y = FLOOR + 0.19;
  parts.push(foot);
  const bricks = Math.round((to - FLOOR - 0.4) / 1.2), shape = new CylinderGeometry(ROUND, ROUND, 1.17, 36);
  // Two printed bricks low down, in yellow and black stripes, the way the bottom of a street pole is marked.
  const stripes = paint(512, 128, (g) => {
    g.fillStyle = "#ffcd1f"; g.fillRect(0, 0, 512, 128); g.fillStyle = INK;
    for (let x = -128; x < 640; x += 64) { g.beginPath(); g.moveTo(x, 128); g.lineTo(x + 32, 128); g.lineTo(x + 32 + 128, 0); g.lineTo(x + 128, 0); g.closePath(); g.fill(); }
  });
  // Wrapping round, so the stripes can be slid along without a seam: they repeat every eighth of the way.
  stripes.wrapS = RepeatWrapping;
  const marked = plastic(WHITE, muted, { map: stripes });
  for (let i = 0; i < bricks; i++) {
    const brick = new Mesh(shape, i === 3 || i === 4 ? marked : material);
    brick.position.y = FLOOR + 0.4 + i * 1.2 + 0.6;
    parts.push(brick);
  }
  const stud = new Mesh(studGeometry(true).scale(0.95, 1, 0.95), material);
  stud.position.y = FLOOR + 0.4 + bricks * 1.2;
  parts.push(stud);
  return { parts, stripes };
}

/**
 * The baseplate it stands on, studs and all, fading into the page the further it goes, so there is no edge to it. The fade
 * happens last, on the colour that goes on the screen, so it is the page's own white it fades into.
 */
export function baseplate(color: string, page: string, shown: { value: number }): Object3D[] {
  const fade = (m: MeshStandardMaterial) => {
    m.onBeforeCompile = (shader) => {
      // The colour as it goes on the screen, not as the lighting works it out, since that is what it is mixed with.
      shader.uniforms.page = { value: new Color(page).convertLinearToSRGB() };
      shader.uniforms.shown = shown;
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec2 vFloor;").replace("#include <project_vertex>", `#include <project_vertex>
        vec4 floorAt = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          floorAt = instanceMatrix * floorAt;
        #endif
        vFloor = (modelMatrix * floorAt).xz;`);
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vFloor;\nuniform vec3 page;\nuniform float shown;").replace("#include <dithering_fragment>", `#include <dithering_fragment>
        // Further out the more of it is shown, so it spreads out from under the pole.
        float away = smoothstep(${(SPREAD * 0.25).toFixed(1)} * shown, ${(SPREAD * 0.92).toFixed(1)} * shown + 0.01, length(vFloor * vec2(1.0, 1.35)));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, page, away);`);
    };
    m.customProgramCacheKey = () => "baseplate";
    return m;
  };
  const material = fade(new MeshStandardMaterial({ color, roughness: 0.42 }));
  const plate = new Mesh(new PlaneGeometry(SPREAD * 2, SPREAD * 2).rotateX(-Math.PI / 2), material);
  plate.position.y = FLOOR;
  plate.receiveShadow = true;
  const across = SPREAD * 2 - 1, studs = new InstancedMesh(studGeometry(true, 10), material, across * across), at = new Matrix4();
  for (let i = 0; i < across * across; i++) studs.setMatrixAt(i, at.makeTranslation((i % across) - SPREAD + 1, FLOOR, Math.floor(i / across) - SPREAD + 1));
  studs.receiveShadow = true;
  // Not outlined in the instructions: it isn't one of the parts.
  plate.layers.set(1); studs.layers.set(1);
  return [plate, studs];
}

/** A clip round the pole, and the short arm out to whatever it holds. */
function clip(y: number, muted: Tint, arm = 0.6): Group {
  const group = new Group(), material = plastic(CLIP, muted);
  group.userData.clip = true;
  const ring = new Mesh(new TorusGeometry(ROUND + 0.04, 0.13, 10, 36).rotateX(Math.PI / 2), material);
  const bar = new Mesh(new CylinderGeometry(0.12, 0.12, arm, 10).rotateX(Math.PI / 2), material);
  ring.position.y = y; bar.position.set(0, y, ROUND + arm / 2);
  group.add(ring, bar);
  return group;
}

/**
 * The stickers people have slapped on it: real pictures, each cut out round its subject with a thick white edge, the way
 * die-cut stickers are, in public/stickers. Luffy from One Piece, a Leonida licence plate for GTA VI, Messi kissing the
 * World Cup, Miles Morales's spider from Into the Spider-Verse, and a HELLO my name is tag that says snow.
 */
const STICKERS = ["luffy-jump", "leonida", "messi", "miles-logo", "name-tag"] as const;
type StickerName = (typeof STICKERS)[number];
/** A sticker's picture; the same shape all in white, which is its back; and how wide it is for its height. */
export type Art = { front: Texture; back: Texture; aspect: number };

/** A sticker's picture, loaded, with its plain white back. */
async function artOf(src: string): Promise<Art> {
  const image = new Image();
  image.src = src;
  await image.decode();
  const { naturalWidth: w, naturalHeight: h } = image;
  const front = paint(w, h, (g) => g.drawImage(image, 0, 0));
  const back = paint(w, h, (g) => { g.drawImage(image, 0, 0); g.globalCompositeOperation = "source-in"; g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h); });
  return { front, back, aspect: w / h };
}

export async function stickers(): Promise<Record<StickerName, Art>> {
  return Object.fromEntries(await Promise.all(STICKERS.map(async (name) => [name, await artOf(`/stickers/${name}.webp`)]))) as Record<StickerName, Art>;
}

/**
 * Stickers from the anime he rates highest, each a moment or a pose in action, cut out as die-cut stickers, in
 * public/stickers/anime: seven are pictures he chose himself (Frieren, the Going Merry, Zoro twice, Naruto in sage mode,
 * a striker, Sukuna on his throne). Each is on one thing only: a few small ones on the backs of the street sign, most
 * on the phone box among its other stickers, and the rest on the vending machine.
 */
export const ON_SIGNPOST = ["gon", "killua", "nezuko", "kurama", "yuta", "megumin", "aqua", "l"] as const;
export const ON_PHONE_BOX = ["luffy", "sukuna", "nothing", "edward", "roy", "asuka", "akame", "koro", "thorfinn", "ryuk", "titan", "okabe", "kurisu", "iori"] as const;
export const ON_VENDING = ["merry", "zoro1062", "sage", "striker", "frieren", "muichiro", "yuji", "power"] as const;
/** The drawn stickers the vending machine has among them. */
export const DRAWN_ON_VENDING = ["apps", "games", "star", "bolt", "alien"] as const;
export type AnimeName = (typeof ON_SIGNPOST)[number] | (typeof ON_PHONE_BOX)[number] | (typeof ON_VENDING)[number];
/** Those of them that loaded, in the order asked for: one that didn't arrive is left off, and whatever they go on is still built. */
/**
 * Fetches ahead what the street sign is made with (its pictures and the clip in its mirror), from a page that isn't the
 * home page, so that going home it has only to be built, not waited for.
 */
export function warm(): void {
  for (const src of [...STICKERS.map((name) => `/stickers/${name}.webp`), ...ON_SIGNPOST.map((name) => `/stickers/anime/${name}.webp`), CLIP_FILE]) void fetch(src).catch(() => undefined);
}
export async function animeStickers(names: readonly AnimeName[]): Promise<Art[]> {
  const all = await Promise.all(names.map((name) => artOf(`/stickers/anime/${name}.webp`).catch(() => null)));
  return all.filter((a): a is Art => a !== null);
}
/** How a sticker's plastic looks: a little less shiny than the sign, and see-through round its edge. */
const STUCK = { transparent: true, alphaTest: 0.5, roughness: 0.45, clearcoat: 0.6 };

/**
 * What a sticker is stuck on, in the thing's own flat coordinates, z out of its face. `inner` is the outline of its raised
 * face and `outer` the outline of the whole thing, round its rim; `top` is how high the face is and `ledge` how high the
 * rim is; `side` how deep its edge goes before the back. `height`, if given, is the face's height at a point, for one that
 * bulges.
 */
export type Surface = { inner: Point[]; outer: Point[]; top: number; ledge: number; side: number; height?: (x: number, y: number) => number };

/** How far a point is outside a closed outline (less than nothing inside), the nearest point on it, and the way out there. */
function edgeOf(outline: Point[], [px, py]: Point) {
  const count = outline.length;
  // Asked of the same few outlines for every point of every sticker, tens of thousands of times as a page arrives, so
  // which way round an outline goes is worked out once, and nothing is made along the way that has to be thrown away.
  let turn = WOUND.get(outline);
  if (!turn) {
    let area = 0;
    for (let i = 0; i < count; i++) { const a = outline[i]!, b = outline[i + 1 === count ? 0 : i + 1]!; area += a[0] * b[1] - b[0] * a[1]; }
    WOUND.set(outline, turn = area > 0 ? 1 : -1);
  }
  let best = Infinity, nearest = 0, along = 0, inside = false;
  for (let i = 0; i < count; i++) {
    const a = outline[i]!, b = outline[i + 1 === count ? 0 : i + 1]!, ax = a[0], ay = a[1], bx = b[0], by = b[1];
    if ((ay > py) !== (by > py) && px < ((bx - ax) * (py - ay)) / (by - ay) + ax) inside = !inside;
    const dx = bx - ax, dy = by - ay, k = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)), ex = px - (ax + dx * k), ey = py - (ay + dy * k), d = ex * ex + ey * ey;
    if (d < best) { best = d; nearest = i; along = k; }
  }
  const a = outline[nearest]!, b = outline[nearest + 1 === count ? 0 : nearest + 1]!, dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, far = Math.sqrt(best);
  return { d: inside ? -far : far, q: [a[0] + dx * along, a[1] + dy * along] as Point, n: [(dy / l) * turn, (-dx / l) * turn] as Point };
}
/** Which way round each outline goes, once it has been worked out. */
const WOUND = new WeakMap<Point[], 1 | -1>();

/**
 * A sticker pressed onto something the way a real one is: it lies on the face, follows the face where it bulges, steps down
 * onto the rim, and where it hangs over the edge it folds down the side and, if there is enough of it, round onto the back.
 * `x`, `y` are where its middle goes and `turn` its slant, in the surface's coordinates; its picture is never stretched,
 * only bent.
 */
export function pressOn(art: Art, muted: Tint, { x, y, wide, turn }: { x: number; y: number; wide: number; turn: number }, surface: Surface): Mesh {
  const tall = wide / art.aspect, geometry = new PlaneGeometry(wide, tall, 36, Math.max(12, Math.round(36 / art.aspect))), at = geometry.getAttribute("position");
  const c = Math.cos(turn), s = Math.sin(turn), lift = 0.008, step = 0.07;
  for (let i = 0; i < at.count; i++) {
    const lx = at.getX(i), ly = at.getY(i), p: Point = [x + lx * c - ly * s, y + lx * s + ly * c];
    const out = edgeOf(surface.outer, p);
    if (out.d > 0) {
      // Over the edge: down the side by as much as hangs over, then round onto the back.
      const down = Math.min(out.d, surface.side), under = Math.max(0, out.d - surface.side);
      at.setXYZ(i, out.q[0] + out.n[0] * (lift - under), out.q[1] + out.n[1] * (lift - under), surface.ledge - down - (under ? lift : 0));
      continue;
    }
    const inn = edgeOf(surface.inner, p);
    const face = surface.height?.(p[0], p[1]) ?? surface.top, z = inn.d <= 0 ? face : mix(surface.top, surface.ledge, smooth(clamp(inn.d / step)));
    at.setXYZ(i, p[0], p[1], z + lift);
  }
  geometry.computeVertexNormals();
  return new Mesh(geometry, plastic(WHITE, muted, { map: art.front, ...STUCK, side: 2 }));
}

/** A sign's face and rim, as a surface for stickers: the outline of the plate, and of the white rim round it. */
function signSurface(points: readonly (readonly [number, number])[], round: number): Surface {
  const outline = (shape: Shape) => shape.getPoints(10).map((p) => [p.x, p.y] as Point);
  return { inner: outline(rounded(grown(points, 0.06), round + 0.04)), outer: outline(rounded(grown(points, 0.39), round + 0.32)), top: THICK / 2 + 0.05 + 0.025, ledge: THICK / 2 - 0.1 + 0.04, side: THICK + 0.08 };
}

/**
 * A sticker wrapped round the pole, `wide` the angle it goes round, put on at a slant: it winds round a little as it goes
 * up, hugging the pole all the way, rather than tipping off it.
 */
function sticker(art: Art, at: { y: number; turn: number; tilt: number }, muted: Tint, wide = 1.55): Mesh {
  const r = ROUND + 0.012, tall = (ROUND * wide) / art.aspect, geometry = new PlaneGeometry(ROUND * wide, tall, 32, 12), p = geometry.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i), v = p.getY(i), a = at.turn + u / ROUND, y = at.y + v + u * Math.tan(at.tilt);
    p.setXYZ(i, Math.sin(a) * r, y, Math.cos(a) * r);
  }
  geometry.computeVertexNormals();
  const mesh = new Mesh(geometry, plastic(WHITE, muted, { map: art.front, ...STUCK }));
  mesh.userData.stuck = true;
  return mesh;
}

/** How big the round mirror at the top is, and how far its glass bulges out in the middle, like a road mirror's. */
const MIRROR = { radius: 3.3, bulge: 0.22, rim: 0.34 };
/** The clip that plays in it: a One Piece edit, cut square to fit the round, with no sound. */
const CLIP_FILE = "/sign/clip.mp4";

/**
 * The round mirror at the top: a dark back, a white rim, and glass that bulges out a little, like the mirrors on blind
 * corners, with a clip playing in it, muted and round and round. `screen` is the clip.
 */
function mirror(screen: Texture, muted: Tint): Group {
  const group = new Group(), { radius, bulge, rim } = MIRROR, round = (r: number) => new Shape().absarc(0, 0, r, 0, Math.PI * 2, false);
  const extrude = (r: number, depth: number) => new ExtrudeGeometry(round(r), { depth, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.06, bevelSegments: 3, curveSegments: 64 });
  const back = new Mesh(extrude(radius + rim, THICK).translate(0, 0, -THICK / 2 - 0.1), plastic("#fbfbf8", muted));
  const body = new Mesh(extrude(radius, THICK).translate(0, 0, -THICK / 2), plastic("#1b1b22", muted));
  // The glass: a disc pushed out into a shallow dome, the clip on it lit from inside, under a hard shine.
  const glass = new CircleGeometry(radius - 0.08, 64, 0, Math.PI * 2), at = glass.getAttribute("position");
  for (let i = 0; i < at.count; i++) { const r = Math.hypot(at.getX(i), at.getY(i)) / radius; at.setZ(i, bulge * (1 - r * r)); }
  glass.computeVertexNormals();
  const face = new Mesh(glass, plastic("#000000", muted, { map: screen, emissiveMap: screen, emissive: "#ffffff", emissiveIntensity: 0.9, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02 }));
  face.position.z = THICK / 2 + 0.06;
  group.add(back, body, face);
  return group;
}

/**
 * The traffic light's lead: a coiled cable, like an old phone's, from under the light down in a loop and into the pole.
 * It is a coil wound round a path, then a tube along the coil.
 */
function cable(muted: Tint): Mesh {
  const path = new CatmullRomCurve3([[5.3, 5.62, 0.45], [5.45, 4.3, 0.62], [4.7, 2.95, 0.72], [3.1, 2.45, 0.55], [1.7, 2.85, 0.25], [0.88, 3.35, 0.02]].map(([x, y, z]) => new Vector3(x, y, z)));
  const steps = 520, turns = 22, wind = 0.15, frames = path.computeFrenetFrames(steps, false), coil: Vector3[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, a = t * turns * Math.PI * 2, at = path.getPointAt(t);
    coil.push(at.add(frames.normals[i]!.clone().multiplyScalar(Math.cos(a) * wind)).add(frames.binormals[i]!.clone().multiplyScalar(Math.sin(a) * wind)));
  }
  return new Mesh(new TubeGeometry(new CatmullRomCurve3(coil), steps * 2, 0.06, 6, false), plastic(HOUSING, muted));
}

/** A light on the traffic light: a disc of dark glass, with whatever it is saying lit up on it. */
function lamp(picture: CanvasTexture, muted: Tint): Group {
  const group = new Group();
  // A white ring round the glass, the way the lights on a new set have one.
  const rim = new Mesh(new CylinderGeometry(1.02, 1.02, 0.14, 36).rotateX(Math.PI / 2), plastic(WHITE, muted));
  const glass = new Mesh(new CircleGeometry(0.94, 36), plastic("#0c0e11", muted, { map: picture, emissiveMap: picture, emissive: "#ffffff", emissiveIntensity: 0.95, roughness: 0.12 }));
  glass.position.z = 0.085;
  // Round and seen side on, they outline in broken arcs, so the instructions leave them out.
  rim.layers.set(1); glass.layers.set(1);
  group.add(rim, glass);
  return group;
}

/**
 * A LEGO street sign, the way to everywhere else. The diamond at the top is him. The arrow goes to the playground, the work
 * sign to the work, and the traffic light, which keeps his time and his weather, says hi. Point at one and the rest go grey.
 */
export async function createSignpost(canvas: HTMLCanvasElement, { font, still, stage, intro, arrive = null, onHover, onPick }: Options): Promise<Signpost> {
  // The clip in the mirror at the top, from a One Piece edit: muted so it may play by itself, round and round.
  const video = Object.assign(document.createElement("video"), { src: CLIP_FILE, muted: true, loop: true, playsInline: true, preload: "auto" });
  video.setAttribute("muted", ""); video.setAttribute("playsinline", "");
  void video.play().catch(() => undefined);
  const screen = new VideoTexture(video);
  screen.colorSpace = SRGBColorSpace;
  // If it can't be made (no 3D in this browser, a sticker that won't load), the clip mustn't go on playing to nobody.
  const stop = () => { video.pause(); video.removeAttribute("src"); video.load(); screen.dispose(); };
  const [art, fun, smalls] = await Promise.all([
    stickers(), funFonts(), Promise.all(ON_SIGNPOST.map(async (name) => (await animeStickers([name]))[0])), document.fonts.load(`80px ${font}`).catch(() => undefined),
  ]).catch((e: unknown) => { stop(); throw e; });
  /** The small ones from his anime, by name; one that didn't arrive is simply not there. */
  const tiny = Object.fromEntries(ON_SIGNPOST.map((name, i) => [name, smalls[i]])) as Record<(typeof ON_SIGNPOST)[number], Art | undefined>;
  const renderer = (() => {
    try { return new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" }); } catch (e) { stop(); throw e; }
  })();
  renderer.toneMapping = NeutralToneMapping;
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene(), camera = new PerspectiveCamera(30, 1, 1, 300), env = studio(renderer, ROOM);
  scene.environment = env; scene.environmentIntensity = 1;
  // The sun, from over the left shoulder, so the shadow falls back and away across the studs.
  const key = new DirectionalLight("#fff6ea", 2.3);
  key.position.set(-9, 26, 16);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
  Object.assign(key.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 4, far: 70 });
  key.target.position.set(0, FLOOR, 0);
  scene.add(key, key.target);
  // The baseplate is drawn on the second layer, so the outlines of the instructions leave it out.
  const floor = { value: intro ? 0 : 1 }, ground = baseplate("#e7e7e2", PAGE, floor);
  // Not there at all on the paper of the instructions; it spreads out once the sign is put in its place.
  for (const g of ground) g.visible = !intro;
  scene.add(...ground);
  camera.layers.enable(1);
  const lines = new Lines(renderer, BLUE);

  // How each sign is painted. The stickers grey out with the pole, but are built on their own.
  const tints = { pole: tint(), me: tint(), play: tint(), work: tint(), hi: tint(), about: tint(), stickers: tint() };
  tints.stickers.muted = tints.pole.muted;
  const rig = new Group(), groups: Record<SignId | "pole", Group> = { pole: new Group(), me: new Group(), play: new Group(), work: new Group(), hi: new Group(), about: new Group() };
  rig.add(...Object.values(groups));
  scene.add(rig);

  // The pole, its clips, and the stickers people have slapped on it.
  const post = pole(tints.pole);
  groups.pole.add(...post.parts, clip(15.8, tints.pole), clip(10.4, tints.pole, 0.74), clip(4.6, tints.pole), clip(9.8, tints.pole, 0.3));
  // Messi kissing the World Cup, wrapped round the pole between the arrow and the work sign.
  groups.pole.add(sticker(art.messi, { y: 8.25, turn: 0.45, tilt: -0.06 }, tints.stickers, 2.1));

  // The round mirror at the top, with the clip playing in it. High enough that it clears the arrow below.
  const top = mirror(screen, tints.me);
  top.position.set(0, 15.8, FRONT);
  groups.me.add(top);
  // Stickers slapped on the signs themselves, the way people do, each a little crooked.
  // His name tag over the rim at the bottom right, clear of the glass's bulge, its corner coming away.
  {
    // The mirror as something to stick on: the dark face, its glass bulging out, the white rim round it, and the edge.
    const ring = (r: number) => Array.from({ length: 72 }, (_, i) => [Math.cos((i / 72) * Math.PI * 2) * r, Math.sin((i / 72) * Math.PI * 2) * r] as Point);
    const glass = MIRROR.radius - 0.08, face = THICK / 2 + 0.05;
    const surface: Surface = {
      inner: ring(MIRROR.radius + 0.06), outer: ring(MIRROR.radius + MIRROR.rim + 0.05), top: face, ledge: THICK / 2 - 0.05, side: THICK + 0.1,
      height: (x, y) => { const r = Math.hypot(x, y) / glass; return r < 1 ? face + 0.01 + MIRROR.bulge * (1 - r * r) : face; },
    };
    top.add(pressOn(art["name-tag"], tints.me, { x: 1.95, y: -1.95, wide: 2.1, turn: 0.42 }, surface));
  }

  // To the playground, pointing back at the words, the way you came in.
  const arrow = [[-4.9, 0], [-3.3, 1.5], [4.8, 1.5], [4.8, -1.5], [-3.3, -1.5]] as const;
  // Pointed at, its word runs off towards the point with chevrons after it, round and round, like a sign that is lit up.
  // `scroll` is how far it has run; one `LAP` brings the word back where it started.
  // Long enough that the chevrons behind the word are gone past the point before the word comes round again.
  const playFace = signFace(1024, 320, BLUE_SIGN, () => undefined), LAP = 1260;
  const drawPlay = (scroll: number) => {
    const g = playFace.image.getContext("2d") as CanvasRenderingContext2D;
    g.fillStyle = BLUE_SIGN; g.fillRect(0, 0, 1024, 320);
    g.strokeStyle = WHITE; g.lineWidth = 12; g.lineJoin = "round"; g.beginPath(); g.moveTo(40, 160); g.lineTo(190, 30); g.lineTo(990, 30); g.lineTo(990, 290); g.lineTo(190, 290); g.closePath(); g.stroke();
    g.save();
    g.beginPath(); g.moveTo(58, 160); g.lineTo(196, 42); g.lineTo(978, 42); g.lineTo(978, 278); g.lineTo(196, 278); g.closePath(); g.clip();
    g.fillStyle = WHITE; g.strokeStyle = WHITE; g.font = `190px ${font}`; g.textAlign = "center"; g.textBaseline = "middle";
    for (let k = -1; k <= 1; k++) {
      const x = 590 - (scroll % LAP) + k * LAP;
      fitText(g, "Playground", x, 172, 720);
      chevrons(g, x + 410, 162, 120, 3);
    }
    g.restore();
    playFace.needsUpdate = true;
  };
  drawPlay(0);
  const play = sign(arrow, 0.35, BLUE_SIGN, playFace, tints.play);
  // A little further out than the signs above and below it, the way real ones are bolted on, so no two ever share a depth.
  play.position.set(-3.9, 10.4, FRONT + 0.14); play.rotation.z = 0.04;
  groups.play.add(play);
  // Luffy, leaping off the point of the arrow.
  play.add(pressOn(art["luffy-jump"], tints.play, { x: -3.05, y: 1.12, wide: 2.25, turn: 0.1 }, signSurface(arrow, 0.35)));

  // The work, on an amber sign, with a plate under it that says so.
  const hex = Array.from({ length: 6 }, (_, i) => [Math.cos((i / 6) * Math.PI * 2 + Math.PI / 6) * 3.1, Math.sin((i / 6) * Math.PI * 2 + Math.PI / 6) * 3.1] as const);
  // Pointed at, the builder builds. The face is studded like a plate, a shade darker, inside a thick black border.
  const workFace = signFace(512, 512, AMBER, () => undefined);
  // The face's picture is stretched over the sign's outline, which is taller than it is wide, so it is drawn in the sign's
  // own units, y down, through the same stretch: then the border runs evenly round the edge and nothing comes out squashed.
  const outlineOf = (inset: number, round: number) => rounded(inset ? grown(hex, -inset) : hex, round).getPoints(10);
  const box = outlineOf(0, 0.4).reduce((b, p) => ({ x0: Math.min(b.x0, p.x), x1: Math.max(b.x1, p.x), y0: Math.min(b.y0, p.y), y1: Math.max(b.y1, p.y) }), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity });
  const border = outlineOf(0.42, 0.28);
  const build = makeBuilder();
  const drawWork = (time?: number) => {
    const g = workFace.image.getContext("2d") as CanvasRenderingContext2D;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = AMBER; g.fillRect(0, 0, 512, 512);
    g.setTransform(512 / (box.x1 - box.x0), 0, 0, 512 / (box.y1 - box.y0), (-box.x0 * 512) / (box.x1 - box.x0), (box.y1 * 512) / (box.y1 - box.y0));
    const trace = () => { g.beginPath(); border.forEach((p, i) => (i ? g.lineTo(p.x, -p.y) : g.moveTo(p.x, -p.y))); g.closePath(); };
    // Studs inside the border, a shade darker, each with a little shine on its top edge, the way a plate looks.
    g.save(); trace(); g.clip();
    for (let row = -6; row <= 6; row++) for (let col = -5; col <= 5; col++) {
      const x = col * 0.6 + (row % 2 ? 0.3 : 0), y = row * 0.52;
      g.fillStyle = "rgb(150 80 0 / .16)"; g.beginPath(); g.arc(x, y + 0.03, 0.17, 0, Math.PI * 2); g.fill();
      g.strokeStyle = "rgb(255 236 180 / .5)"; g.lineWidth = 0.04; g.beginPath(); g.arc(x, y - 0.01, 0.15, Math.PI * 1.1, Math.PI * 1.9); g.stroke();
    }
    g.restore();
    g.strokeStyle = INK; g.lineWidth = 0.17; g.lineJoin = "round"; trace(); g.stroke();
    // The builder, standing on the bottom of the sign, the tower in front of them and the heap behind.
    g.save(); g.translate(0.06, 1.8); g.scale(2.95, 2.95); build(g, time ?? null); g.restore();
    g.setTransform(1, 0, 0, 1, 0, 0);
    workFace.needsUpdate = true;
  };
  drawWork();
  const work = sign(hex, 0.4, AMBER, workFace, tints.work);
  work.position.set(0.1, 4.6, FRONT);
  // The plate under it says what the sign does. Pointed at, the words run along it like a ticker, the way the arrow's word
  // does, a little brick between one go and the next; let go of, they run on to the end of the lap and stop where they
  // belong. The gap is wide enough that, standing still, no brick shows.
  const plateFace = paint(1024, 160, () => undefined), plateLap = (() => {
    const g = plateFace.image.getContext("2d") as CanvasRenderingContext2D;
    g.font = `118px ${font}`;
    return Math.max(Math.ceil(g.measureText("See the work").width) + 360, 1110);
  })();
  const drawPlate = (scroll: number) => {
    const g = plateFace.image.getContext("2d") as CanvasRenderingContext2D;
    g.fillStyle = WHITE; g.fillRect(0, 0, 1024, 160);
    g.fillStyle = INK; g.font = `118px ${font}`; g.textAlign = "center"; g.textBaseline = "middle";
    for (let k = -1; k <= 1; k++) {
      const x = 512 - (scroll % plateLap) + k * plateLap, brick = x + plateLap / 2;
      fitText(g, "See the work", x, 88, 940);
      g.beginPath(); g.roundRect(brick - 34, 72, 68, 38, 6); g.fill();
      for (const s of [-16, 16]) { g.beginPath(); g.roundRect(brick + s - 9, 62, 18, 12, 3); g.fill(); }
    }
    plateFace.needsUpdate = true;
  };
  drawPlate(0);
  const plate = new Group(), plateBody = new Mesh(softBox(7.9, 1.16, 0.95, 0.06), plastic(WHITE, tints.work)), plateText = new Mesh(new PlaneGeometry(7.7, 1.02), plastic(WHITE, tints.work, { map: plateFace }));
  plateText.position.z = 0.475 + 0.022;
  plate.add(plateBody, plateText);
  for (let i = 0; i < 8; i++) { const stud = new Mesh(studGeometry(true), plastic(WHITE, tints.work)); stud.position.set(i - 3.5, 0.58, 0); plate.add(stud); }
  plate.position.set(0.1, 0.8, ROUND + 0.5);
  groups.work.add(work, plate);
  // A licence plate from Leonida, the state GTA VI is set in, that says his name.
  // Straddling the top right edge, so it steps down onto the rim and folds over.
  work.add(pressOn(art.leonida, tints.work, { x: 1.42, y: 2.36, wide: 2.3, turn: -0.52 }, signSurface(hex, 0.4)));  // The traffic light: his time, his weather, and a light that says hi.
  const housing = new Group(), black = plastic(HOUSING, tints.hi);
  for (let i = 0; i < 3; i++) {
    const brick = new Mesh(softBox(2.36, 2.36, 2.2, 0.08), black);
    brick.position.y = i * 2.4;
    housing.add(brick);
    const visor = new Mesh(new CylinderGeometry(1.12, 1.12, 0.7, 28, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2), plastic(WHITE, tints.hi, { side: 2 }));
    visor.position.set(0, i * 2.4, 1.38);
    // Too thin to outline cleanly, so the instructions leave it out.
    visor.layers.set(1);
    housing.add(visor);
  }
  for (const [x, z] of [[-0.6, -0.55], [0.6, -0.55], [-0.6, 0.55], [0.6, 0.55]] as const) { const stud = new Mesh(studGeometry(true), black); stud.position.set(x, 2 * 2.4 + 1.18, z); housing.add(stud); }
  const timeFace = paint(256, 256, (g) => { g.fillStyle = "#0c0e11"; g.fillRect(0, 0, 256, 256); });
  // The time, with its colon blinking every half second, like a real clock's. Hours and minutes are drawn either side of
  // where the colon goes, so nothing moves when it isn't there.
  const drawTime = (colon: boolean) => {
    const g = timeFace.image.getContext("2d") as CanvasRenderingContext2D, [hours, minutes] = TIME.format(new Date()).split(":");
    g.fillStyle = "#0c0e11"; g.fillRect(0, 0, 256, 256); g.fillStyle = "#ffb347"; g.font = `84px ${font}`; g.textBaseline = "middle";
    g.textAlign = "right"; g.fillText(hours ?? "", 116, 134);
    g.textAlign = "left"; g.fillText(minutes ?? "", 140, 134);
    if (colon) { g.textAlign = "center"; g.fillText(":", 128, 130); }
    timeFace.needsUpdate = true;
  };
  drawTime(true);
  const skyFace = paint(256, 256, (g) => { g.fillStyle = "#0c0e11"; g.fillRect(0, 0, 256, 256); weather(g, season(), 124, 124, 13); });
  // The green light is a little LED sign that says hi. Its dots step along a whole column at a time, the way a real one
  // does, so the words never slide between pixels and shimmer. The label font is made of squares, one pixel each at this
  // size, so the words come out as dots exactly.
  const led = (() => {
    const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true })!, size = "18.6667px", text = "SAY HI";
    // An arrow after the words, drawn dot by dot: a shaft, and a head two dots either side of it.
    const ARROW = ["....#...", "....##..", "########", "....##..", "....#..."];
    g.font = `${size} ${font}`;
    const words = Math.ceil(g.measureText(text).width), width = words + 3 + ARROW[0]!.length + 7, height = 20;
    c.width = width; c.height = height;
    g.font = `${size} ${font}`; g.fillStyle = "#fff"; g.textBaseline = "alphabetic"; g.fillText(text, 0, 14);
    const rowsOf = () => { const d = g.getImageData(0, 0, width, height).data; let top = height, bottom = 0; for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (d[(y * width + x) * 4 + 3]! > 110) { top = Math.min(top, y); bottom = Math.max(bottom, y); } return { top, bottom }; };
    const letters = rowsOf(), middle = Math.round((letters.top + letters.bottom) / 2);
    ARROW.forEach((row, y) => [...row].forEach((dot, x) => { if (dot === "#") g.fillRect(words + 3 + x, middle - 2 + y, 1, 1); }));
    const data = g.getImageData(0, 0, width, height).data, on = (x: number, y: number) => data[(y * width + x) * 4 + 3]! > 110;
    const { top, bottom } = rowsOf();
    return { width, top, rows: Math.max(1, bottom - top + 1), on };
  })();
  const hiFace = paint(256, 256, () => undefined);
  /** Columns across, how many a second it steps, and how far along it is. */
  const LED = { across: 27, rate: 15 };
  // Pointed at, it stops scrolling and waves: an open hand, in dots, that pops up from the bottom of the light, rocks from
  // the wrist three times and rests a moment, with marks flicking out beside the fingers at the ends of each swing. Each dot
  // is lit as much as the hand covers it, so the hand turns smoothly rather than jumping a dot at a time.
  // Rows of dots: enough for the hand to fill the light; and how much bigger than its drawing the hand is shown.
  const ROWS = Math.max(led.rows + 2, 18), BIG = 1.35;
  // The hand in dots, the wrist at 0, 0 and up negative: capsules from a to b, r wide, and the palm, a rounded box.
  const FINGERS: [Point, Point, number][] = [
    [[-1.85, -4.6], [-1.95, -7.6], 0.5], [[-0.62, -4.8], [-0.66, -8.5], 0.5], [[0.62, -4.8], [0.66, -8.2], 0.5], [[1.85, -4.6], [1.95, -7.2], 0.48],
    [[-2.3, -2.1], [-3.9, -4.1], 0.55], [[0, 0.4], [0, -1.6], 1.5],
  ];
  const inHand = (x: number, y: number) => {
    if (Math.abs(x) <= 2.6 && y <= -0.9 && y >= -5.2 && !(Math.abs(x) > 1.8 && (y > -1.7 || y < -4.4) && Math.hypot(Math.abs(x) - 1.8, y > -1.7 ? y + 1.7 : y + 4.4) > 0.8)) return true;
    return FINGERS.some(([a, b, r]) => { const dx = b[0] - a[0], dy = b[1] - a[1], k = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)); return Math.hypot(x - a[0] - dx * k, y - a[1] - dy * k) <= r; });
  };
  /** How the hand is at `t` seconds into waving: how far it has popped up, 0 to 1, and how far it leans, in radians, right positive. */
  const WAVING = { cycle: 1.4, rocking: 0.96, swing: 0.32, lean: 0.42 };
  const handAt = (t: number) => {
    const up = overshoot(clamp(t / 0.22)), into = t % WAVING.cycle;
    const lean = into < WAVING.rocking ? WAVING.lean * Math.sin((into / WAVING.swing) * Math.PI * 2) * clamp(t / 0.12) : 0;
    return { up, lean };
  };
  let column = 0, stepped = 0, waved = 0;
  const drawHi = (waving: boolean) => {
    const g = hiFace.image.getContext("2d") as CanvasRenderingContext2D, pitch = 256 / (LED.across + 1), y0 = 128 - ((ROWS - 1) * pitch) / 2;
    const { up, lean } = handAt(waved), wrist: Point = [0, (ROWS - 1) / 2 - 1.2 + (1 - up) * 12], cos = Math.cos(-lean), sin = Math.sin(-lean);
    // Marks beside the fingertips, on the side the hand leans to, while it is near the end of a swing.
    const flick = waving ? clamp((Math.abs(lean) / WAVING.lean - 0.6) / 0.3) : 0, side = Math.sign(lean);
    const inFlick = (x: number, y: number) => {
      if (!flick) return false;
      const dx = x - wrist[0], dy = y - wrist[1], r = Math.hypot(dx, dy), at = Math.atan2(dx, -dy) * side;
      return Math.abs(r - 10.3 * BIG) < 0.5 && at > Math.abs(lean) + 0.2 && at < Math.abs(lean) + 0.2 + 0.3 * flick;
    };
    g.fillStyle = "#0c0e11"; g.fillRect(0, 0, 256, 256);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < LED.across; c++) {
      let lit = 0;
      if (waving) {
        // How much of this dot the hand covers, from nine points across it, each turned back about the wrist.
        const cx = c - (LED.across - 1) / 2, cy = r - (ROWS - 1) / 2;
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
          const px = cx + (i - 1) / 3, py = cy + (j - 1) / 3, dx = px - wrist[0], dy = py - wrist[1];
          if (inHand((dx * cos - dy * sin) / BIG, (dx * sin + dy * cos) / BIG) || inFlick(px, py)) lit += 1 / 9;
        }
      } else { const x = (column + c) % led.width, y = led.top - 1 - Math.floor((ROWS - led.rows - 2) / 2) + r; lit = y >= led.top && y < led.top + led.rows && led.on(x, y) ? 1 : 0; }
      g.fillStyle = lit ? `rgb(${mix(22, 156, lit)} ${mix(36, 255, lit)} ${mix(15, 87, lit)})` : "#16240f";
      g.beginPath(); g.arc(pitch * (c + 1), y0 + r * pitch, pitch * mix(0.34, 0.42, lit), 0, Math.PI * 2); g.fill();
    }
    hiFace.needsUpdate = true;
  };
  let wasWaving = false;
  const stepHi = (seconds: number, waving: boolean) => {
    if (waving !== wasWaving) { wasWaving = waving; waved = 0; drawHi(waving); }
    if (waving) { waved += seconds; drawHi(true); return; }
    stepped += seconds;
    if (stepped < 1 / LED.rate) return;
    stepped %= 1 / LED.rate;
    column = (column + 1) % led.width;
    drawHi(false);
  };
  drawHi(false);
  [timeFace, skyFace, hiFace].forEach((picture, i) => { const light = lamp(picture, tints.hi); light.position.set(0, (2 - i) * 2.4, 1.12); housing.add(light); });
  housing.position.set(5.3, 6.9, 0.7);
  // Miles's spider on the side of the traffic light, the side you see.
  const side: Point[] = [[-1.1, -1.15], [1.1, -1.15], [1.1, 5.95], [-1.1, 5.95]];
  const spider = pressOn(art["miles-logo"], tints.hi, { x: -0.05, y: 2.55, wide: 1.5, turn: -0.18 }, { inner: side, outer: side, top: 0, ledge: 0, side: 0.05 });
  spider.position.x = 1.19; spider.rotation.y = Math.PI / 2;
  housing.add(spider);
  const arm = new Mesh(new CylinderGeometry(0.16, 0.16, 4.4, 12).rotateZ(Math.PI / 2), plastic(CLIP, tints.hi));
  arm.position.set(2.6, 9.8, 0.75);
  groups.hi.add(housing, arm, cable(tints.hi));

  // On the back, for whoever turns it round: a second arrow, pointing the other way, the way a real signpost has them both
  // ways, in the green of a British road sign, white rim and white letters like the arrow on the front, that goes to the
  // about page. It hangs off the same clip as the front arrow, by a bar out of the back, its root in the pole; a little
  // smaller, so from the front, even from the right, the front arrow hides it. Pointed at, its word runs the way it points.
  const drawn = drawnStickers(fun);
  const backArrow = arrow.map(([x, y]) => [-x * 0.92, y * 0.92] as const), ABOUT_LAP = 1150;
  const aboutFace = signFace(1024, 320, GREEN_SIGN, () => undefined);
  const drawAbout = (scroll: number) => {
    const g = aboutFace.image.getContext("2d") as CanvasRenderingContext2D, m = (x: number) => 1024 - x;
    g.fillStyle = GREEN_SIGN; g.fillRect(0, 0, 1024, 320);
    g.strokeStyle = WHITE; g.lineWidth = 12; g.lineJoin = "round"; g.beginPath(); g.moveTo(m(40), 160); g.lineTo(m(190), 30); g.lineTo(m(990), 30); g.lineTo(m(990), 290); g.lineTo(m(190), 290); g.closePath(); g.stroke();
    g.save();
    g.beginPath(); g.moveTo(m(58), 160); g.lineTo(m(196), 42); g.lineTo(m(978), 42); g.lineTo(m(978), 278); g.lineTo(m(196), 278); g.closePath(); g.clip();
    g.fillStyle = WHITE; g.strokeStyle = WHITE; g.font = `190px ${font}`; g.textAlign = "center"; g.textBaseline = "middle";
    for (let k = -1; k <= 1; k++) {
      const x = m(590) + (scroll % ABOUT_LAP) - k * ABOUT_LAP;
      fitText(g, "About me", x, 172, 680);
      // Its chevrons trail the word and point the way it points.
      g.save(); g.translate(x - 410, 162); g.scale(-1, 1); chevrons(g, 0, 0, 120, 3); g.restore();
    }
    g.restore();
    aboutFace.needsUpdate = true;
  };
  drawAbout(0);
  const about = sign(backArrow, 0.32, GREEN_SIGN, aboutFace, tints.about);
  about.position.set(-0.3 - 4.8 * 0.92, 10.4, -(FRONT + 0.14)); about.rotation.set(0, Math.PI, -0.04);
  const bracket = new Mesh(new CylinderGeometry(0.12, 0.12, 0.62, 10).rotateX(Math.PI / 2), plastic(CLIP, tints.about));
  bracket.position.set(0, 10.4, -(ROUND + 0.31));
  groups.about.add(about, bracket);
  // Stickers on the backs too. A sign's back is the white plate behind it, flat edge to edge, its outline seen from behind;
  // a sticker there is put on in a holder turned round to face the back.
  const backOf = (points: readonly (readonly [number, number])[], round: number, top: number): Surface => {
    const flipped = points.map(([x, y]) => [-x, y] as const), plate = rounded(grown(flipped, 0.39), round + 0.32).getPoints(10).map((p) => [p.x, p.y] as Point);
    return { inner: plate, outer: plate, top, ledge: top, side: THICK + 0.12 };
  };
  const stickBehind = (on: Group, muted: Tint, points: readonly (readonly [number, number])[], round: number, list: [Art, number, number, number, number][], top = THICK / 2 + 0.145) => {
    const behind = new Group(), surface = backOf(points, round, top);
    behind.rotation.y = Math.PI;
    list.forEach(([pic, x, y, wide, turn], i) => { const s = pressOn(pic, muted, { x, y, wide, turn }, surface); s.position.z = i * 0.004; behind.add(s); });
    on.add(behind);
  };
  // Each picture is used once on the whole sign; the backs get the drawn ones, and squeezed in among them, wherever one
  // would fit, a few small ones from his anime, any way up.
  type Stuck = [Art, number, number, number, number];
  const had = (list: (readonly [Art | undefined, number, number, number, number])[]) => list.filter((s): s is Stuck => !!s[0]);
  stickBehind(work, tints.work, hex, 0.4, had([
    [drawn.hat, -1.3, 1.25, 2, -0.2], [drawn.bus, 1.35, 1.15, 1.8, 0.22], [drawn.vice, -1.1, -1.25, 2, 0.12], [drawn.pow, 1.3, -1.2, 1.8, -0.3], [drawn.ten, 0.1, 0.05, 1.5, 0.08],
    [tiny.gon, -1.7, 0.1, 0.9, 0.24], [tiny.nezuko, 1.85, -0.05, 1, -0.2],
  ]));
  // The mirror's back, a white disc a little deeper than the signs', the pole up its middle, so the stickers keep to its sides.
  const disc = Array.from({ length: 96 }, (_, i) => [Math.cos((i / 96) * Math.PI * 2) * (MIRROR.radius + MIRROR.rim + 0.05), Math.sin((i / 96) * Math.PI * 2) * (MIRROR.radius + MIRROR.rim + 0.05)] as Point);
  const discBack = new Group(), discSurface: Surface = { inner: disc, outer: disc, top: THICK / 2 + 0.16, ledge: THICK / 2 + 0.16, side: THICK + 0.12 };
  discBack.rotation.y = Math.PI;
  had([
    [drawn.hi, -2, 1.25, 1.8, 0.16], [drawn.smiley, 2.05, 1.3, 1.3, -0.18], [drawn.code, -2.1, -1.3, 1.4, -0.22], [drawn.heart, 2.1, -1.1, 1.1, 0.25], [drawn.agents, 0.15, -2.6, 1.8, 0.06],
    [tiny.kurama, -2.8, 0, 1.15, -0.22], [tiny.yuta, 2.9, 0.15, 0.8, 0.14], [tiny.megumin, -1.2, 2.5, 1.05, 0.27], [tiny.killua, 1.55, 2.3, 1.2, -0.17],
  ])
    .forEach(([pic, x, y, wide, turn], i) => { const s = pressOn(pic, tints.me, { x, y, wide, turn }, discSurface); s.position.z = i * 0.004; discBack.add(s); });
  top.add(discBack);
  // And on the green arrow's face, a couple of its own.
  had([[drawn.pad, -2.9, 0.7, 1.4, -0.35], [drawn.robot, -0.6, 1.05, 1, 0.16], [tiny.aqua, 2.35, 0.95, 1.05, -0.2], [tiny.l, 1.05, -1.02, 0.85, 0.13]])
    .forEach(([pic, x, y, wide, turn], i) => { const s = pressOn(pic, tints.about, { x, y, wide, turn }, signSurface(backArrow, 0.32)); s.position.z = i * 0.004; about.add(s); });

  // Every mesh knows which sign it belongs to, for pointing.
  const pickable: Object3D[] = [];
  (Object.keys(groups) as (SignId | "pole")[]).forEach((id) => groups[id].traverse((o) => {
    o.userData.sign = id;
    if (!(o instanceof Mesh)) return;
    // Flat see-through things, the stickers and his figure's picture, cast no shadow of their own.
    o.castShadow = !([] as Material[]).concat(o.material).some((m) => m.transparent);
    if (id !== "pole") pickable.push(o);
  }));

  // It puts itself together: the pole first, from the bottom, then the signs, each dropped on and pressed home.
  // The stickers go on last, slapped on once there is a pole to put them on.
  type Drop = { what: Object3D; home: number; delay: number; how: "fall" | "stick" };
  const drops: Drop[] = [], bricks = groups.pole.children.filter((p) => !p.userData.clip && !p.userData.stuck), built = bricks.length * 0.018 + 0.3;
  bricks.forEach((part, i) => drops.push({ what: part, home: part.position.y, delay: i * 0.018, how: "fall" }));
  groups.pole.children.filter((p) => p.userData.clip).forEach((part) => drops.push({ what: part, home: 0, delay: built, how: "fall" }));
  [groups.me, groups.play, groups.work, groups.hi].forEach((g, i) => drops.push({ what: g, home: 0, delay: built + 0.05 + i * 0.12, how: "fall" }));
  groups.pole.children.filter((p) => p.userData.stuck).forEach((part, i) => drops.push({ what: part, home: part.position.y, delay: built + 0.7 + i * 0.09, how: "stick" }));
  // The instructions build it instead, when they are shown.
  if (still || intro || arrive) drops.length = 0;
  for (const d of drops) if (d.how === "fall") d.what.position.y = d.home + 14; else d.what.scale.y = 0.001;

  /**
   * The building instructions. First the whole sign is drawn, outlines on white paper, turning in from the side. Then it is
   * built a step at a time: a box round the part with the step's number and its pieces, and the part painted in. Then it
   * spins round on its foot and moves over into its half of the page, the baseplate spreads out under it, and the words come.
   */
  /** `slap`: stuck on one after another, the way stickers go on, rather than painted in. */
  type Step = { tint: Tint; parts: Object3D[]; label: string; up: boolean; slap: boolean; at: number; box: HTMLElement | null };
  const poleParts = groups.pole.children.filter((p) => !p.userData.stuck), stuck = groups.pole.children.filter((p) => p.userData.stuck);
  const steps: Step[] = !intro ? [] : [
    { tint: tints.pole, parts: poleParts, label: `${poleParts.filter((p) => !p.userData.clip).length - 2}× round brick 2×2`, up: true },
    { tint: tints.me, parts: [groups.me], label: "1× round mirror", up: false },
    { tint: tints.play, parts: [groups.play], label: "1× sign, arrow", up: false },
    { tint: tints.about, parts: [groups.about], label: "1× sign, arrow, green", up: false },
    { tint: tints.hi, parts: [groups.hi], label: "3× brick 2×2, 3× light", up: false },
    { tint: tints.work, parts: [groups.work], label: "1× sign, hexagon, 1× brick 1×8", up: false },
    { tint: tints.stickers, parts: stuck, label: `${stuck.length}× sticker`, up: true, slap: true },
  ].map((s, i) => ({ slap: false, ...s, at: PLAN.draw + i * PLAN.every, box: null }));
  let phase: "draw" | "settle" | "done" = intro ? "draw" : "done", began = -1, settled = 0;
  if (intro) {
    for (const s of steps) {
      if (s.slap) for (const p of s.parts) p.scale.y = 0.001;
      else s.tint.wipe.value.copy(UNBUILT);
      const box = document.createElement("div"), number = document.createElement("b"), label = document.createElement("span");
      box.className = intro.look.box; number.className = intro.look.number; label.className = intro.look.label;
      number.textContent = String(steps.indexOf(s) + 1); label.textContent = s.label;
      // The tall ones run past the top of the screen, so their number goes down by their foot, clear of the others.
      if (s.up) Object.assign(number.style, { top: "auto", bottom: "24px" });
      box.append(number, label);
      box.style.opacity = "0";
      intro.layer.append(box);
      s.box = box;
    }
    lines.amount = 0;
  }
  const area = new Box3(), corner = new Vector3();
  /** Where some parts are on the canvas, in CSS pixels. */
  function onScreen(parts: readonly Object3D[]) {
    area.makeEmpty();
    for (const p of parts) area.expandByObject(p);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (let i = 0; i < 8; i++) {
      corner.set(i & 1 ? area.max.x : area.min.x, i & 2 ? area.max.y : area.min.y, i & 4 ? area.max.z : area.min.z).project(camera);
      const x = (corner.x * 0.5 + 0.5) * w, y = (-corner.y * 0.5 + 0.5) * h;
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    return { left, top, right, bottom };
  }
  function settle() {
    if (phase !== "draw" || !intro) return;
    phase = "settle";
    settled = time;
    for (const s of steps) { s.tint.wipe.value.copy(BUILT); if (s.slap) for (const p of s.parts) p.scale.y = 1; }
    for (const g of ground) g.visible = true;
    intro.stage.dataset.phase = "settle";
    intro.onSettle();
  }
  // Anybody who doesn't want to watch can get on with it.
  const hurry = () => settle();
  if (intro) for (const kind of ["pointerdown", "wheel", "keydown"] as const) addEventListener(kind, hurry, { passive: true });

  let hovered: SignId | null = null, from: SignId | null = null, time = 0, last = performance.now(), frame = 0, running = true;
  /** Where the pointer has the camera looking, eased. How far each moving picture has got. A sign being flown at. */
  const view = new Vector2();
  const moving = { play: 0, about: 0, work: 0, plate: 0, blink: 0, colon: true };
  /** The mirror, poked: it rocks on its mount, each poke the other way, and settles. */
  const rock = { a: 0, v: 0, way: 1 };
  let focus: { from: Vector3; to: Vector3; look: Vector3; aim: Vector3; start: number; done: boolean; resolve(): void } | null = null;
  const aimed = new Vector3();
  /** The sign come back by, and where the camera pulls back from. `looking` is where the camera last looked, placed. */
  let back: { id: SignId; start: number; from: Vector3; look: Vector3; size: Vector3 } | null = arrive && !intro && !still ? { id: arrive, start: -1, from: new Vector3(), look: new Vector3(), size: new Vector3() } : null;
  const looking = new Vector3();
  const pointer = new Vector2(10, 10), aim = new Vector2(), ray = new Raycaster();
  const lift: Record<SignId, number> = { me: 0, play: 0, work: 0, hi: 0, about: 0 };

  const lens = Math.tan((camera.fov * Math.PI) / 360);
  /** How far back to stand for the whole thing to fit, foot to top, in a view this wide for its height. */
  const placedFar = (aspect: number) => Math.max(FIT.placed.tall / 2 / lens, FIT.placed.wide / 2 / lens / aspect);
  /**
   * Stands the camera `far` back, turned `round` to the right and `up` above, with the middle of the view `middle` pixels
   * from the canvas's left edge. Off the middle, it draws a part of a wider view, so the sign looks exactly as it does once
   * it has its own half of the page.
   */
  function place(middle: number, far: number, round: number, up: number, raise = 0) {
    const w = canvas.clientWidth, h = canvas.clientHeight, half = Math.max(middle, w - middle);
    camera.aspect = (2 * half) / h;
    camera.setViewOffset(2 * half, h, half - middle, 0, w, h);
    const centre = { x: -1, y: (FLOOR + TOP) / 2 + raise };
    looking.set(centre.x, centre.y - 0.6, 0);
    camera.position.set(centre.x + Math.sin(round) * Math.cos(up) * far, centre.y + Math.sin(up) * far, Math.cos(round) * Math.cos(up) * far);
    camera.lookAt(centre.x, centre.y - 0.6, 0);
    camera.updateProjectionMatrix();
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    renderer.setSize(w, h, false);
    lines.setSize(w, h);
    // Seen from a little above and to the right, so the baseplate runs away behind it.
    if (phase === "done") place(w / 2, placedFar(w / h), PLACED.round, PLACED.up, PLACED.raise);
  }
  const watch = new ResizeObserver(resize);
  watch.observe(canvas);
  resize();

  function pick(): SignId | null {
    ray.setFromCamera(pointer, camera);
    const hit = ray.intersectObjects(pickable, false)[0];
    return (hit?.object.userData.sign as SignId | undefined) ?? null;
  }
  const move = (e: PointerEvent) => {
    if (phase !== "done") return;
    const r = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    aim.set(((e.clientX / innerWidth) - 0.5) * 2, ((e.clientY / innerHeight) - 0.5) * 2);
    const next = pick();
    // The site's own pixel hand, the same as on any link.
    if (next !== hovered) { hovered = next; if (next) canvas.dataset.cursor = "press"; else delete canvas.dataset.cursor; }
    onHover(hovered, e.clientX, e.clientY);
  };
  const leave = () => { hovered = null; delete canvas.dataset.cursor; onHover(null, 0, 0); };
  const click = () => {
    if (hovered === "me") { rock.v += 3.6 * rock.way; rock.way = -rock.way; }
    if (hovered) onPick(hovered);
  };
  canvas.addEventListener("pointermove", move); canvas.addEventListener("pointerleave", leave); canvas.addEventListener("click", click);
  const look = (e: PointerEvent) => aim.set(((e.clientX / innerWidth) - 0.5) * 2, ((e.clientY / innerHeight) - 0.5) * 2);
  addEventListener("pointermove", look);
  // Scrolling turns the sign round on its pole: a notch of a mouse wheel a little under a sixth of a turn, a trackpad in
  // proportion. Only once it is standing; before that, scrolling hurries the instructions along instead.
  const spin = { at: 0, to: 0, idle: 99 };
  const turnRound = (e: WheelEvent) => {
    if (phase !== "done" || focus) return;
    const by = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
    spin.to += by * SPIN.perPixel; spin.idle = 0;
  };
  addEventListener("wheel", turnRound, { passive: true });

  // Only while anybody can see it.
  // The clip only plays while the sign can be seen.
  const seen = new IntersectionObserver(([entry]) => {
    running = !!entry?.isIntersecting; last = performance.now();
    if (running && !still) void video.play().catch(() => undefined); else video.pause();
  });
  seen.observe(canvas);

  function tick(now: number) {
    if (!running || document.hidden) { frame = requestAnimationFrame(tick); return; }
    frame = requestAnimationFrame(tick);
    const seconds = Math.min(0.05, (now - last) / 1000);
    last = now; time += seconds;
    const active = hovered ?? from;
    // Down they come, a little past where they belong, and back. Stickers swell on, a touch too big, and settle.
    for (const d of drops) {
      if (d.how === "stick") { const t = Math.min(1, Math.max(0, (time - d.delay) / 0.32)); d.what.scale.y = Math.max(0.001, 1 + Math.sin(t * Math.PI) * 0.3 * (1 - t) - (1 - t) ** 3); continue; }
      const t = Math.min(1, Math.max(0, (time - d.delay) / 0.5)), k = 1 - t, back = 1 - k * k * k * (1 + 2.4 * t);
      d.what.position.y = d.home + 14 * (1 - back);
    }
    if (drops.length && time > 3.2) drops.length = 0;
    // Pointed at, everything else goes grey, nearly at once: most of the way in a frame, all of it in about 130ms.
    for (const id of Object.keys(lift) as SignId[]) {
      const grey = tints[id].muted;
      grey.value += ((active && active !== id ? 1 : 0) - grey.value) * (1 - Math.exp(-GREY * seconds));
    }
    tints.pole.muted.value += ((active ? 1 : 0) - tints.pole.muted.value) * (1 - Math.exp(-GREY * seconds));
    if (phase === "done") { if (focus) closeIn(); else follow(seconds); } else instructions();
    alive(seconds, phase === "done" ? active : null);
    // The mirror rocking on its mount after a poke: a spring, a little underdamped, so it swings back once and settles.
    if (still) rock.a = rock.v = 0;
    if (rock.a || rock.v) {
      for (let i = 0; i < 4; i++) { rock.v += (-130 * rock.a - 5.5 * rock.v) * (seconds / 4); rock.a += rock.v * (seconds / 4); }
      if (Math.abs(rock.a) < 1e-4 && Math.abs(rock.v) < 1e-3) rock.a = rock.v = 0;
      top.rotation.z = rock.a;
    }
    renderer.render(scene, camera);
    lines.draw(scene, camera);
    // Said once it has a picture: coming back from another page it is let appear softly from then, not all at once.
    if (!("ready" in canvas.dataset)) canvas.dataset.ready = "";
  }

  /** The camera drifts round the sign towards wherever the pointer is on the page, a little across and a little up. */
  function follow(seconds: number) {
    const ease = 1 - Math.exp(-4 * seconds), w = canvas.clientWidth, h = canvas.clientHeight;
    view.x += (aim.x - view.x) * ease; view.y += (aim.y - view.y) * ease;
    // Turned by scrolling, it follows smoothly; left alone a moment, it comes back round to face the front, the shorter way.
    // Not while a sign is pointed at or chosen from the keyboard, though: it stays turned, so the sign doesn't move off.
    spin.idle = hovered || from ? Math.min(spin.idle, 0) : spin.idle + seconds;
    if (spin.idle > SPIN.wait) spin.to = Math.round(spin.to / (Math.PI * 2)) * Math.PI * 2;
    spin.at = still ? spin.to : spin.at + (spin.to - spin.at) * (1 - Math.exp(-(spin.idle > SPIN.wait ? SPIN.back : SPIN.follow) * seconds));
    rig.rotation.y = -0.12 + spin.at;    place(w / 2, placedFar(w / h), PLACED.round + (still ? 0 : view.x * 0.13), PLACED.up - (still ? 0 : view.y * 0.05), PLACED.raise);
    // Come back by a sign, the camera starts up against it and pulls back to here, slowing as it arrives.
    if (back) {
      if (back.start < 0) {
        back.start = time;
        area.makeEmpty().expandByObject(groups[back.id]);
        area.getCenter(back.look); area.getSize(back.size);
        back.from.copy(camera.position).sub(back.look).normalize().multiplyScalar((Math.max(back.size.x, back.size.y) * 0.62) / lens).add(back.look);
      }
      const k = clamp((time - back.start) / BACK), e = 1 - (1 - k) ** 4;
      camera.position.lerpVectors(back.from, camera.position.clone(), e);
      camera.lookAt(back.look.clone().lerp(looking, e));
      if (k >= 1) back = null;
    }
  }

  /** Everything on the sign that moves: the arrow's word running, the worker walking, the light waving, the clock's colon. */
  /**
   * Tells the page where a sign is, for whatever pops up beside it: as --sign-left, --sign-top and so on for the one being
   * pointed at, and under its own name as well (--hi-right, --play-left and so on). What belongs to one sign holds on to
   * that sign's own place, so that pointing at another while it is still closing doesn't send it over there.
   */
  function mark(id: SignId) {
    const r = onScreen([groups[id]]);
    for (const [side, at] of [["left", r.left], ["right", r.right], ["top", r.top], ["bottom", r.bottom]] as const) {
      stage?.style.setProperty(`--sign-${side}`, `${Math.round(at)}px`); stage?.style.setProperty(`--${id}-${side}`, `${Math.round(at)}px`);
    }
  }
  function alive(seconds: number, active: SignId | null) {
    // Where the sign being pointed at is: kept up even with less motion, or the cards would have nowhere to go.
    if (active && active !== "me") mark(active);
    // The clock keeps time either way; with less motion its colon just stays lit instead of blinking.
    if ((moving.blink += seconds) >= 0.5) { moving.blink = 0; moving.colon = still || !moving.colon; drawTime(moving.colon); }
    if (still) return;
    if (active === "play") drawPlay(moving.play += seconds * 330);
    else if (moving.play) {
      // Let go of, it runs on to the end of the lap, so the word stops back where it belongs.
      const left = LAP - (moving.play % LAP);
      moving.play = left <= seconds * 460 ? 0 : moving.play + seconds * 460;
      drawPlay(moving.play);
    }
    // The green arrow on the back, the same, its word running the way it points.
    if (active === "about") drawAbout(moving.about += seconds * 330);
    else if (moving.about) {
      const left = ABOUT_LAP - (moving.about % ABOUT_LAP);
      moving.about = left <= seconds * 460 ? 0 : moving.about + seconds * 460;
      drawAbout(moving.about);
    }
    // A stride and a bit every second, a brisk walk; it starts from where the figure stands still.
    // Pointed at, the builder builds, from the start of a go; let go of, they stand straight away, holding a brick.
    if (active === "work") drawWork(moving.work += seconds);
    else if (moving.work) { moving.work = 0; drawWork(); }
    // The plate's ticker, the same: along while pointed at, round to the end of its lap when let go. And the yellow and
    // black stripes low on the pole slide round with it, the way work-ahead stripes run.
    if (active === "work") post.stripes.offset.x = (post.stripes.offset.x + seconds * 0.22) % 1;
    if (active === "work") drawPlate(moving.plate += seconds * 300);
    else if (moving.plate) {
      const left = plateLap - (moving.plate % plateLap);
      moving.plate = left <= seconds * 460 ? 0 : moving.plate + seconds * 460;
      drawPlate(moving.plate);
    }
    stepHi(seconds, active === "hi");
  }

  /** Flying in at a sign, after it is chosen and before the page goes: faster and faster, until it is right up close. */
  function closeIn() {
    if (!focus) return;
    // In slowly and then fast. Once it is there it doesn't stop dead: it keeps drifting in, a good deal slower, for the
    // moment before the page changes, so the last thing seen is still moving the way it was.
    const k = (time - focus.start) / CLOSE, e = k <= 1 ? Math.max(0, k) ** 3 : Math.min(1.2, 1 + (k - 1) * 0.7);
    camera.position.lerpVectors(focus.from, focus.to, e);
    // It turns to the sign as it goes, from wherever it was looking, not all at once as it sets off.
    camera.lookAt(aimed.lerpVectors(focus.aim, focus.look, smooth(clamp(k * 1.7))));
    if (k >= 1 && !focus.done) { focus.done = true; focus.resolve(); }
  }

  function instructions() {
    if (!intro) return;
    if (began < 0) began = time;
    const w = canvas.clientWidth, h = canvas.clientHeight, ratio = renderer.getPixelRatio(), t = time - began, end = steps.at(-1)!.at + PLAN.step;
    const drawingFar = FIT.drawing / 2 / lens;
    if (phase === "draw") {
      // Drawn, turning round from the side to the front.
      lines.amount = clamp(t / 0.35);
      place(w / 2, drawingFar, -1.25 + (PLACED.round + 1.25) * out(clamp(t / end), 2), 0.1, FIT.raise);
      rig.rotation.y = -0.12;
      for (const s of steps) {
        const k = t - s.at, box = s.box!;
        if (k < 0) continue;
        const r = onScreen(s.parts), pad = 10;
        const left = Math.max(8, r.left - pad), top = Math.max(56, r.top - pad), right = Math.min(w - 8, r.right + pad), bottom = Math.min(h - 40, r.bottom + pad);
        // The box springs open, and goes once the part is built.
        const open = out(clamp(k / 0.18)), gone = clamp((k - PLAN.step + 0.22) / 0.22);
        box.style.opacity = String(open * (1 - gone));
        box.style.transform = `translate(${left}px, ${top}px) scale(${0.94 + 0.06 * open})`;
        box.style.width = `${right - left}px`; box.style.height = `${bottom - top}px`;
        // Stickers go on one after another, each a touch too big at first, then pressed flat.
        if (s.slap) {
          s.parts.forEach((part, i) => { const q = clamp((k - 0.1 - i * 0.08) / 0.26); part.scale.y = Math.max(0.001, 1 + Math.sin(q * Math.PI) * 0.3 * (1 - q) - (1 - q) ** 3); });
          continue;
        }
        // Painted in across the box, or up it for the pole.
        const p = inOut(clamp((k - 0.12) / 0.48));
        if (p >= 1) s.tint.wipe.value.copy(BUILT);
        else if (s.up) s.tint.wipe.value.set(0, 1, (h - bottom + (bottom - top) * p) * ratio);
        else s.tint.wipe.value.set(1, 0, (left + (right - left) * p) * ratio);
      }
      if (t >= end) settle();
      return;
    }
    // Settling: a spin on its foot, in close to where it stands for good, the outlines gone and the baseplate spread out under it.
    const k = clamp((time - settled) / PLAN.settle), e = inOut(k);
    for (const s of steps) if (s.box) s.box.style.opacity = String(Math.max(0, Number(s.box.style.opacity) - 0.12));
    lines.amount = Math.min(lines.amount, 1 - clamp((time - settled) / 0.45));
    floor.value = inOut(clamp((time - settled - 0.25) / 0.85));
    place(w / 2, drawingFar + (placedFar(w / h) - drawingFar) * e, PLACED.round, 0.1 + (PLACED.up - 0.1) * e, FIT.raise + (PLACED.raise - FIT.raise) * e);
    rig.rotation.y = -0.12 + Math.PI * 2 * (1 - out(k, 4));
    if (k >= 1) {
      phase = "done";
      lines.amount = 0;
      for (const s of steps) s.box?.remove();
      for (const kind of ["pointerdown", "wheel", "keydown"] as const) removeEventListener(kind, hurry);
      delete intro.stage.dataset.phase;
      intro.onDone();
      resize();
    }
  }
  // Everything it will draw is got ready first, so the instructions don't stutter on their first frames.
  if (phase === "draw") place(canvas.clientWidth / 2, FIT.drawing / 2 / lens, -1.25, 0.1, FIT.raise);
  await renderer.compileAsync(scene, camera).catch(() => undefined);
  // Come back to by the mirror, the camera starts right up against it, and until the clip has its first picture the
  // mirror is a black disc filling the view, which then snaps to the clip. So it waits for that picture, a moment at
  // most, before it shows itself.
  if (arrive && !still && video.readyState < 2) await new Promise<void>((go) => { video.addEventListener("loadeddata", () => go(), { once: true }); setTimeout(go, 400); });
  lines.amount = 0.001 + Number(!!intro);
  lines.draw(scene, camera);
  lines.amount = 0;
  last = performance.now();
  frame = requestAnimationFrame(tick);

  return {
    /** A sign chosen without the pointer, from the keyboard. The page is told where it is at once, before it next lights up. */
    point(id) {
      from = id;
      // The sign on the back can't be seen from the front: chosen from the keyboard, the post turns round to show it; any
      // other sign chosen, it turns back to face the front.
      if (id) spin.to = Math.round(spin.to / (Math.PI * 2)) * Math.PI * 2 + (id === "about" ? Math.PI : 0);
      if (id && id !== "me") mark(id);
    },
    /** Flies in at a sign until it fills the view; resolves when it is there. With less motion asked for, at once. */
    flyTo(id) {
      if (still || phase !== "done") return Promise.resolve();
      area.makeEmpty().expandByObject(groups[id]);
      // Close enough that the sign fills the view, and no closer.
      const look = area.getCenter(new Vector3()), size = area.getSize(new Vector3()), near = (Math.max(size.x, size.y) * 0.62) / lens;
      const to = camera.position.clone().sub(look).normalize().multiplyScalar(near).add(look);
      // Where it is looking now: the point ahead of it as far off as the sign is.
      const aim = camera.getWorldDirection(new Vector3()).multiplyScalar(camera.position.distanceTo(look)).add(camera.position);
      return new Promise<void>((resolve) => { focus = { from: camera.position.clone(), to, look, aim, start: time, done: false, resolve }; });
    },
    dispose() {
      cancelAnimationFrame(frame); watch.disconnect(); seen.disconnect();
      canvas.removeEventListener("pointermove", move); canvas.removeEventListener("pointerleave", leave); canvas.removeEventListener("click", click); removeEventListener("pointermove", look); removeEventListener("wheel", turnRound);
      for (const kind of ["pointerdown", "wheel", "keydown"] as const) removeEventListener(kind, hurry);
      for (const s of steps) s.box?.remove();
      lines.dispose();
      scene.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); for (const m of ([] as Material[]).concat(o.material)) { (m as MeshStandardMaterial).map?.dispose(); m.dispose(); } } });
      video.pause(); video.removeAttribute("src"); video.load(); screen.dispose();
      // The drawing surface itself is left to go with its canvas: a canvas has only one, and another sign post made on the
      // same canvas (as happens in development, which makes everything twice) would lose it too and draw nothing.
      env.dispose(); renderer.dispose();
    },
  };
}
