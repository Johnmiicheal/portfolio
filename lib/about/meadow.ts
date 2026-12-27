import {
  Color, CylinderGeometry, DirectionalLight, DoubleSide, ExtrudeGeometry, Group, InstancedMesh, type Material, Matrix4, Mesh, MeshPhysicalMaterial, type MeshStandardMaterial,
  NeutralToneMapping, type Object3D, PCFShadowMap, PerspectiveCamera, PlaneGeometry, Quaternion, Raycaster, Scene, Shape, Vector2, Vector3, WebGLRenderer,
} from "three";
import { studGeometry } from "../bricks/shapes";
import { softBox } from "../bricks/soft";
import { studio } from "../bricks/studio";
import { plastic, ROOM, tint } from "../home/signpost";
import { play } from "../sound";

export type Meadow = {
  /** It sinks back under the page; done when it is out of sight. With less motion asked for, at once. */
  leave(): Promise<void>;
  dispose(): void;
};

/**
 * The foot of the about page: a meadow built in bricks. A green baseplate with its back edge curving against the page like
 * a hill, brick trees and bushes framing it either side, flowers all over it, bees and a butterfly about it, rabbits
 * hopping and birds coming down to peck. Click anywhere on it and a flower pops up there with a click; the flowers you
 * plant are still there next time.
 */
const GREEN = "#4bb53b", LEAF = ["#2f8f2f", "#3fa63a", "#5cc24a"], TRUNK = "#6b3f1f", PETALS = ["#ff4b6e", "#ffd21f", "#ffffff", "#ff8ad8", "#8a6bff", "#ff7a2b"];
/**
 * The meadow, an oval plate in studs: half how far across and how far back it goes, and where its middle is. Wider and
 * deeper than the view, so it runs off both sides and the bottom, and only its back edge shows, as the line of the hill.
 */
const PLOT = { wide: 45, deep: 30, middle: -4 };
/** The part of the meadow in view: half its width across the middle, and its back and front. */
const VIEW = { half: 31, back: -30, front: 6 };
/** How much bigger than a real piece the flowers are shown, so they read from where the camera is. */
const BIG = 1.5;
/** Across the meadow, the camera always sees this much, whatever the height of the strip it is drawn in, in degrees. */
const ACROSS = 79;
const SAVED = "meadow";
type Flower = { x: number; z: number; colour: number; at: number };
type Bloom = { g: Group; f: Flower; busy: boolean };
/**
 * The blossom tree a flower grows into: how many times it branches, how long each branch takes to grow, how long it stands
 * in full bloom, how often a petal falls meanwhile, and the most loose pieces in the air at once.
 */
const TREE = { depth: 4, twig: 0.5, hold: 5, falling: 0.25, pieces: 900 };
/**
 * The meadow arriving: how far under the page it starts and how long it takes to rise; when the trees start springing up,
 * when the flowers start coming up and how much later each does for every stud further from the middle; and when the
 * animals turn up.
 */
const ARRIVE = { under: 11, rise: 0.9, trees: 0.25, flowers: 0.4, ripple: 0.03, animals: 1.05 };
/** How long it takes to sink out of sight when the page is left. */
const LEAVE = 0.36;
/** The wind that takes the pieces: its steady push, and how much it gusts. Across, up and back. */
const WIND = { steady: new Vector3(4.2, 1.1, -0.6), gust: new Vector3(1.4, 0.5, 0.7) };

/** The same every time, so the meadow is laid out the same on every visit. */
function seeded(seed: number) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }
const inPlot = (x: number, z: number, margin = 0) => ((x / (PLOT.wide - margin)) ** 2 + ((z - PLOT.middle) / (PLOT.deep - margin)) ** 2) <= 1;
/** Where the animals may go: in view, on the grass, clear of the woods at the sides. */
const roomy = (x: number, z: number) => Math.abs(x) < 21 && z > VIEW.back + 3 && z < VIEW.front - 1 && inPlot(x, z, 3);
const smooth = (k: number) => { const t = Math.min(1, Math.max(0, k)); return t * t * (3 - 2 * t); };
/** Turns a direction square to a line, keeping as much of where it pointed as it can. */
function square(dir: Vector3, along: Vector3) {
  dir.addScaledVector(along, -dir.dot(along));
  if (dir.lengthSq() < 1e-8) dir.set(1, 0, 0).addScaledVector(along, -along.x);
  return dir.normalize();
}

