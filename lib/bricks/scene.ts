import { Box3, Ray, Vector3 } from "three";
import { type Boat, Fleet } from "./boats";
import { HALF, trackAt } from "./circuit";
import { Confetti, Gold, Marker, Paper } from "./extras";
import { Figure } from "./figure";
import { Folk } from "./folk";
import { Opening, type Shift } from "./opening";
import { commentary } from "@/content/commentary";
import { panelHas } from "@/lib/dev";
import { atTheMatch, homeward, matchShot } from "./director";
import { Match } from "./football";
import { LIVERPOOL, MIDDLE, PITCH } from "./liverpool";
import { BRIDGE, LONDON, TOWER } from "./london";
import { findPath } from "./path";
import { boxOf, type Part, PLATE } from "./parts";
import { toolsFor } from "./post";
import { Governor, guess, HOPELESS, LEVELS, type Quality, remember, remembered } from "./quality";
import { type Angle, corners, type Insets, Rig } from "./rig";
import { type Dash, Race } from "./race";
import { Ride } from "./ride";
import { STUD } from "./shapes";
import { Sights } from "./sights";
import { Sky } from "./sky";
import { Clicks } from "./sound";
import { breather, type Fonts, type Look, Stage } from "./stage";
import { BLOCK, type Seat, type SetId, type Spot, type Town } from "./town";
import { Walker } from "./walker";
import { GpuClock, Outlines } from "./gauges";
import { Super } from "./super";
import { asked, season, Weather } from "./weather";
import { type Brick, type Hand, middle, spares, type Spot as Landing, World } from "./world";

/** map: the whole island from above. walk: following the person. drive: behind the car. sail: behind a boat. read: looking closely at one place. */
export type Mode = "map" | "walk" | "drive" | "sail" | "read";
/** Things you can do something with that aren't pages. */
export type Thing = "car" | "seat" | "boat" | "lever" | "bell" | "ball" | "pass" | "call" | "tackle";
/** What E would do something with. */
export type Near = SetId | Thing;
/** What there is to point at on the map besides the places. */
export type Sight = "london" | "anfield" | "track" | "pier";
/** What the pointer is on, on the map. */
export type Over = { kind: "place"; id: SetId } | { kind: "sight"; id: Sight };
export type News = {
  mode: Mode; astray: number; holding: boolean; building: boolean; near: Near | null; found: readonly SetId[];
  /** On the pitch, and who gets the ball if you pass it. */
  playing: boolean; mate: string | null;
  /** Taking the weight off. */
  sitting: boolean;
  /** The island is built and the person is on it. */
  arrived: boolean;
  /** They have worked out how to walk. */
  walked: boolean;
};
export type SceneOptions = {
  canvas: HTMLCanvasElement; town: Town; still: boolean; fonts: Fonts; look: Look; insets: Insets; found: readonly SetId[];
  /** They have seen the opening already. Straight to the island. */
  brief: boolean;
  /** The developer's own machine: everything can be changed while it runs. */
  dev: boolean;
  /** Where to begin, if the visitor followed a link to one place. */
  at: SetId | null;
  /** The fastest lap so far, in seconds. */
  best: number | null;
  onRead(set: SetId | null): void;
  onNews(news: News): void;
  /** Many times a second while driving, and once with nothing when that ends. */
  onDash(dash: Dash | null): void;
  /** What the commentator says. `glad` if it is a goal for the right side. */
  onShout(text: string, glad: boolean): void;
  /** On the map, whenever the pointer moves onto something else, or off everything. */
  onHover(over: Over | null): void;
  /** Every frame while you sit: where the top of your head is on the screen. */
  onSeat(x: number, y: number): void;
  /** Every frame while you wind up for a kick: how hard it would be, from 0 to 1, and where the top of your head is. Once with nothing when you let go. */
  onPower(power: number | null, x: number, y: number): void;
  /** Over the line. `finished` is your place, if that was the end of the race. */
  onLap(time: number, record: boolean, finished: number | null): void;
};

/** What the pointer is up to. */
type Doing =
  | { do: "nothing" }
  | { do: "press"; brick: Brick | null; x: number; y: number }
  | { do: "pull"; brick: Brick; group: ReadonlySet<Brick>; x: number; y: number; needs: number }
  | { do: "carry"; hand: Hand; spot: Landing | null; trail: { at: Vector3; time: number }[] }
  | { do: "pan"; held: Vector3 }
  | { do: "orbit"; x: number; y: number };

/** Square on, because the streets are and every sign faces front. Walking is low enough to see down the street to the name on the hill. */
const HOME: Angle = { yaw: 0, pitch: 0.8 }, WALK: Angle = { yaw: 0, pitch: 0.33 };
/** How far behind the person the camera stays, how near and far it can go, and how high up the picture leaves them. */
const BEHIND = { reach: 56, near: 30, far: 115, above: 0.1 };
/** Almost straight down. Nothing in town is so tall that you couldn't look over it from there. */
const STEEPEST = 1.2;
/** How wide the lens is, and how far the camera behind the car looks down. */
const WIDE = 36, CHASE = 0.29;
/** Ways to look at one place, best first. */
const from = (...yaws: number[]): readonly Angle[] => [0.36, 0.48, 0.62, 0.8].flatMap((pitch) => yaws.map((yaw) => ({ yaw, pitch })));
/** Buildings show a corner. The name is for reading, so it faces you. */
const ANGLES = from(-0.42, 0.42, -0.2, 0.2, -0.65, 0.65), FACING = from(0);
/** How far a pulled apart model spreads sideways, as a share of its width. */
const SPREAD = 0.28;
const SLOP = 5, THROW = 42;
/** Near enough to read about a place, and to climb into a boat. */
const NEAR = 9, ABOARD = 7.5;
/**
 * Loose bricks go home by themselves once they have been down this long, and you are this far from every part of the place
 * they came from. A long place like the name stays down while you are anywhere along it.
 */
const MEND = { far: 45, after: 15 };

/** How long F has to be down for the hardest kick there is. */
const WINDS = 0.95;
/** A slide: how fast for how long, and how long until he is back on his feet. */
const SKID = { fast: 1.65, goes: 0.34, all: 0.66 };

const boundsOf = (p: Part) => new Box3(new Vector3(p.x, p.y * PLATE, p.z), new Vector3(p.x + p.w, (p.y + p.h) * PLATE, p.z + p.d));
const KEYS: Readonly<Record<string, readonly [number, number]>> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

export async function createScene(options: SceneOptions) {
  const { canvas, town, still, fonts } = options, rig = new Rig(town.w, town.d), breathe = breather();
  // First what draws it, because that says how much this machine can take, and that says what else has to be fetched.
  const { deviceMemory: memory, connection } = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const bare = { ...LEVELS[0]!, dots: LEVELS[1]!.dots }, clicks = new Clicks(), world = new World(town, clicks), stage = new Stage(canvas, world.bricks, rig, options.look, bare);
  if (HOPELESS.test(stage.card) && !new URLSearchParams(location.search).has("anyway")) { stage.dispose(); world.free(); throw new Error(`Nothing to draw it with but ${stage.card}`); }
  const governor = new Governor(remembered() ?? guess({ card: stage.card, memory, cores: navigator.hardwareConcurrency }), (level) => { remember(level); void change(); });
  if (connection?.saveData) governor.level = Math.min(governor.level, 1);
  const extras = toolsFor(LEVELS[governor.level]!).then(() => true, () => false);
  let changing = false;
  // Whatever the season brings, unless the address asks for something.
  const weather = new Weather(still, season(), asked(location.search));
  /** What the developer has changed: how fast the clock runs, whether the camera swings home, and the quality, if it isn't left to the machine. */
  const tuning = { speed: 1, paused: false, homing: true, level: null as number | null };
  /** How long the last frames took, and how long this side spent on them. */
  const gauge = { frames: [] as number[], cpu: [] as number[] };
  /** How long this side spent on the last frame, in milliseconds. */
  let spent = 0;
  let outlines: Outlines | null = null;
  /** What the machine can take of everything that isn't the picture itself. */
  const fill = ({ crowd, flakes }: Quality) => { folk.crowd = crowd; weather.count = flakes; };
  async function change() { changing = true; const to = LEVELS[governor.level]!; fill(to); await stage.choose(to); governor.rest(); changing = false; }
  await Promise.all([document.fonts.load(`40px ${fonts.label}`), document.fonts.load(`600 40px ${fonts.text}`)]).catch(() => {});

  const rooms = new Map([...town.sets].map(([id, parts]) => [id, boxOf(parts)]));
  for (const { cell, drop } of spares(town.start, 18)) world.addBrick(cell, null, { drop });
  const title = rooms.get("about")!, centreOf = (b: typeof title) => new Vector3((b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2);
  let opening = still || options.brief ? null : new Opening(world, rig, town, () => { const at = centreOf(title); clicks.land(40, at.x); folk.startle(at, 260, 5); });
  await breathe();
  await stage.build(town, fonts, weather);
  stage.add(weather.root);
  await breathe();
  const floorAt = ({ x, z }: Spot) => town.ground.level(Math.floor(x), Math.floor(z)) * PLATE + 0.3;

  const person = new Walker(world, town, { ...town.start, y: floorAt(town.start) }), figure = new Figure();
  const paper = new Paper(town.page, "coral"), confetti = new Confetti(), gold = new Gold(town.gold, new Set(options.found)), marker = new Marker();
  figure.root.visible = false;
  person.frozen = true;
  person.facing = 0;
  const groundAt = ({ x, z }: Spot) => { const land = town.ground.at(Math.floor(x), Math.floor(z)); return (land?.level ?? 0) * PLATE + (land?.smooth ? 0 : STUD.high); };
  const folk = new Folk(town, {
    tall: world.tall, level: town.ground.level, busy: (x, z) => trackAt({ x, z }).far < HALF + 1.5,
    under: (x, z, up) => { const floor = groundAt({ x, z }), hit = world.ray(new Vector3(x, floor + up + 1, z), new Vector3(0, -1, 0), (b) => b?.where.at === "set", up + 2); return hit ? hit.point.y - floor : 0; },
  }, groundAt);
  await breathe();
  const race = new Race(world, town, fonts.label, options.best), arrow = new Marker(), sky = new Sky(town.w, town.d);
  await breathe();
  const sights = new Sights(world, town.ground.level(TOWER.x, TOWER.z)), ride = new Ride(world, town), fleet = new Fleet(world, town.boats, (x, z) => world.water(x, z) && !sights.bridge.blocks(x, z));
  await breathe();
  // In the snow they play with the orange ball, or nobody would find it.
  const match = new Match(world, folk, fonts.label, weather.depth.value > 0.3 || weather.tuning.kind === "snow");
  weather.onThunder = (delay, loud) => clicks.thunder(delay, loud);
  stage.add(folk.root, figure.root, paper.mesh, confetti.mesh, gold.mesh, marker.mesh, race.root, arrow.mesh, sky.root, sights.root, ride.root, fleet.root, match.root);

  let width = 1, height = 1, insets = options.insets;
  let mode: Mode = "map", focus: SetId | null = null, lit: SetId | null = null, near: Near | null = null, arrived = false;
  /** Sitting in the car, whatever the camera is doing. */
  let driving = false, drove = false;
  /** The boat you are in, the same way. */
  let sailing: Boat | null = null;
  /** What you go back to after looking at something else. */
  const onTheWay = (): Mode => driving ? "drive" : sailing ? "sail" : "walk";
  let doing: Doing = { do: "nothing" };

  // ---- Walking

  const held = new Set<string>();
  let route: Spot[] = [], after: (() => void) | null = null, stuck = 0;
  const looking = { ...WALK, reach: BEHIND.reach, since: 99, at: new Vector3(), /** Where the person was last put down. */ from: new Vector3() };
  /** Which way is up on the keys. It stays put while the camera swings round by itself, so a straight walk stays straight. */
  let north = 0;
  let onPodium = false, walked = false;

  const halt = () => { route = []; after = null; };
  function wander(to: Spot, then: (() => void) | null = null) {
    stand();
    // Far out at sea there is no map, and nothing to walk round.
    const mapped = ({ x, z }: Spot) => x > 1 && z > 1 && x < town.w - 1 && z < town.d - 1;
    route = mapped(person.at) && mapped(to) ? findPath({ w: town.w, d: town.d, tall: world.tall, level: town.ground.level }, person.at, to) : [{ x: to.x, z: to.z }];
    after = then;
    stuck = 0;
    if (!route.length) { const done = after; halt(); done?.(); }
  }
  world.onStep = (seconds) => {
    let x = 0, z = 0;
    for (const code of held) { const [kx, kz] = KEYS[code] ?? [0, 0]; x += kx; z += kz; }
    const { pedals } = race.car;
    pedals.gas = mode === "drive" ? -z : 0; pedals.steer = mode === "drive" ? -x : 0; pedals.slide = mode === "drive" && held.has("Space");
    if (mode !== "map" || !driving) race.step(seconds);
    if (sailing) { sailing.pedals.gas = mode === "sail" ? -z : 0; sailing.pedals.steer = mode === "sail" ? -x : 0; }
    fleet.step(seconds, sailing);
    if (driving || sailing) return;
    if (skid.left > 0) {
      skid.left -= seconds;
      person.want.copy(skid.way).multiplyScalar(SKID.all - skid.left < SKID.goes ? SKID.fast : 0);
    } else if (x || z) {
      halt();
      const l = Math.hypot(x, z);
      person.want.set((x * Math.cos(north) + z * Math.sin(north)) / l, 0, (z * Math.cos(north) - x * Math.sin(north)) / l);
    } else if (route[0]) {
      const to = route[0], dx = to.x - person.at.x, dz = to.z - person.at.z, far = Math.hypot(dx, dz), last = route.length === 1;
      if (far < (last ? 0.5 : 1)) { route.shift(); if (!route.length) { const done = after; halt(); done?.(); } }
      person.want.set(dx, 0, dz).divideScalar(Math.max(far, 0.01)).multiplyScalar(last ? Math.min(1, far / 2 + 0.25) : 1);
      stuck = person.speed < 1.5 ? stuck + seconds : 0;
      if (stuck > 0.45 && stuck < 0.47) person.jump();
      if (stuck > 1.6) { const done = after; halt(); if (Math.hypot(dx, dz) < 6) done?.(); }
    } else person.want.set(0, 0, 0);
    person.step(seconds);
  };
  person.onStride = () => clicks.step(person.at.x);
  person.onLand = (hard) => { figure.land(hard); clicks.land(hard, person.at.x); };

  /** The nearest spot with room to stand. */
  function clear({ x, z }: Spot): Spot {
    const free = (i: number, j: number) => i > 1 && j > 1 && i < town.w - 1 && j < town.d - 1 && ![-1, 0, 1].some((a) => [-1, 0, 1].some((b) => world.tall(Math.floor(i) + a, Math.floor(j) + b)));
    for (let r = 0; r < 26; r += 1) for (let a = 0; a < Math.max(1, r * 6); a++) { const t = Math.PI / 2 + (a / Math.max(1, r * 6)) * Math.PI * 2, i = x + Math.cos(t) * r, j = z + Math.sin(t) * r; if (free(i, j)) return { x: i, z: j }; }
    return town.start;
  }
  /** Puts the person down somewhere, in pieces that find each other. */
  function drop(where: Spot) {
    const at = clear(where);
    halt();
    seat = null;
    person.frozen = mode === "map";
    person.teleport({ ...at, y: floorAt(at) });
    figure.root.visible = true;
    if (!still) figure.assemble();
    clicks.pop(8, at.x);
    looking.at.copy(person.at);
    looking.from.copy(person.at);
  }
  function boot(power = 0.6) {
    if (mode !== "walk" || !figure.whole) return;
    figure.boot();
    setTimeout(() => { if (match.kick(person.at, person.way, power)) return; world.boot(person.at, person.way); folk.startle(person.at, 7, 4); }, 90);
  }
  /** Seconds the foot has been drawn back for, or nothing if it isn't. A ball gets a kick with some power behind it, everything else just gets booted. */
  let winding: number | null = null;
  const force = () => Math.min(1, (winding ?? 0) / WINDS);
  function windUp() { if (mode !== "walk" || !figure.whole || seat) return; if (match.playing || match.near(person.at, 5)) winding = 0; else boot(); }
  function relax() { if (winding === null) return; winding = null; options.onPower(null, 0, 0); }
  function letFly() { if (winding === null) return; const power = force(); relax(); boot(power); }
  function pass() { figure.boot(); setTimeout(() => match.give(), 90); }
  /** Going in feet first: which way, and how long until he is up again. */
  const skid = { left: 0, way: new Vector3() };
  function slideIn() { const way = match.tackle(); if (!way) return; halt(); relax(); skid.left = SKID.all; skid.way.copy(way); clicks.land(26, person.at.x); }
  match.onTouch = (hard, x) => { if (Math.hypot(x - seen.x, MIDDLE.z - seen.z) < 90) clicks.knock(4 + hard * 0.5, 30, x); };
  /** Until when the commentator is still on about the last thing. Only something big cuts him off. */
  let talking = 0;
  match.onMoment = (moment, at) => {
    const here = Math.hypot(at.x - seen.x, at.z - seen.z) < 80;
    const glad = moment.what === "goal" && moment.own === (moment.by.side === "away");
    if (glad) { folk.startle({ x: PITCH.x, z: MIDDLE.z }, 80, 3.4, 60); if (here) for (let i = 0; i < 4; i++) setTimeout(() => { confetti.burst(at.clone().setY(3), still ? 0 : 30, 1.1); clicks.chime(5 + i, at.x); }, i * 190); }
    if (!here || mode !== "walk") return;
    if (moment.what === "robbed") { rig.jolt(0.25); figure.land(16); relax(); }
    const line = commentary(moment);
    if (!line || (!line.big && last < talking)) return;
    talking = last + (line.big ? 2600 : 1700);
    options.onShout(line.text, glad);
  };
  function jump() { if (mode === "walk" && !person.frozen) { if (person.grounded) clicks.jump(person.at.x); person.jump(); } }

  // ---- Sitting

  let seat: Seat | null = null;
  /** The nearest free seat you could drop into, if it is still standing. */
  function seatNear(): Seat | null {
    const [best] = town.seats.map((s) => ({ s, far: Math.hypot(s.x - person.at.x, s.z - person.at.z) })).filter(({ far }) => far < 3.6).sort((a, b) => a.far - b.far);
    if (!best) return null;
    const { s } = best, hit = world.ray(new Vector3(s.x, s.y * PLATE + 1.6, s.z), new Vector3(0, -1, 0), (b) => b?.where.at === "set", 2.4);
    return hit && Math.abs(hit.point.y - s.y * PLATE) < 0.5 ? s : null;
  }
  function sit() {
    const to = seatNear();
    if (!to) return;
    halt(); held.clear();
    seat = to;
    person.teleport({ x: to.x, y: to.y * PLATE - 1.2, z: to.z });
    person.facing = to.facing; person.frozen = true;
    clicks.snap(4, to.x);
  }
  /** Up again, a step in front of it. */
  function stand() {
    if (!seat) return;
    // In front of it, unless that is a bar counter.
    const { x, z, facing } = seat, spot = (by: number) => ({ x: x + Math.sin(facing) * by, z: z + Math.cos(facing) * by }), roomy = ({ x, z }: Spot) => ![-1, 0, 1].some((a) => [-1, 0, 1].some((b) => world.tall(Math.floor(x) + a, Math.floor(z) + b)));
    const at = clear([spot(2.4), spot(-2.4)].find(roomy) ?? spot(2.4));
    person.teleport({ ...at, y: floorAt(at) });
    person.frozen = false;
    seat = null;
    clicks.pop(4, at.x);
  }

  // ---- Sailing

  function board(boat: Boat) {
    halt(); held.clear();
    sailing = boat;
    fleet.seat(figure.root, boat);
    rig.unwind();
    chasing.yaw = rig.yaw; chasing.caught = 0; chasing.at.copy(person.at);
    clicks.pop(6, boat.at.x);
    become("sail");
  }
  /** Back on the pier or the beach if there is one to step on to, and over the side if there isn't. */
  function ashore() {
    if (!sailing) return;
    const { at, facing } = sailing, { pier } = town, side = [1, -1].map((s) => ({ x: at.x + Math.cos(facing) * 5 * s, z: at.z - Math.sin(facing) * 5 * s }));
    let land: Spot | null = null;
    for (let r = 4; r < 17 && !land; r++) for (let a = 0; a < 24 && !land; a++) { const x = at.x + Math.cos(a / 24 * Math.PI * 2) * r, z = at.z + Math.sin(a / 24 * Math.PI * 2) * r; if (town.ground.level(Math.floor(x), Math.floor(z)) && !world.tall(Math.floor(x), Math.floor(z))) land = { x, z }; }
    const jetty = { x: pier.x + pier.w / 2, z: Math.max(pier.z + 3, Math.min(pier.z + pier.d - 3, at.z)) }, onPier = Math.hypot(jetty.x - at.x, jetty.z - at.z) < 13;
    const out = onPier ? jetty : land ? clear(land) : side.find(({ x, z }) => world.water(x, z)) ?? side[0]!;
    sailing = null;
    stage.add(figure.root);
    person.teleport({ ...out, y: (onPier ? pier.y * PLATE : floorAt(out)) + 1.4 });
    person.frozen = false;
    person.facing = facing;
    looking.yaw = 0; looking.at.copy(person.at);
    rig.unwind(); rig.hold = 5.2;
    clicks.pop(5, out.x);
  }
  for (const boat of fleet.boats) boat.onHit = (hard) => { if (boat !== sailing) return; clicks.knock(hard, 24, boat.at.x); clicks.land(hard * 2, boat.at.x); rig.jolt(Math.min(0.6, hard * 0.02)); };
  sights.bridge.onMove = (opening) => { const x = BRIDGE.x + BRIDGE.long / 2; if (opening) clicks.beep(true); for (let i = 0; i < 8; i++) setTimeout(() => clicks.knock(8, 20, x), 120 + i * 210); };
  const ring = () => { clicks.bell(TOWER.x + 6); folk.startle({ x: TOWER.x + 6, z: TOWER.z + 14 }, 40, 2); };
  sights.clock.onHour = ring;
  ride.onClack = (at) => { const far = Math.hypot(at.x - seen.x, at.z - seen.z); if (far < 60) clicks.knock(9 * (1 - far / 60), 3, at.x); };
  ride.onCrash = (at) => { for (let i = 0; i < 6; i++) setTimeout(() => clicks.knock(26, 6 + i * 3, at.x), i * 60); if (at.distanceTo(seen) < 90) rig.jolt(0.8); folk.startle(at, 60, 4); };

  /** How deep in the water you are, from 0 to 1, and how far you swam since the last bit of foam. */
  let wet = 0, swum = 0, airborne = false;
  const DEEP = 5;
  /** The beach goes down gently: the further from land, the deeper, up to a few studs out. */
  function depth({ x, z }: Spot): number {
    let near = DEEP;
    for (let j = Math.floor(z - DEEP); j <= z + DEEP; j++) for (let i = Math.floor(x - DEEP); i <= x + DEEP; i++) if (town.ground.level(i, j)) near = Math.min(near, Math.hypot(Math.max(i - x, 0, x - i - 1), Math.max(j - z, 0, z - j - 1)));
    const t = near / DEEP;
    return t * t * (3 - 2 * t);
  }
  function swim(seconds: number) {
    const { at, facing, speed } = person, low = at.y < 0.75, goal = low ? depth(at) : 0;
    wet += (goal - wet) * (1 - Math.exp(-(goal > wet ? 7 : 10) * seconds));
    if (wet < 0.002) wet = 0;
    // Nobody is as quick with a ball at his feet.
    person.pace = (1 - wet * 0.45) * (match.carrying ? 0.86 : 1) * (1 + (tall - 1) * 0.15);
    // Off the pier with a splash. Walking in from the beach doesn't make one.
    if (low && airborne && goal > 0.5) { clicks.splash(at.x); for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; fleet.foam.add(at.x + Math.cos(a), at.z + Math.sin(a), Math.cos(a) * 8, Math.sin(a) * 8, 0.75, 1.1); } }
    airborne = !low && !person.grounded;
    if (wet > 0.3 && (swum += speed * seconds) > 1.7) {
      swum = 0;
      for (const side of [-1, 1]) fleet.foam.add(at.x + side * 1.5 * Math.cos(facing) - Math.sin(facing) * 1.2, at.z - side * 1.5 * Math.sin(facing) - Math.cos(facing) * 1.2, Math.cos(facing) * side * 1.8, -Math.sin(facing) * side * 1.8, 0.45 + wet * 0.15, 1.3);
    }
  }

  // ---- Driving

  const chasing = { yaw: 0, at: new Vector3(), /** How much it has caught up since you got in. */ caught: 0 };
  function getIn() {
    if (!arrived || driving) return;
    halt(); held.clear();
    driving = drove = true;
    race.model.seat(figure.root);
    race.drive(true);
    rig.unwind();
    chasing.yaw = rig.yaw; chasing.caught = 0; chasing.at.copy(person.at);
    clicks.pop(6, race.car.at.x);
    become("drive");
  }
  /** Gets out on whichever side there is room, and leaves the car where it is. */
  function getOut() {
    if (!driving) return;
    race.fix();
    driving = false;
    race.drive(false);
    clicks.engine(false);
    stage.add(figure.root);
    const { at, facing } = race.car, out = clear({ x: at.x + Math.cos(facing) * 5, z: at.z - Math.sin(facing) * 5 });
    person.teleport({ ...out, y: Math.max(floorAt(out), at.y) + 0.2 });
    person.facing = facing;
    person.jump();
    looking.yaw = 0; looking.at.copy(person.at);
    rig.unwind(); rig.hold = 5.2;
    options.onDash(null);
  }
  /** Everybody back to the grid for another one. */
  function again() { if (!driving) return; race.line(); race.drive(true); chasing.caught = 0; }
  race.car.onHit = (at, way, hard) => {
    world.ram(at, way, { blow: 50 + hard * 2.6, reach: 2.6 + hard * 0.03, most: Math.min(34, 8 + Math.floor(hard * 0.5)), fling: 0.7 + hard / 60 });
    folk.startle(at, 16, 4);
    clicks.land(hard, at.x); rig.jolt(Math.min(1.1, hard * 0.018));
    race.crash(hard);
  };
  /** Thrown out of the car, and flying. */
  let thrown: { p: Vector3; v: Vector3; facing: number } | null = null;
  race.onWreck = (at, going) => {
    thrown = { p: at.clone().add(new Vector3(0, 1.5, 0)), v: going.clone().multiplyScalar(0.45).setY(25), facing: race.car.facing };
    stage.add(figure.root);
    for (let i = 0; i < 7; i++) setTimeout(() => clicks.knock(12 + Math.random() * 20, 4 + i * 3, at.x), i * 55);
    clicks.land(60, at.x); rig.jolt(1.2);
    confetti.burst(at, still ? 0 : 16, 0.8);
    folk.startle(at, 30, 3);
  };
  race.onMend = () => { thrown = null; race.model.seat(figure.root); if (!still) figure.assemble(); clicks.pop(8, race.car.at.x); chasing.caught = Math.min(chasing.caught, 0.35); };
  race.onBump = (hard) => { clicks.knock(hard, 24, race.car.at.x); rig.jolt(0.25); };
  race.onLight = (n) => clicks.beep(n === 0);
  race.onLap = (time, record, finished) => {
    clicks.chime(record ? 9 : 4, race.car.at.x);
    if (record || finished) for (let i = 0; i < (finished === 1 ? 6 : 2); i++) setTimeout(() => confetti.burst(race.car.at.clone().setY(race.car.at.y + 2), still ? 0 : 40, 1.1), i * 260);
    if (finished) folk.startle(race.car.at, 90, 3);
    options.onLap(time, record, finished);
  };

  /** The place you are at, if you are at one. */
  function nearest(): Near | null {
    const { x, z } = person.at, within = (to: Spot, far: number) => Math.hypot(to.x - x, to.z - z) < far;
    if (race.car.at.distanceTo(person.at) < 7.5) return "car";
    if (seat || seatNear()) return "seat";
    if (fleet.near(person.at, ABOARD)) return "boat";
    if (match.chance) return match.chance;
    // In the team a loose ball is as good as yours. Off the pitch all you can do is boot it.
    if (!match.playing && match.near(person.at)) return "ball";
    if (within(ride.lever, 4.6)) return "lever";
    if (within({ x: TOWER.x + 6, z: TOWER.z + 14 }, 8)) return "bell";
    let best: SetId | null = null, least = NEAR;
    for (const [id, door] of town.doors) {
      const far = Math.hypot(door.x - person.at.x, door.z - person.at.z), lot = id === "about" ? undefined : town.lots.get(id), box = lot ? { x0: lot.x, x1: lot.x + BLOCK.w, z0: lot.z, z1: lot.z + BLOCK.d } : rooms.get(id)!;
      const inside = person.at.x > box.x0 - 1 && person.at.x < box.x1 + 1 && person.at.z > box.z0 - 1 && person.at.z < box.z1 + 1;
      if (inside) return id;
      if (far < least) { least = far; best = id; }
    }
    return best;
  }
  /** Does whatever there is to do here, or stops doing it. */
  // ---- The easter egg: knock the whole name down and he grows

  const big = new Super(world.bricks);
  /** How big he is right now, and how big the camera thinks he is, which catches up smoothly. */
  let grown = 1, tall = 1;
  big.onStart = () => {
    for (let i = 0; i < 8; i++) setTimeout(() => clicks.chime(i, person.at.x), i * 95);
    for (let i = 0; i < 3; i++) setTimeout(() => confetti.burst(person.at.clone().setY(person.at.y + 6 + i * 4), still ? 0 : 40, 1.2), i * 180);
    folk.startle(person.at, 40, 4);
    options.onShout("Super Johnmicheal!", true);
  };
  big.onEnd = () => { for (let i = 0; i < 5; i++) setTimeout(() => clicks.chime(8 - i * 2, person.at.x), i * 80); };

  function use() {
    // A giant doesn't fit in the car, or on a bench.
    if (big.on && mode === "walk") return;
    if (mode === "drive") { getOut(); become("walk"); return; }
    if (mode === "sail") { ashore(); become("walk"); return; }
    if (mode !== "walk" || !figure.whole) return;
    if (seat) { stand(); return; }
    switch (nearest()) {
      case "car": getIn(); break;
      case "seat": sit(); break;
      case "boat": board(fleet.near(person.at, ABOARD)!); break;
      case "lever": ride.pull(); clicks.snap(6, person.at.x); clicks.beep(true); break;
      case "bell": ring(); break;
      case "ball": boot(); break;
      case "pass": pass(); break;
      case "tackle": slideIn(); break;
      case "call": match.call(); figure.wave(); clicks.pop(2, person.at.x); break;
    }
  }
  function pickUp() {
    const at = gold.touch(person.at);
    if (!at) return;
    clicks.chime(gold.count - 1, at.x);
    confetti.burst(at, still ? 0 : 14, 0.55);
    if (gold.count === gold.all) for (let i = 0; i < 5; i++) setTimeout(() => { confetti.burst(person.at, still ? 0 : 44); clicks.chime(8 + i, person.at.x); }, 350 + i * 420);
  }

  // Bricks shifted for show: a model pulled apart by its booklet, or a brick straining under a finger.
  const apart = { now: 0, goal: 0, high: 0, set: null as SetId | null, by: new Map<Brick, Vector3>() };
  let angle: Angle = ANGLES[0]!;
  const strain = { by: new Vector3(), goal: new Vector3(), group: new Set<Brick>() as ReadonlySet<Brick> };
  const nudge = (b: Brick): Shift | undefined => {
    const a = apart.by.get(b);
    if (a) return { by: a.clone().multiplyScalar(apart.now), apart: apart.now > 0.01 };
    return strain.group.has(b) && b.where.at === "set" ? strain : opening?.shift(b);
  };
  function pullApart(set: SetId | null) {
    for (const b of apart.by.keys()) b.moved = true;
    apart.by.clear();
    apart.set = set;
    apart.now = apart.goal = 0;
    if (!set) return;
    const mine = world.bricks.filter((b) => b.from === set), box = rooms.get(set)!;
    const levels = [...new Set(mine.map((b) => (b.home as { cell: Part }).cell.y))].sort((a, b) => a - b), floor = levels[0]!;
    const gap = Math.min(1.7, 18 / levels.length), cx = (box.x0 + box.x1) / 2, cz = (box.z0 + box.z1) / 2;
    apart.high = gap * (levels.length - 1);
    for (const b of mine) {
      const { cell } = b.home as { cell: Part }, out = cell.y === floor ? 0 : SPREAD;
      apart.by.set(b, new Vector3((cell.x + cell.w / 2 - cx) * out, levels.indexOf(cell.y) * gap, (cell.z + cell.d / 2 - cz) * out));
    }
  }

  // ---- Looking

  function lookHome() {
    const { pier } = town, east = LIVERPOOL.x + LIVERPOOL.w;
    const points = [new Vector3(3, 0, 3), new Vector3(3, 0, 196), new Vector3(pier.x, 0, pier.z + pier.d), new Vector3(east, 0, 3), new Vector3(east, 0, 176),new Vector3(title.x0, title.y1 * PLATE, title.z0), new Vector3(title.x1, title.y1 * PLATE, title.z0)];
    rig.go(rig.aim(points, { ...HOME, insets }));
    rig.rememberFar();
  }
  /** The nicest angle on a place that nothing else stands in the way of. */
  function clearest(set: SetId): Angle {
    const mine = town.sets.get(set)!.map(middle), points = corners(rooms.get(set)!);
    const others = [...town.sets].filter(([id]) => id !== set).map(([, parts]) => ({ all: boundsOf({ ...parts[0]!, ...(() => { const b = boxOf(parts); return { x: b.x0, y: b.y0, z: b.z0, w: b.x1 - b.x0, h: b.y1 - b.y0, d: b.z1 - b.z0 }; })() }), parts: parts.map(boundsOf) }));
    const angles = set === "about" ? FACING : ANGLES;
    let best = angles[0]!, least = Infinity;
    angles.forEach((a, i) => {
      const { eye } = rig.aim(points, { ...a, insets });
      const hidden = mine.filter((to) => { const ray = new Ray(eye, to.clone().sub(eye).normalize()); return others.some(({ all, parts }) => ray.intersectsBox(all) && parts.some((b) => ray.intersectsBox(b))); }).length / mine.length;
      if (hidden + i * 0.015 < least) { least = hidden + i * 0.015; best = a; }
    });
    return best;
  }
  function lookAt(set: SetId) {
    const { x0, x1, y0, y1, z0, z1 } = rooms.get(set)!, wide = apart.goal * SPREAD / 2;
    const box = { x0: x0 - (x1 - x0) * wide, x1: x1 + (x1 - x0) * wide, y0, y1: y1 + (apart.goal * apart.high) / PLATE, z0: z0 - (z1 - z0) * wide, z1: z1 + (z1 - z0) * wide };
    rig.go(rig.aim(corners(box), { ...angle, insets, fill: set === "about" ? "width" : "both" }));
  }

  function become(next: Mode, set: SetId | null = null) {
    light(null); pointAt(null);
    if (set !== focus) pullApart(set);
    mode = next;
    focus = set;
    person.frozen = mode === "map" || driving || sailing !== null || seat !== null;
    if (mode !== "walk") { held.clear(); relax(); skid.left = 0; }
    if (mode !== "drive") clicks.engine(false);
    if (mode !== "drive" && mode !== "sail") rig.hold = 5.2;
    if (mode === "map") lookHome();
    if (mode === "read" && set) { world.build((b) => b.from === set, 0.35); angle = clearest(set); lookAt(set); }
    if (mode === "walk") looking.at.copy(person.at);
    if (still) { world.hurry(); if (mode === "walk") { seen.copy(person.at); follow(1); } rig.jump(); }
  }

  // ---- Hands

  const pick = (x: number, y: number) => { const { from, along } = rig.through(x, y); return world.ray(from, along, () => true); };
  function light(set: SetId | null) { if (set !== lit) { lit = set; stage.light(set); } }
  /** What the pointer is on, on the map, as far as anybody has been told. */
  let pointedAt: Over | null = null;
  function pointAt(next: Over | null) { if (next?.kind !== pointedAt?.kind || next?.id !== pointedAt?.id) { pointedAt = next; options.onHover(next); } }
  /** The sights that aren't places, by where on the ground the pointer is. */
  function sightAt({ x, z }: Spot): Over | null {
    const inside = (b: { x: number; z: number; w: number; d: number }, by = 0) => x > b.x - by && x < b.x + b.w + by && z > b.z - by && z < b.z + b.d + by;
    const sight: Sight | null = inside(LIVERPOOL) ? "anfield" : inside(LONDON) || inside({ x: BRIDGE.x, z: BRIDGE.z, w: BRIDGE.long, d: BRIDGE.wide }) ? "london"
      : inside(town.pier, 2) ? "pier" : x > 0 && x < LIVERPOOL.x - 20 && trackAt({ x, z }).far < HALF + 1.5 ? "track" : null;
    return sight && { kind: "sight", id: sight };
  }

  function carry(x: number, y: number) {
    if (doing.do !== "carry") return;
    const { hand } = doing, { from, along } = rig.through(x, y);
    const hit = world.ray(from, along, (b) => !b || b.where.at === "set");
    if (!hit) return;
    // Pointing at the side of a brick means the cell next to it, so step back out of the wall.
    const at = hit.point.clone().addScaledVector(hit.normal, Math.abs(hit.normal.y) > 0.5 ? 0 : 0.6), onPlate = hit.point.y > -0.2;
    doing.spot = onPlate && !world.flying ? world.findSpot(hand, at.x, Math.max(0, at.y - 0.2), at.z) : null;
    const landing = doing.spot?.cells.get(hand.brick), high = landing ? (landing.y + landing.h / 2) * PLATE + 2.1 : Math.max(at.y, 0) + 3;
    // Along the line of sight, so the brick stays under the pointer however high it is.
    hand.target.copy(rig.onLevel(x, y, high));
    if (landing) hand.target.lerp(new Vector3(landing.x + landing.w / 2, high, landing.z + landing.d / 2), 0.55);
    const time = performance.now();
    doing.trail.push({ at: rig.onLevel(x, y, 4), time });
    while (doing.trail.length > 2 && time - doing.trail[0]!.time > 90) doing.trail.shift();
    stage.ghost(doing.spot);
  }
  function letGo() {
    if (doing.do !== "carry") return;
    const { spot, trail } = doing, first = trail[0]!, last = trail.at(-1)!, rested = performance.now() - last.time > 60;
    const speed = last.at.clone().sub(first.at).divideScalar(Math.max(0.016, (last.time - first.time) / 1000));
    if (!rested && speed.length() > THROW) { speed.clampLength(0, 130); world.release(speed.setY(4 + speed.length() * 0.1)); }
    else if (spot) world.press(spot);
    else world.release();
    stage.ghost(null);
  }

  let pointer = { x: 0, y: 0 };
  const point = (e: PointerEvent | WheelEvent) => { const r = canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

  /** What the cursor is doing. Its pictures are in the page's styles. */
  const hand = (does: "press" | "grab" | "hold" | null) => { if (does) canvas.dataset.cursor = does; else delete canvas.dataset.cursor; };

  function down(e: PointerEvent) {
    clicks.wake();
    if (!arrived) { opening?.skip(); return; }
    if (mode === "drive" || mode === "sail") return;
    const { x, y } = pointer = point(e);
    canvas.setPointerCapture(e.pointerId);
    if (doing.do === "carry") { if (e.button === 2) turn(); return; }
    doing = e.button ? { do: "orbit", x, y } : { do: "press", brick: pick(x, y)?.brick ?? null, x, y };
  }
  function move(e: PointerEvent): void {
    const { x, y } = pointer = point(e);
    switch (doing.do) {
      case "nothing": {
        const brick = arrived && mode !== "drive" && mode !== "sail" ? pick(x, y)?.brick : undefined;
        // A place is somewhere to go. Anything else that is a brick is something to pick up.
        hand(brick?.where.at === "set" && brick.from ? "press" : brick && mode !== "map" ? "grab" : null);
        light(mode === "map" && brick?.where.at === "set" ? brick.from : null);
        pointAt(mode === "map" && arrived ? (brick?.where.at === "set" && brick.from ? { kind: "place", id: brick.from } : sightAt(rig.onLevel(x, y, 1.2))) : null);
        return;
      }
      case "press": {
        if (Math.hypot(x - doing.x, y - doing.y) < SLOP) return;
        light(null);
        const { brick } = doing;
        if (!brick || brick.where.at === "air") {
          doing = mode === "map" ? { do: "pan", held: rig.onLevel(doing.x, doing.y, 0, "goal") } : { do: "orbit", x: doing.x, y: doing.y };
          hand("hold");
          return move(e);
        }
        const group = world.lifted(brick), studs = world.hold(brick, group);
        doing = { do: "pull", brick, group, x: doing.x, y: doing.y, needs: studs ? 16 + Math.min(34, studs * 2.2) : 0 };
        strain.group = group;
        hand("hold");
        return move(e);
      }
      case "pull": {
        const far = Math.hypot(x - doing.x, y - doing.y);
        if (far < doing.needs) {
          const from = rig.onLevel(doing.x, doing.y, doing.brick.p.y), to = rig.onLevel(x, y, doing.brick.p.y);
          strain.goal.copy(to.sub(from).multiplyScalar(0.09)).setY(0.16).multiplyScalar(far / doing.needs);
          return;
        }
        strain.goal.set(0, 0, 0); strain.by.set(0, 0, 0);
        if (apart.now > 0.01) pullApart(apart.set);
        const hand = world.grab(doing.brick);
        doing = hand ? { do: "carry", hand, spot: null, trail: [] } : { do: "nothing" };
        return carry(x, y);
      }
      case "carry": return carry(x, y);
      case "pan": return rig.pan(doing.held, x, y);
      case "orbit": {
        const dx = x - doing.x, dy = y - doing.y;
        if (mode === "walk") { north = looking.yaw -= dx * 0.006; looking.pitch = Math.max(0.2, Math.min(1.2, looking.pitch + dy * 0.004)); } else rig.orbit(dx, dy);
        doing = { do: "orbit", x, y };
      }
    }
  }
  function click(brick: Brick | null, x: number, y: number) {
    if (brick?.where.at === "loose" && !brick.from) { const { body } = brick.where.clump; body.applyImpulse({ x: 0, y: body.mass() * 22, z: 0 }, true); return; }
    if (mode === "read") { if (!brick?.from) options.onRead(null); else if (brick.from !== focus) options.onRead(brick.from); return; }
    const set = brick?.from ?? null, to = set ? town.doors.get(set)! : rig.onLevel(x, y, brick ? 1.2 : 1.4);
    if (mode === "map") { getOut(); ashore(); become("walk"); drop(set || floorAt(to) > 0.4 ? to : town.start); return; }
    wander(to, set ? () => options.onRead(set) : null);
  }
  function up(e: PointerEvent) {
    const was = doing;
    if (was.do === "carry") letGo();
    strain.goal.set(0, 0, 0);
    hand(null);
    doing = { do: "nothing" };
    if (was.do === "press" && e.type === "pointerup") click(was.brick, was.x, was.y);
  }
  function turn() { if (world.hand) { world.hand.turn = (world.hand.turn + 1) % 4; carry(pointer.x, pointer.y); } }
  function wheel(e: WheelEvent) {
    e.preventDefault();
    const by = Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * (e.ctrlKey ? 0.012 : 0.0028)), { x, y } = point(e);
    if (mode === "walk" || mode === "drive" || mode === "sail") looking.reach = Math.max(BEHIND.near, Math.min(BEHIND.far, looking.reach * by)); else rig.zoom(by, x, y);
  }

  const typing = (e: KeyboardEvent) => e.metaKey || e.ctrlKey || e.altKey || e.target instanceof HTMLInputElement || panelHas(e.target);
  function keydown(e: KeyboardEvent) {
    if (typing(e)) return;
    clicks.wake();
    if (!arrived) { if (KEYS[e.code] || e.code === "Space" || e.code === "Enter") opening?.skip(); return; }
    if (KEYS[e.code]) {
      e.preventDefault();
      if (mode === "read") options.onRead(null);
      if (mode === "map") { become(onTheWay()); if (!figure.root.visible) drop(town.start); }
      if (mode === "walk") stand();
      if (!held.has(e.code)) north = looking.yaw;
      held.add(e.code);
    }
    if (e.code === "Space" && !(e.target instanceof HTMLButtonElement)) {
      if (mode === "walk") { e.preventDefault(); stand(); jump(); }
      if (mode === "drive") { e.preventDefault(); held.add(e.code); }
    }
    if (e.repeat) return;
    if (e.code === "KeyF") { if (mode === "drive" || mode === "sail") { clicks.horn(mode === "sail"); folk.startle(person.at, 26, 2.4); } else windUp(); }
    // Back to the grid for another one.
    if (e.code === "KeyR") { if (mode === "drive") again(); else turn(); }
  }
  const keyup = (e: KeyboardEvent) => { if (held.delete(e.code)) north = looking.yaw; if (e.code === "KeyF") letFly(); };
  const blur = () => { held.clear(); relax(); };
  const menu = (e: Event) => e.preventDefault();

  const listeners: [EventTarget, string, (e: never) => void, AddEventListenerOptions?][] = [
    [canvas, "pointerdown", down], [canvas, "pointermove", move], [canvas, "pointerup", up], [canvas, "pointercancel", up], [canvas, "pointerleave", () => { pointAt(null); light(null); }], [canvas, "wheel", wheel, { passive: false }], [canvas, "contextmenu", menu],
    [window, "keydown", keydown], [window, "keyup", keyup], [window, "blur", blur], [document, "visibilitychange", () => { clicks.hush(document.hidden); governor.rest(); }],
  ];
  for (const [target, name, listener, how] of listeners) target.addEventListener(name, listener as EventListener, how);

  // ---- The clock

  let last = performance.now(), frame = 0, tick = 0, told = "", mended = 0;
  /** How far down the camera has to look, and how far down it looks by now. */
  let needed = WALK.pitch, over = WALK.pitch, cosy = 1;
  const seen = new Vector3(), head = new Vector3();

  /** Whether you are at the match, how far the camera has gone over to showing it, and where it points when it does. */
  let playing = false, telly = 0;
  const pitchSide = new Vector3();

  function follow(seconds: number) {
    const ease = 1 - Math.exp(-7 * seconds), ahead = new Vector3(seen.x + person.want.x * 3.2, seen.y * 0.75, seen.z + person.want.z * 3.2);
    looking.at.lerp(ahead, ease);
    playing = !seat && atTheMatch(seen, playing);
    if (doing.do === "orbit") looking.since = 0;
    if (tuning.homing) homeward(looking, seconds, { moving: person.speed > 1, calling: playing, pitch: WALK.pitch });
    const shot = matchShot(seen, match.spot, rig.camera.aspect);
    if (telly < 0.01) pitchSide.set(shot.x, shot.reach, shot.z); else pitchSide.lerp(ahead.set(shot.x, shot.reach, shot.z), 1 - Math.exp(-1.8 * seconds));
    telly += ((playing ? 1 : 0) - telly) * (1 - Math.exp(-2.4 * seconds));
    // Up quickly, so you never lose sight of the person, and down again in your own time.
    const pitch = looking.pitch + (shot.pitch - WALK.pitch) * telly;
    if (tick % 4 === 0) needed = lowest({ yaw: looking.yaw, pitch, reach: looking.reach }, person.speed > 1);
    over += (needed - over) * (1 - Math.exp(-(needed > over ? 4.5 : 1.3) * seconds));
    rig.lens(WIDE, seconds);
    // Comes closer when you sit down, and stands back over in England, where everything is taller.
    cosy += ((seen.x > LIVERPOOL.x ? (seat ? 0.95 : 1.42) : seat ? 0.62 : 1) - cosy) * (1 - Math.exp(-2.4 * seconds));
    // Five times the size needs the camera a good way further back to fit him in, and it looks at his chest, not his knees.
    tall += (grown - tall) * (1 - Math.exp(-5 * seconds));
    const near = looking.reach * cosy * (1 + (tall - 1) * 0.42), reach = near + ((pitchSide.y * looking.reach) / BEHIND.reach - near) * telly;
    rig.follow(looking.at.clone().setY(looking.at.y + 2.4 * tall + near * BEHIND.above).lerp(ahead.set(pitchSide.x, 2, pitchSide.z), telly), { yaw: looking.yaw, pitch: Math.max(over, pitch) }, reach);
  }
  /** Behind the car, looking down the road. It pulls back and sees wider the faster you go, and swings round a little late. */
  function chase(seconds: number) {
    const { car } = race, fast = Math.min(1, Math.abs(car.speed) / 66), behind = car.facing + Math.PI, off = Math.atan2(Math.sin(behind - chasing.yaw), Math.cos(behind - chasing.yaw));
    chasing.caught = Math.min(1, chasing.caught + seconds * 0.8);
    chasing.yaw += off * (1 - Math.exp(-(1.8 + fast * 3.4) * seconds));
    const nose = new Vector3(Math.sin(car.facing), 0, Math.cos(car.facing)), reach = looking.reach * (0.72 + fast * 0.2), view = { yaw: chasing.yaw, pitch: CHASE, reach };
    chasing.at.lerp(seen.clone().addScaledVector(nose, 5 + fast * 9), 1 - Math.exp(-(5 + chasing.caught * 13) * seconds));
    if (tick % 3 === 0) needed = lowest(view, Math.abs(car.speed) > 1 && !race.wrecked);
    over += (needed - over) * (1 - Math.exp(-(needed > over ? 6 : 1.6) * seconds));
    rig.hold = 5.2 + chasing.caught * 36;
    rig.lens(WIDE + fast * 12, seconds);
    rig.follow(chasing.at.clone().setY(chasing.at.y + 2 + reach * 0.09), { yaw: chasing.yaw, pitch: Math.max(over, CHASE) }, reach);
  }
  /** The same behind a boat, only calmer, from higher up, and with more of the sea ahead in the picture. */
  function drift({ facing, speed }: Boat, seconds: number) {
    const fast = Math.min(1, Math.abs(speed) / 27), behind = facing + Math.PI, off = Math.atan2(Math.sin(behind - chasing.yaw), Math.cos(behind - chasing.yaw)), reach = looking.reach * (0.95 + fast * 0.16);
    chasing.caught = Math.min(1, chasing.caught + seconds * 0.5);
    chasing.yaw += off * (1 - Math.exp(-(0.5 + fast * 1.1) * seconds));
    chasing.at.lerp(new Vector3(seen.x + Math.sin(facing) * (5 + fast * 5), 0, seen.z + Math.cos(facing) * (5 + fast * 5)), 1 - Math.exp(-(3 + chasing.caught * 5) * seconds));
    if (tick % 4 === 0) needed = lowest({ yaw: chasing.yaw, pitch: CHASE, reach }, true);
    over += (needed - over) * (1 - Math.exp(-(needed > over ? 4 : 1.2) * seconds));
    rig.hold = 5.2 + chasing.caught * 10;
    rig.lens(WIDE + fast * 6, seconds);
    rig.follow(chasing.at.clone().setY(5 + reach * 0.09), { yaw: chasing.yaw, pitch: Math.max(over, CHASE) }, reach);
  }
  /** The flattest the camera can look down and still see you over whatever stands in front of you. */
  function lowest({ yaw, pitch: flattest, reach }: Angle & { reach: number }, moving: boolean): number {
    const side = new Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    // Trees and lamps only count once you stop behind one, or the camera would nod at every one you pass.
    const inTheWay = (b: Brick | undefined) => b?.where.at === "set" && (b.from !== null || !moving);
    for (let pitch = flattest; pitch < STEEPEST; pitch += 0.07) {
      const back = new Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      const hidden = [-1.5, 0, 1.5].filter((x) => { head.set(seen.x, seen.y + 3 * tall, seen.z).addScaledVector(side, x); return world.ray(head, back, inTheWay, reach); }).length;
      if (hidden < 2) return pitch;
    }
    return STEEPEST;
  }

  function run(time: number) {
    frame = requestAnimationFrame(run);
    const began = performance.now();
    // The first frame can be stamped a moment before the clock was started. The camera always keeps real time, so you can look round a world that has stopped.
    const long = Math.max(0, time - last), real = Math.min(0.05, long / 1000), seconds = tuning.paused ? 0 : real * tuning.speed;
    last = time;
    // Only kept for the developer panel, which empties it every quarter of a second.
    if (options.dev && gauge.frames.length < 600) gauge.frames.push(long);

    world.update(seconds);
    if (opening?.update(seconds)) opening = null;
    if (!arrived && !opening?.flying) land();
    race.update(seconds, world.blend, mode === "walk" && person.at.y < 4 ? person.at : null);
    if (driving) {
      const { car } = race;
      person.at.copy(car.at); person.was.copy(car.at);
      seen.lerpVectors(car.was, car.at, world.blend);
      if (thrown) {
        const { p, v } = thrown, floor = groundAt(p);
        v.y -= 62 * seconds; p.addScaledVector(v, seconds);
        const down = p.y <= floor && v.y < 0;
        if (down) { p.y = floor; v.set(v.x * Math.exp(-9 * seconds), 0, v.z * Math.exp(-9 * seconds)); } else thrown.facing += 7 * seconds;
        figure.update(seconds, { ...p, facing: thrown.facing, speed: 0, grounded: down, rising: v.y });
      } else figure.update(seconds, { x: 0, y: -0.72, z: 0.35, facing: 0, speed: 0, grounded: true, rising: 0, steering: car.steer });
      if (mode === "drive") {
        clicks.engine(!race.wrecked,Math.abs(car.speed), race.go ? car.pedals.gas : held.has("ArrowUp") || held.has("KeyW") ? 1 : 0, car.offTrack ? 0 : car.slip);
        if (tick % 3 === 0) options.onDash(race.dash);
      }
    } else if (sailing) {
      person.at.copy(sailing.at); person.was.copy(sailing.at);
      wet = 0;
      seen.lerpVectors(sailing.was, sailing.at, world.blend);
      figure.update(seconds, { x: 0, y: 0.9, z: -4.1, facing: 0, speed: 0, grounded: true, rising: 0, steering: sailing.steer });
    } else {
      seen.lerpVectors(person.was, person.at, world.blend);
      if (figure.root.visible) swim(seconds);
      const power = big.update(seconds);
      grown = power.size;
      figure.power(power.size, power.lit);
      figure.update(seconds, { x: seen.x, y: seen.y, z: seen.z, facing: person.facing, speed: person.frozen ? 0 : person.speed, grounded: person.grounded || person.frozen, rising: person.rising, sitting: seat !== null, swimming: wet, sliding: skid.left > 0.16, winding: winding === null ? 0 : force() });
    }
    fleet.update(seconds, world.blend, sailing);
    sights.update(seconds, sailing?.at ?? null);
    ride.update(seconds, mode === "walk" && !sailing && person.at.y < 5 ? person.at : null);
    // The track isn't made of the bricks that are pulled apart, so it goes up with the top of them.
    ride.root.position.y = apart.set === "braze" ? apart.now * apart.high : 0;
    if (mode === "walk") follow(real);
    if (mode === "drive") chase(real);
    if (mode === "sail" && sailing) drift(sailing, real);
    if (mode === "map" || mode === "read") rig.lens(WIDE, real);
    rig.update(real);
    if (seat) { const top = rig.onScreen(new Vector3(seen.x, seen.y + 5.9, seen.z)); options.onSeat(top.x, top.y); }
    if (winding !== null) { winding += seconds; const top = rig.onScreen(new Vector3(seen.x, seen.y + 6.1 * tall, seen.z)); options.onPower(force(), top.x, top.y); }
    folk.update(seconds, mode === "map" || driving || sailing ? null : person.at, driving && Math.abs(race.car.speed) > 5 ? { at: race.car.at, way: race.car.going.clone().setY(0).normalize() } : null, mode === "map" ? null : seen);
    match.update(seconds, mode === "walk" && !seat && figure.whole ? person : null);
    sky.update(seconds);
    arrow.update(seconds, race.car.at, arrived && !drove && mode === "walk" && race.car.at.distanceTo(person.at) > 9);

    if (Math.abs(apart.goal - apart.now) > 0.0005) { apart.now += (apart.goal - apart.now) * (1 - Math.exp(-14 * seconds)); for (const b of apart.by.keys()) b.moved = true; }
    if (strain.by.distanceTo(strain.goal) > 0.001) { strain.by.lerp(strain.goal, 1 - Math.exp(-30 * seconds)); for (const b of strain.group) b.moved = true; }

    // What the ground does when you stand on it.
    if (mode === "walk" && person.grounded) {
      if (paper.step(person.at)) clicks.ink(person.at.x);
      const { podium } = town, on = person.at.y > podium.y * PLATE - 0.2 && person.at.x > podium.x && person.at.x < podium.x + podium.w && person.at.z > podium.z && person.at.z < podium.z + podium.d;
      if (on && !onPodium) { confetti.burst(person.at, still ? 0 : 90); clicks.chime(7, person.at.x); }
      onPodium = on;
    }
    paper.update(seconds);
    confetti.update(seconds);
    gold.update(seconds, mode === "map" ? 1.7 : 1);
    marker.update(seconds, seen, mode === "map" && arrived && figure.root.visible);

    stage.sync(nudge);
    const { yaw, reach, middle: centre } = rig;
    // In front of whatever you are looking at as well as around it. Not until the name has landed, or it would fall from an empty sky.
    { const { position } = rig.camera, mid = mode === "map" || mode === "read" ? centre : seen; weather.update(seconds, position.clone().lerp(mid, 0.8), Math.min(300, position.distanceTo(mid)), arrived); }
    // From up there fog would hide the very thing you came to look at, so there is less of it.
    stage.weather(weather.look, rig.reach, mode === "map");
    clicks.rain(arrived ? weather.raining * (mode === "map" ? 0.5 : 1) : 0);
    // On foot most of what you see is ahead, so that is where the shadows go.
    if (mode === "walk" || mode === "drive" || mode === "sail") stage.shine(centre.set(seen.x - Math.sin(yaw) * 48, 0, seen.z - Math.cos(yaw) * 48), 88);
    // Up there the light stops short of the ground, or the name would throw its shadow on a table nobody can see yet.
    else if (opening?.up) stage.shine(opening.centre, 90, 225);
    else if (opening) stage.shine(centre.set(centreOf(title).x, 0, town.d / 2), 176);
    else if (reach > 180) stage.shine(centre.set(town.w / 2, 0, town.d / 2), 240, 380);
    else stage.shine(centre, reach > 113 ? 118 : 74);
    if (outlines && tick % 4 === 0) outlines.update();
    stage.render();
    // Give up sharpness before giving up smoothness, and take it back when there is time for it. Unless somebody has chosen for it.
    // A slow frame only says the picture is too much if it wasn't this side that kept it waiting: a lot of falling bricks is
    // slow everywhere, and a softer picture would only make it look worse, for good.
    if (arrived && !changing && !world.toiling && tuning.level === null && spent < long * 0.6) governor.frame(long); else governor.rest();
    spent = performance.now() - began;
    if (options.dev && gauge.cpu.length < 600) gauge.cpu.push(spent);

    if (tick++ % 6 === 0) {
      near = mode === "walk" && figure.whole ? nearest() : null;
      if ((mode === "walk" || mode === "drive") && figure.whole) pickUp();
      big.look(mode === "walk" && figure.whole && !seat && !sailing && !driving);
      // Nobody sits on a bench that isn't there any more.
      if (seat && !seatNear()) stand();
      const found = [...town.gold.keys()].filter(gold.has);
      walked ||= arrived && mode === "walk" && Math.hypot(person.at.x - looking.from.x, person.at.z - looking.from.z) > 5;
      const news: News = { mode, astray: world.astray, holding: !!world.hand, building: world.flying || !arrived, arrived, walked, near, found, playing: match.playing, mate: near === "pass" ? match.mate : null, sitting: seat !== null };
      const text = JSON.stringify(news);
      if (text !== told) { told = text; options.onNews(news); }
      if ((mode === "walk" || mode === "drive" || mode === "sail") && !world.hand && !world.flying && time - mended > 1500) {
        mended = time;
        const { x, z } = person.at, away = (b: Brick & { home: { cell: Part } }) => {
          const box = b.from && rooms.get(b.from);
          return box ? Math.hypot(Math.max(box.x0 - x, 0, x - box.x1), Math.max(box.z0 - z, 0, z - box.z1)) : middle(b.home.cell).distanceTo(person.at);
        };
        const lost = (b: Brick) => "cell" in b.home && b.where.at === "loose" && world.time - b.lostAt > MEND.after && away(b as Brick & { home: { cell: Part } }) > MEND.far;
        if (world.bricks.some(lost)) world.build(lost, 0.9);
      }
    }
    const ears = rig.place;
    clicks.listenAt(ears.x, ears.wide);
  }

  /** The island is built. Put the person on it, and show the whole of it, so there is a choice of where to go first. */
  function land() {
    arrived = true;
    const at = options.at ? town.doors.get(options.at)! : town.start;
    if (options.at) { drop(at); options.onRead(options.at); return; }
    become("map");
    drop(at);
  }

  function resize() {
    width = canvas.clientWidth; height = canvas.clientHeight;
    rig.resize(width, height);
    stage.resize(width, height);
    if (focus) lookAt(focus); else if (mode === "map") lookHome();
    if (!arrived) opening?.aim(width, height);
  }
  const watch = new ResizeObserver(resize);
  watch.observe(canvas);
  resize();

  // The island is already standing when the page opens.
  await breathe();
  world.build((b) => !opening?.holds(b), 0);
  world.hurry();
  world.update(1 / 60);
  await breathe();
  // On a slow line it starts without the finishing touches, and they come when they come.
  const soon = await Promise.race([extras, new Promise<boolean>((go) => setTimeout(() => go(false), performance.now() > 5000 ? 0 : 400))]);
  if (soon) await change(); else { fill(LEVELS[governor.level]!); changing = true; await stage.choose({ ...LEVELS[governor.level]!, shade: false, smooth: "none" }); void extras.then(change); }
  // Two pictures nobody sees: the island, so the graphics card has everything before it comes into view, and then the first one.
  if (opening) { rig.go(opening.last); rig.jump(); stage.sync(nudge); stage.render(); await breathe(); opening.update(0); }
  rig.jump();
  stage.sync(nudge);
  stage.render();

  /** Everywhere worth going, for the developer: every place, and the sights that aren't one. */
  const spots: Record<string, Spot> = {
    start: town.start, ...Object.fromEntries(town.doors), "anfield pitch": { x: MIDDLE.x + 8, z: MIDDLE.z + 6 }, "liverpool gates": { x: MIDDLE.x, z: 76 },
    "big ben": { x: TOWER.x + 6, z: TOWER.z + 16 }, pier: { x: town.pier.x + town.pier.w / 2, z: town.pier.z + 2 }, "race grid": { x: race.car.at.x + 5, z: race.car.at.z },
  };

  return {
    /** Starts the clock. */
    begin() { last = performance.now(); frame = requestAnimationFrame(run); },
    /** Looks closely at one place, putting it back together first. Null goes back to walking. */
    read(set: SetId | null, room: Insets) {
      insets = room;
      if (!arrived) return;
      if (set) become("read", set); else if (mode === "read") become(onTheWay());
    },
    map(open: boolean) { if (arrived) { insets = options.insets; become(open ? "map" : onTheWay()); } },
    again, use,
    /** The foot goes back, and then it comes down. */
    kick(back: boolean) { if (back) windUp(); else letFly(); },
    /** Next time, ask less of the graphics card. */
    settle() { remember(Math.max(0, governor.level - 1)); },
    apart(amount: number) { apart.goal = amount; if (focus) lookAt(focus); if (still) rig.jump(); },
    shake() {
      pullApart(focus);
      const box = focus && rooms.get(focus)!;
      // Standing at the name, the button is for the name, all of it. Everywhere else it is for what is round you.
      const atName = mode === "walk" && near === "about";
      const from = box ? new Vector3((box.x0 + box.x1) / 2, 0, (box.z0 + box.z1) / 2) : mode === "map" ? new Vector3(town.w / 2, 0, town.d / 2) : atName ? centreOf(title) : person.at.clone();
      world.shake(from, mode === "map" ? Infinity : atName ? Infinity : 30, atName ? (b) => b.from === "about" : undefined);
      folk.startle(from, mode === "map" ? 400 : 60, 5);
    },
    rebuild() { world.build((b) => "cell" in b.home, 1.5); if (still) world.hurry(); },
    sound(on: boolean) { clicks.on = on; },
    /** For checks: what is on the plate right now. */
    peek: () => ({ governor, world, rig, stage, person, figure, folk, race, town, gold, mode, wander, drop, sights, ride, fleet, sailing, match, weather }),
    /** Everything the developer panel can see and change. */
    dev: {
      tuning, weather, spots,
      /** How it is running, over the last half second or so. */
      stats() {
        const { frames, cpu } = gauge, mean = (a: number[]) => a.reduce((s, v) => s + v, 0) / Math.max(1, a.length), { info } = stage.renderer, { dots, ratio } = stage.size;
        const out = {
          fps: frames.length ? 1000 / mean(frames) : 0, frame: mean(frames), worst: Math.max(0, ...frames), cpu: mean(cpu), gpu: stage.clock?.ms ?? null,
          calls: info.render.calls, triangles: info.render.triangles, lines: info.render.lines, geometries: info.memory.geometries, textures: info.memory.textures, shaders: info.programs?.length ?? 0,
          heap: (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null, level: governor.level, dots, ratio, card: stage.card,
          bodies: world.physics.bodies.len(), bricks: world.bricks.length, astray: world.astray, mode, near,
          at: person.at.clone(), yaw: looking.yaw, pitch: looking.pitch, reach: rig.reach, camera: rig.camera.position.clone(), match: match.state,
        };
        frames.length = cpu.length = 0;
        return out;
      },
      /** Times the graphics card too. Says whether this one can be. */
      timeCard(on: boolean): boolean { if (on && !stage.clock) stage.clock = new GpuClock(stage.renderer); if (!on) { stage.clock?.dispose(); stage.clock = null; } return stage.clock?.works ?? false; },
      /** A quality level to stay at, or null to let the machine choose again. */
      level(to: number | null) { tuning.level = to; if (to !== null && to !== governor.level) { governor.level = to; void change(); } },
      outlines(on: boolean) { if (on && !outlines) { outlines = new Outlines(world); stage.add(outlines.lines); } if (!on && outlines) { outlines.lines.removeFromParent(); outlines.dispose(); outlines = null; } },
      go(to: Spot) { if (!arrived) return; options.onRead(null); getOut(); ashore(); become("walk"); drop(to); },
      ball() { if (mode === "walk") match.serve(person.at, person.way); },
      kickOff() { match.newGame(); },
      gold(all: boolean) { gold.every(all); },
      /** The easter egg, without knocking the name down first. */
      grow() { if (mode === "walk") big.go(); },
    },
    dispose() {
      cancelAnimationFrame(frame);
      watch.disconnect();
      for (const [target, name, listener] of listeners) target.removeEventListener(name, listener as EventListener);
      figure.dispose();
      folk.dispose();
      race.dispose();
      sky.dispose();
      weather.dispose();
      outlines?.dispose();
      stage.clock?.dispose();
      sights.dispose();
      match.dispose();
      ride.dispose();
      fleet.dispose();
      stage.dispose();
      clicks.close();
      world.free();
    },
  };
}
export type SceneHandle = Awaited<ReturnType<typeof createScene>>;