export async function createMeadow(canvas: HTMLCanvasElement, { still }: { still: boolean }): Promise<Meadow> {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.toneMapping = NeutralToneMapping;
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene(), camera = new PerspectiveCamera(26, 1, 1, 300), env = studio(renderer, ROOM);
  scene.environment = env;
  const key = new DirectionalLight("#fff6ea", 2.1);
  key.position.set(-10, 26, 20); key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 4; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03;
  Object.assign(key.shadow.camera, { left: -34, right: 34, top: 20, bottom: -20, near: 4, far: 90 });
  scene.add(key, key.target);
  const muted = tint(), mat = (c: string, more = {}) => plastic(c, muted, more);
  const round = (r: number, h: number) => new CylinderGeometry(r, r, h, 24);
  const block = (parent: Group, m: Material, w: number, h: number, d: number, x: number, y: number, z: number) => {
    const mesh = new Mesh(softBox(w, h, d, Math.min(0.1, h / 2.5, w / 2.5, d / 2.5)), m); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; parent.add(mesh); return mesh;
  };

  // The plate: an oval of green, studded wherever it can be seen, its back edge the line of the hill.
  const oval = new Shape().absellipse(0, 0, PLOT.wide, PLOT.deep, 0, Math.PI * 2, false);
  const plate = new Mesh(new ExtrudeGeometry(oval, { depth: 0.5, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.08, bevelSegments: 2, curveSegments: 96 }).rotateX(Math.PI / 2), mat(GREEN));
  plate.position.set(0, 0, PLOT.middle); plate.receiveShadow = true;
  // The ground and all that grows on it, as one, so it can rise into view together.
  const land = new Group();
  scene.add(land); land.add(plate);
  /** When each flower comes up as the meadow arrives: a wave out from the middle of the view. */
  const wave = (x: number, z: number) => (still ? -1 : ARRIVE.flowers + Math.hypot(x, (z + 10) * 1.6) * ARRIVE.ripple);
  const spots: [number, number][] = [];
  for (let x = -VIEW.half - 8; x <= VIEW.half + 8; x++) for (let z = VIEW.back - 2; z <= VIEW.front; z++) if (inPlot(x, z, 0.6)) spots.push([x, z]);
  const studs = new InstancedMesh(studGeometry(true, 10), mat(GREEN), spots.length), place = new Matrix4();
  spots.forEach(([x, z], i) => studs.setMatrixAt(i, place.makeTranslation(x, 0.04, z)));
  studs.receiveShadow = true; land.add(studs);

  // A wood at each side, big and close at the edges, smaller going back; bushes along the hill's line.
  const rand = seeded(7), trees = new Group();
  const tree = (x: number, z: number, tall: number) => {
    const g = new Group();
    const trunk = new Mesh(round(0.45, tall * 0.45), mat(TRUNK)); trunk.position.y = tall * 0.225; trunk.castShadow = true; g.add(trunk);
    for (let i = 0; i < 4; i++) {
      const layer = new Mesh(round(2.2 - i * 0.48, 1.1), mat(LEAF[i % LEAF.length]!));
      layer.position.y = tall * 0.45 + i * 1.05 + 0.55; layer.castShadow = layer.receiveShadow = true; g.add(layer);
    }
    g.position.set(x, 0, z); trees.add(g);
  };
  const bush = (x: number, z: number) => {
    const g = new Group();
    for (let i = 0; i < 5; i++) {
      const b = new Mesh(round(0.9 + rand() * 0.7, 1.1), mat(LEAF[Math.floor(rand() * LEAF.length)]!));
      b.position.set((rand() - 0.5) * 2.4, 0.55 + (i > 2 ? 1.05 : 0), (rand() - 0.5) * 1.4); b.castShadow = b.receiveShadow = true; g.add(b);
    }
    g.position.set(x, 0, z); trees.add(g);
  };
  for (const side of [-1, 1]) {
    tree(side * 31, -2, 7.5); tree(side * 27, -9, 6.4); tree(side * 33, -14, 6.8); tree(side * 24, -18, 5.2); tree(side * 29.5, -23, 5.6);
    bush(side * 25, 1.5); bush(side * 21, -12); bush(side * 15, -25); bush(side * 7, -27.5);
  }
  land.add(trees);
  // Arriving, each tree and bush springs up from nothing, the ones at the edges first.
  const sprouting = still ? [] : [...trees.children].sort((a, b) => Math.abs(b.position.x) - Math.abs(a.position.x)).map((g, i) => { g.scale.setScalar(0.001); return { g, born: ARRIVE.trees + i * 0.045 }; });

  // Flowers: a green stem with a five-petal flower on top and a yellow stud in the middle, the kind of piece that clips onto
  // a stud. A good many already, and any planted on earlier visits.
  const petal = new Shape();
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; petal.absarc(Math.cos(a) * 0.28, Math.sin(a) * 0.28, 0.22, 0, Math.PI * 2, false); }
  const petalGeometry = new ExtrudeGeometry(petal, { depth: 0.12, bevelEnabled: false, curveSegments: 10 }).rotateX(-Math.PI / 2);
  const petalMats = PETALS.map((c) => mat(c)), stem = round(0.08, 0.55), stemMat = mat(LEAF[0]!), middle = round(0.16, 0.14), middleMat = mat("#ffd21f");
  const flowers = new Group(), growing: { g: Group; born: number }[] = [], bloomOf = new Map<Object3D, Bloom>();
  const flower = (f: Flower, born = -1) => {
    const g = new Group();
    const s = new Mesh(stem, stemMat); s.position.y = 0.3; g.add(s);
    const head = new Mesh(petalGeometry, petalMats[f.colour % petalMats.length]!); head.position.y = 0.56; head.rotation.y = f.x * 3.1; head.castShadow = true; g.add(head);
    const m = new Mesh(middle, middleMat); m.position.y = 0.72; g.add(m);
    g.position.set(f.x, 0.1, f.z); g.scale.setScalar(born >= 0 ? 0.001 : BIG);
    if (born >= 0) growing.push({ g, born });
    flowers.add(g); bloomOf.set(g, { g, f, busy: false });
  };
  /** A flower's head on its own, petals and middle, for the blossom on a tree. */
  const blossom = (petals: Material) => {
    const g = new Group(), head = new Mesh(petalGeometry, petals), m = new Mesh(middle, middleMat);
    head.castShadow = true; m.position.y = 0.16; g.add(head, m);
    return g;
  };
  for (let i = 0; i < 150; i++) {
    const x = (rand() - 0.5) * 44, z = VIEW.back + 1 + rand() * (VIEW.front - VIEW.back - 1);
    if (inPlot(x, z, 1.5)) flower({ x, z, colour: Math.floor(rand() * PETALS.length), at: 0 }, wave(x, z));
  }
  const planted: Flower[] = (() => { try { return JSON.parse(localStorage.getItem(SAVED) ?? "[]") as Flower[]; } catch { return []; } })();
  planted.forEach((f) => flower(f, wave(f.x, f.z)));
  land.add(flowers);

  // Click a flower that is already there and it grows: its stem shoots up into a trunk with the flower riding on top, it
  // branches and branches again, and blossom opens at every tip, its own colour and cherry pink, with a gong as it comes
  // into full bloom. It stands a while, a petal falling now and then; then it comes apart into its bricks, from the tips
  // in, and the wind takes them, tumbling away like cherry blossom. Then the flower comes back up where it was.
  type Twig = { mesh: Mesh; parent: Twig | null; along: number; dir: Vector3; length: number; thick: number; depth: number; start: number; from: Vector3; now: number; gone: number };
  type Bud = { head: Group; twig: Twig; at: number; size: number; gone: number };
  type Tree = { bloom: Bloom; tree: Group; twigs: Twig[]; buds: Bud[]; crown: Group; trunk: ReturnType<typeof mat>; born: number; full: number; rang: boolean; broke: boolean; fell: number };
  const groves = new Group(), standing: Tree[] = [], UP = new Vector3(0, 1, 0), green = mat(LEAF[0]!), bark = mat("#8a5a3c");
  const sakura = [mat("#ffb3cf"), mat("#ffd6e6"), mat("#fff0f5")];
  const twigGeometry = new CylinderGeometry(0.72, 1, 1, 10).translate(0, 0.5, 0);
  land.add(groves);
  const grow = (bloom: Bloom) => {
    bloom.busy = true;
    const r = seeded((Math.floor(Math.abs(bloom.f.x * 7919 + bloom.f.z * 104729)) % 2147483646) + 1);
    const tree = new Group(), twigs: Twig[] = [], buds: Bud[] = [], trunk = mat(LEAF[0]!), own = petalMats[bloom.f.colour % petalMats.length]!;
    tree.position.set(bloom.f.x, 0.1, bloom.f.z); groves.add(tree);
    const twig = (parent: Twig | null, along: number, dir: Vector3, length: number, thick: number, depth: number, start: number) => {
      const mesh = new Mesh(twigGeometry, depth ? bark : trunk);
      mesh.castShadow = true; mesh.quaternion.setFromUnitVectors(UP, dir); mesh.scale.setScalar(0.0001); tree.add(mesh);
      const t: Twig = { mesh, parent, along, dir, length, thick, depth, start, from: new Vector3(), now: 0, gone: 0 };
      twigs.push(t);
      if (depth < TREE.depth) {
        const many = depth === 0 ? 3 : 2 + (r() < 0.45 ? 1 : 0), first = r() * Math.PI * 2;
        for (let i = 0; i < many; i++) {
          const away = 0.5 + r() * 0.35, round = first + (i / many) * Math.PI * 2 + (r() - 0.5) * 0.6;
          const side = square(new Vector3(Math.cos(round), 0, Math.sin(round)), dir);
          const d = dir.clone().multiplyScalar(Math.cos(away)).addScaledVector(side, Math.sin(away)); d.y += 0.18;
          twig(t, depth === 0 ? 0.62 + (0.3 * i) / many : 1, d.normalize(), length * (0.7 + r() * 0.12), thick * 0.66, depth + 1, start + TREE.twig * (0.7 + r() * 0.2));
        }
      }
      if (depth >= TREE.depth - 1) {
        const head = blossom(r() < 0.3 ? own : sakura[Math.floor(r() * sakura.length)]!);
        head.scale.setScalar(0.0001); head.quaternion.setFromUnitVectors(UP, dir.clone().add(UP).normalize()); tree.add(head);
        buds.push({ head, twig: t, at: start + TREE.twig + r() * 0.25, size: BIG * (0.9 + r() * 0.45), gone: 0 });
      }
      return t;
    };
    twig(null, 0, new Vector3((r() - 0.5) * 0.15, 1, (r() - 0.5) * 0.15).normalize(), 2.4, 0.26, 0, 0);
    // The flower itself rides up on the top of the trunk, growing as it goes.
    const crown = blossom(own); tree.add(crown);
    bloom.g.visible = false;
    const full = Math.max(...buds.map((b) => b.at)) + 0.35;
    standing.push({ bloom, tree, twigs, buds, crown, trunk, born: time, full, rang: false, broke: false, fell: 0 });
  };

  // The loose pieces: round plates for petals and flower middles, and bricks for the branches, each tumbling on the wind.
  type Piece = { p: Vector3; v: Vector3; q: Quaternion; axis: Vector3; turn: number; phase: number; born: number; life: number; size: number; colour: Color; brick: boolean };
  const plates = new InstancedMesh(new CylinderGeometry(0.2, 0.2, 0.07, 16), mat("#ffffff"), TREE.pieces);
  const bits = new InstancedMesh(softBox(0.4, 0.36, 0.4, 0.06), mat("#ffffff"), TREE.pieces / 2);
  for (const m of [plates, bits]) { m.castShadow = true; m.frustumCulled = false; m.setColorAt(0, new Color()); m.count = 0; scene.add(m); }
  const pieces: Piece[] = [], spinBy = new Quaternion(), toward = new Vector3(), scaled = new Vector3(), placed = new Matrix4();
  const loose = (p: Vector3, colour: Color, brick: boolean, size: number, from: Vector3) => {
    if (pieces.filter((x) => x.brick === brick).length >= (brick ? TREE.pieces / 2 : TREE.pieces)) return;
    const v = p.clone().sub(from).setY(0).normalize().multiplyScalar(0.6 + Math.random() * 0.6); v.y = 0.4 + Math.random() * 0.8;
    pieces.push({
      p: p.clone(), v, q: new Quaternion().setFromAxisAngle(new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), Math.random() * Math.PI * 2),
      axis: new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), turn: (brick ? 1.2 : 2.4) + Math.random() * 2.6,
      phase: Math.random() * Math.PI * 2, born: time, life: 4.5 + Math.random() * 2.5, size, colour, brick,
    });
  };
  /** A blossom coming apart: its five petals and its middle. */
  const scatter = (b: Bud, tree: Tree) => {
    b.head.updateWorldMatrix(true, false);
    const petals = ((b.head.children[0] as Mesh).material as MeshStandardMaterial).color, centre = tree.tree.position;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      loose(b.head.localToWorld(new Vector3(Math.cos(a) * 0.28, 0.06, -Math.sin(a) * 0.28)), petals, false, 1.35 * b.size / BIG, centre);
    }
    loose(b.head.localToWorld(new Vector3(0, 0.16, 0)), middleMat.color, false, 0.9 * b.size / BIG, centre);
    b.head.visible = false;
  };
  /** A branch coming apart into bricks along it; of the thinnest twigs, only some leave a brick, lost in the blossom. */
  const crumble = (t: Twig, tree: Tree) => {
    t.mesh.visible = false;
    if (t.depth >= TREE.depth - 1 && Math.random() > 0.3) return;
    const many = Math.max(1, Math.round(t.now / 0.55)), colour = (t.mesh.material as MeshStandardMaterial).color;
    for (let i = 0; i < many; i++) loose(tree.tree.localToWorld(t.from.clone().addScaledVector(t.dir, (t.now * (i + 0.5)) / many)), colour, true, Math.max(0.5, t.thick * 4.5), tree.tree.position);
    t.mesh.visible = false;
  };
  const springy = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2);
  const treesOn = () => {
    for (let n = standing.length - 1; n >= 0; n--) {
      const s = standing[n]!, t = time - s.born, out = t - s.full - TREE.hold;
      // Growing: each branch from the point on its parent where it starts, the trunk turning from stem green to bark.
      for (const w of s.twigs) {
        const k = springy((t - w.start) / TREE.twig);
        w.now = w.parent ? w.length * k : 0.83 + (w.length - 0.83) * k;
        if (w.parent) w.from.copy(w.parent.from).addScaledVector(w.parent.dir, w.parent.now * w.along); else w.from.set(0, 0, 0);
        const thick = w.parent ? w.thick * (0.35 + 0.65 * k) : 0.12 + (w.thick - 0.12) * k;
        w.mesh.position.copy(w.from); w.mesh.scale.set(thick, Math.max(0.0001, w.now), thick);
      }
      const root = s.twigs[0]!, k0 = springy(t / TREE.twig);
      s.trunk.color.copy(green.color).lerp(bark.color, Math.min(1, t / (TREE.twig * 2)));
      s.crown.position.copy(root.dir).multiplyScalar(root.now - 0.02); s.crown.scale.setScalar(BIG * (1 + 0.5 * k0));
      for (const b of s.buds) {
        b.head.position.copy(b.twig.from).addScaledVector(b.twig.dir, b.twig.now);
        if (!b.gone) b.head.scale.setScalar(Math.max(0.0001, b.size * springy((t - b.at) / 0.35)));
      }
      // In full bloom: the gong; it sways a little, and a petal falls now and then.
      if (!s.rang && t >= s.full) { s.rang = true; play("gong"); }
      const sway = Math.min(1, Math.max(0, t - s.full + 1));
      s.tree.rotation.set(Math.sin(time * 0.9 + s.born) * 0.02 * sway, 0, Math.sin(time * 1.2 + s.born) * 0.03 * sway);
      if (t >= s.full && out < 0 && t - s.fell > TREE.falling) {
        s.fell = t;
        const b = s.buds[Math.floor(Math.random() * s.buds.length)]!;
        b.head.updateWorldMatrix(true, false);
        loose(b.head.localToWorld(new Vector3(0, 0.1, 0)), ((b.head.children[0] as Mesh).material as MeshStandardMaterial).color, false, 1.2, s.tree.position);
      }
      // Then it comes apart, the outermost first, the trunk last, each piece let go a moment after the last.
      if (out >= 0) {
        s.broke = true; s.tree.updateMatrixWorld();
        for (const b of s.buds) if (!b.gone && out >= (TREE.depth - b.twig.depth) * 0.3 + (b.at % 0.25)) { b.gone = 1; scatter(b, s); }
        for (const w of s.twigs) if (!w.gone && out >= 0.25 + (TREE.depth - w.depth) * 0.3 + (w.start % 0.2)) { w.gone = 1; crumble(w, s); }
        if (s.crown.visible && out >= 0.25 + TREE.depth * 0.3) {
          s.crown.visible = false;
          scatter({ head: s.crown, twig: root, at: 0, size: BIG * 1.5, gone: 1 }, s);
        }
        // And the flower comes back up.
        if (out >= 2.6) {
          groves.remove(s.tree); s.trunk.dispose();
          s.bloom.g.visible = true; s.bloom.g.scale.setScalar(0.001); growing.push({ g: s.bloom.g, born: time }); s.bloom.busy = false;
          standing.splice(n, 1);
        }
      }
    }
  };
  const piecesOn = (seconds: number) => {
    let p = 0, b = 0;
    for (let i = pieces.length - 1; i >= 0; i--) {
      const m = pieces[i]!, left = m.born + m.life - time;
      if (left <= 0) { pieces.splice(i, 1); continue; }
      // Carried on the wind, gusting; a petal flutters, a brick, heavier, sinks a little and follows more slowly.
      toward.set(
        WIND.steady.x + WIND.gust.x * Math.sin(time * 0.6 + m.phase * 0.2),
        WIND.steady.y + WIND.gust.y * Math.sin(time * 1.1 + m.phase),
        WIND.steady.z + WIND.gust.z * Math.sin(time * 0.8 + m.phase * 0.7),
      );
      // A petal flutters; a brick, heavier, rides a little lower and slower, rocking more gently.
      const flutter = m.brick ? 0.45 : 1;
      if (m.brick) toward.multiplyScalar(0.85).setY(toward.y - 0.35);
      toward.add(scaled.set(0.9 * Math.sin(time * 3.1 + m.phase), 1.5 * Math.sin(time * 2.4 + m.phase), Math.cos(time * 1.9 + m.phase * 1.3)).multiplyScalar(flutter));
      m.v.lerp(toward, 1 - Math.exp(-(m.brick ? 1.2 : 1.7) * seconds));
      m.p.addScaledVector(m.v, seconds);
      if (m.p.y < 0.25) { m.p.y = 0.25; m.v.y = Math.abs(m.v.y) * 0.3; }
      m.q.multiply(spinBy.setFromAxisAngle(m.axis, m.turn * seconds));
      const size = m.size * Math.min(1, left / 0.9, 0.5 + (time - m.born) * 4);
      placed.compose(m.p, m.q, scaled.setScalar(size));
      const into = m.brick ? bits : plates, at = m.brick ? b++ : p++;
      into.setMatrixAt(at, placed); into.setColorAt(at, m.colour);
    }
    plates.count = p; bits.count = b;
    for (const m of [plates, bits]) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; }
  };

  // Bees: a yellow brick with a black band and see-through wings that flicker, each on its own loop over the flowers.
  const glass = new MeshPhysicalMaterial({ color: "#ffffff", transparent: true, opacity: 0.55, roughness: 0.1, side: DoubleSide, depthWrite: false });
  const bees = [0, 2.1, 4.3].map((phase, n) => {
    const bee = new Group();
    block(bee, mat("#ffd21f"), 0.7, 0.5, 0.5, 0, 0, 0); block(bee, mat("#1b1b1b"), 0.22, 0.52, 0.52, 0.05, 0, 0);
    const wings = [-1, 1].map((s) => { const w = new Mesh(new PlaneGeometry(0.5, 0.32), glass); w.position.set(0, 0.3, s * 0.2); w.rotation.x = Math.PI / 2; bee.add(w); return w; });
    bee.scale.setScalar(1.4); scene.add(bee);
    return { bee, wings, phase, x: [-9, 6, 15][n]!, z: [-8, -16, -5][n]! };
  });
  // A butterfly: two bright wings that flap slowly as it drifts.
  const butterfly = new Group(), flaps = [-1, 1].map((s) => { const w = new Mesh(new PlaneGeometry(0.7, 0.55), mat("#ff6ad5", { side: DoubleSide })); w.position.x = s * 0.35; butterfly.add(w); return w; });
  butterfly.rotation.x = -Math.PI / 2.4; scene.add(butterfly);

  // Rabbits: a body, a round head, two long ears pink inside and a white puff of a tail, hopping about in little arcs and
  // stopping between, turning this way and that, keeping to the grass.
  const rabbits = (["#f6f4ee", "#a8785a"] as const).map((fur, n) => {
    const g = new Group(), coat = mat(fur), inner = mat("#ffb3c7");
    block(g, coat, 0.95, 0.7, 0.62, 0, 0.5, 0);
    const head = new Mesh(round(0.3, 0.5), coat); head.position.set(0.55, 0.92, 0); head.castShadow = true; g.add(head);
    for (const s of [-1, 1]) { const ear = block(g, coat, 0.14, 0.62, 0.2, 0.5, 1.45, s * 0.13); ear.rotation.z = -0.18; block(g, inner, 0.05, 0.46, 0.12, 0.58, 1.43, s * 0.13).rotation.z = -0.18; }
    const tail = new Mesh(round(0.17, 0.2), mat("#ffffff")); tail.rotation.z = Math.PI / 2; tail.position.set(-0.55, 0.6, 0); g.add(tail);
    const eye = mat("#1b1b1b");
    for (const s of [-1, 1]) { const e = new Mesh(round(0.05, 0.05), eye); e.rotation.x = Math.PI / 2; e.position.set(0.72, 1, s * 0.22); g.add(e); }
    g.scale.setScalar(1.5); scene.add(g);
    const at = new Vector3(n ? 7 : -6, 0.1, n ? -10 : -4);
    g.position.copy(at);
    return { g, from: at.clone(), to: at.clone(), heading: n ? Math.PI : 0, hop: -1, rest: 0.4 + n * 0.7 };
  });
  const HOP = { time: 0.42, far: 1.7, high: 0.9 };

  // Birds: a body, a round head with an orange beak, a tail and two wings, flying loops overhead and now and then gliding
  // down to land, peck about in the grass and fly off again.
  const birds = ([["#2f6fe0", "#ffffff", 0], ["#e8352b", "#1b1b1b", 4.7]] as const).map(([body, belly, phase], n) => {
    const g = new Group(), coat = mat(body);
    block(g, coat, 0.85, 0.5, 0.48, 0, 0, 0); block(g, mat(belly), 0.6, 0.12, 0.42, 0.05, -0.24, 0);
    const head = new Mesh(round(0.25, 0.42), coat); head.position.set(0.45, 0.22, 0); head.castShadow = true; g.add(head);
    block(g, mat("#ffab0f"), 0.24, 0.1, 0.14, 0.74, 0.2, 0);
    block(g, coat, 0.36, 0.08, 0.34, -0.56, 0.08, 0).rotation.z = 0.35;
    const wings = [-1, 1].map((s) => { const w = block(g, coat, 0.5, 0.06, 0.62, 0, 0.12, s * 0.28); w.geometry.translate(0, 0, s * 0.31); w.position.z = s * 0.24; return w; });
    g.scale.setScalar(1.35); scene.add(g);
    return { g, wings, phase, centre: new Vector3(n ? 9 : -10, 0, n ? -15 : -11), ground: new Vector3(n ? 4 : -4, 0.1, n ? -7 : -13), heading: 0 };
  });
  const FLIGHT = { cycle: 10, down: 5.6, landed: 6.6, up: 8.6 };

  // Arriving: the meadow rises into view from under the page, its trees spring up, its flowers come up in a wave from the
  // middle out, and once it is there the animals turn up one after another. Without motion it is simply there.
  const creatures = still ? [] : [...bees.map((b) => b.bee), butterfly, ...rabbits.map((r) => r.g), ...birds.map((b) => b.g)]
    .map((g, i) => { const to = g.scale.x; g.scale.setScalar(0.001); return { g, to, born: ARRIVE.animals + i * 0.09 }; });
  let arriving = !still, leaving: { at: number; from: number; sizes: number[]; gone(): void } | null = null;
  if (arriving) land.position.y = -ARRIVE.under;

  // The camera: low and in front, looking over the meadow to the hill's edge against the page. It always takes in the same
  // width, so a shorter, wider strip crops the near grass rather than showing the plate's sides.
  // The picture reaches up over the page above the meadow: the meadow's own part is framed as if it were all there was, and
  // the rest is sky over it, the top of a taller view whose middle is the meadow.
  const surface = canvas.parentElement ?? canvas;
  const fit = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight, foot = Math.min(h, surface.clientHeight || h), full = foot + 2 * (h - foot);
    // With no room at all there is nothing to fit to, and dividing by it would put the camera nowhere: it stays as it was.
    if (!w || !h || !foot) return;
    renderer.setSize(w, h, false);
    const half = Math.tan((ACROSS / 2) * (Math.PI / 180)) / (w / foot);
    camera.aspect = w / full; camera.fov = (2 * Math.atan((half * full) / foot) * 180) / Math.PI;
    camera.setViewOffset(w, full, 0, 0, w, h);
    // Tipped up a little, so the hill's edge sits a way down the strip with white page above it for the words.
    camera.position.set(0, 11, 26); camera.lookAt(0, 3.4, -14); camera.updateProjectionMatrix();
  };
  const watch = new ResizeObserver(fit); watch.observe(canvas); fit();

  let time = 0;
  // Pointing at the meadow, a hand to plant with; clicking, a flower pops up there, a touch too big, and settles, with a
  // click, and it's kept for next time.
  const ray = new Raycaster(), pointer = new Vector2(), ground = new Vector3();
  const aim = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    pointer.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(pointer, camera);
    const t = (0.1 - ray.ray.origin.y) / ray.ray.direction.y;
    if (!(t > 0)) return null;
    ground.copy(ray.ray.origin).addScaledVector(ray.ray.direction, t);
    return inPlot(ground.x, ground.z, 1) && Math.abs(ground.x) < VIEW.half - 7 && ground.z > VIEW.back + 2 && ground.z < VIEW.front ? ground : null;
  };
  const move = (e: PointerEvent) => { if (aim(e)) surface.dataset.cursor = "press"; else delete surface.dataset.cursor; };
  const leave = () => { delete surface.dataset.cursor; };
  const click = (e: PointerEvent) => {
    const at = aim(e);
    // On a flower already there, it grows into a tree; on one already growing, nothing.
    const hit = ray.intersectObjects([flowers, groves], true)[0];
    if (hit) {
      let o: Object3D | null = hit.object;
      while (o && !bloomOf.has(o) && o !== groves) o = o.parent;
      const bloom = o ? bloomOf.get(o) : undefined;
      if (!bloom || bloom.busy) return;
      if (!still) { grow(bloom); play("toggle-on"); return; }
    }
    if (!at) return;
    const f: Flower = { x: at.x, z: at.z, colour: Math.floor(Math.random() * PETALS.length), at: Date.now() };
    flower(f, still ? -1 : time);
    planted.push(f); planted.splice(0, Math.max(0, planted.length - 60));
    try { localStorage.setItem(SAVED, JSON.stringify(planted)); } catch { /* A private window: it lasts until the page goes. */ }
    play("toggle-on");
  };
  surface.addEventListener("pointermove", move); surface.addEventListener("pointerleave", leave); surface.addEventListener("click", click);

  let running = true, frame = 0, last = performance.now();
  const seen = new IntersectionObserver(([entry]) => { running = !!entry?.isIntersecting; last = performance.now(); });
  seen.observe(canvas);
  const turnTo = (g: Group, heading: number, seconds: number) => { g.rotation.y += ((-heading - g.rotation.y + Math.PI * 3) % (Math.PI * 2) - Math.PI) * (1 - Math.exp(-12 * seconds)); };
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    if (!running || document.hidden) { last = now; return; }
    const seconds = Math.min(0.05, (now - last) / 1000);
    last = now; time += seconds;
    if (!still) {
      // Bees in loops over the flowers, wings a blur.
      for (const b of bees) {
        const t = time + b.phase;
        b.bee.position.set(b.x + Math.sin(t * 0.7) * 7 + Math.sin(t * 1.9) * 1.5, 2.6 + Math.sin(t * 3.1) * 0.4, b.z + Math.cos(t * 0.9) * 3.5);
        b.bee.rotation.y = Math.atan2(-Math.cos(t * 0.7) * 4.9, -Math.sin(t * 0.9) * 3.15);
        b.wings.forEach((w, i) => { w.rotation.x = Math.PI / 2 + Math.sin(time * 60 + i * Math.PI) * 0.6; });
      }
      butterfly.position.set(-12 + Math.sin(time * 0.33) * 7, 3.6 + Math.sin(time * 1.3) * 0.7, -14 + Math.cos(time * 0.41) * 5);
      flaps.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * (0.2 + Math.abs(Math.sin(time * 7)) * 1.1); });
      // Rabbits: rest, then hop a body-length or so the way they face, the body tipping up as it leaves and down as it lands.
      for (const r of rabbits) {
        if (r.hop < 0) {
          r.rest -= seconds;
          if (r.rest <= 0) {
            let heading = r.heading + (Math.random() - 0.5) * 1.8, tries = 0, to = new Vector3();
            do { to.set(r.from.x + Math.cos(heading) * HOP.far, 0.1, r.from.z - Math.sin(heading) * HOP.far); if (!roomy(to.x, to.z)) heading += Math.PI * (0.5 + Math.random() * 0.5); } while (!roomy(to.x, to.z) && ++tries < 6);
            if (roomy(to.x, to.z)) { r.to.copy(to); r.heading = heading; r.hop = time; } else r.rest = 0.3;
          }
        } else {
          const k = Math.min(1, (time - r.hop) / HOP.time);
          r.g.position.lerpVectors(r.from, r.to, k); r.g.position.y = 0.1 + HOP.high * 4 * k * (1 - k);
          r.g.rotation.z = (0.5 - k) * 0.55;
          if (k >= 1) { r.from.copy(r.to); r.hop = -1; r.rest = Math.random() < 0.3 ? 0.9 + Math.random() * 1.2 : 0.12 + Math.random() * 0.25; r.g.rotation.z = 0; }
        }
        turnTo(r.g, r.heading, seconds);
      }
      // Birds: round and round overhead; then down, a while on the grass pecking, and off again.
      for (const b of birds) {
        const t = (time + b.phase) % FLIGHT.cycle, a = (time + b.phase) * 0.7;
        const air = new Vector3(b.centre.x + Math.cos(a) * 6, 6 + Math.sin(a * 2) * 0.6, b.centre.z + Math.sin(a) * 3);
        const down = smooth((t - FLIGHT.down) / (FLIGHT.landed - FLIGHT.down)) * (1 - smooth((t - FLIGHT.up) / (FLIGHT.cycle - FLIGHT.up)));
        b.g.position.lerpVectors(air, b.ground, down);
        b.g.position.y += Math.sin(Math.PI * down) * 0.8;
        const grounded = down > 0.98;
        if (!grounded) b.heading = down > 0.02 ? Math.atan2(-(b.ground.z - air.z), b.ground.x - air.x) : a + Math.PI / 2;
        turnTo(b.g, b.heading, seconds);
        // Wings beat in the air, spread to glide down, folded on the ground; there, the head bobs down to peck.
        const beat = grounded ? 0 : (1 - down) * Math.sin(time * 18 + b.phase) * 0.9 + down * 0.5;
        b.wings.forEach((w, i) => { w.rotation.x = (i ? -1 : 1) * beat; });
        b.g.rotation.z = grounded ? -Math.max(0, Math.sin(time * 6 + b.phase)) * 0.45 : -down * 0.2;
      }
    }
    // New flowers grow in with a little overshoot.
    for (let i = growing.length - 1; i >= 0; i--) {
      const g = growing[i]!, k = Math.min(1, Math.max(0, (time - g.born) / 0.35));
      g.g.scale.setScalar(BIG * Math.max(0.001, 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2));
      if (k >= 1) { g.g.scale.setScalar(BIG); growing.splice(i, 1); }
    }
    if (arriving) {
      land.position.y = -ARRIVE.under * (1 - Math.min(1, time / ARRIVE.rise)) ** 3;
      for (const s of sprouting) s.g.scale.setScalar(Math.max(0.001, springy((time - s.born) / 0.5)));
      for (const c of creatures) c.g.scale.setScalar(Math.max(0.001, c.to * springy((time - c.born) / 0.4)));
      if (time > ARRIVE.animals + creatures.length * 0.09 + 0.5) { arriving = false; land.position.y = 0; }
    }
    // Leaving, the animals are off first, in a blink, and the whole meadow sinks back under the page, slowly and then fast.
    if (leaving) {
      const k = Math.min(1, (time - leaving.at) / LEAVE);
      land.position.y = leaving.from - ARRIVE.under * k * k;
      creatures.forEach((c, i) => c.g.scale.setScalar(Math.max(0.001, leaving!.sizes[i]! * (1 - k * 2.4))));
      if (k >= 0.94) leaving.gone();
    }
    treesOn(); piecesOn(seconds);
    renderer.render(scene, camera);
  };
  await renderer.compileAsync(scene, camera).catch(() => undefined);
  frame = requestAnimationFrame(tick);

  return {
    leave() {
      if (still || leaving) return Promise.resolve();
      arriving = false;
      return new Promise<void>((gone) => { leaving = { at: time, from: land.position.y, sizes: creatures.map((c) => c.g.scale.x), gone }; });
    },
    dispose() {
      cancelAnimationFrame(frame); watch.disconnect(); seen.disconnect();
      surface.removeEventListener("pointermove", move); surface.removeEventListener("pointerleave", leave); surface.removeEventListener("click", click);
      delete surface.dataset.cursor;
      scene.traverse((o) => { if (o instanceof Mesh) { o.geometry.dispose(); for (const m of ([] as Material[]).concat(o.material)) { (m as MeshStandardMaterial).map?.dispose(); m.dispose(); } } });
      env.dispose(); renderer.dispose();
    },
  };
}
