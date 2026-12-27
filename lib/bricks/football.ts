import RAPIER, { type RigidBody } from "@dimforge/rapier3d-simd";
import { Group, type Mesh, Vector3 } from "three";
import { type Folk, HOMES, SQUAD } from "./folk";
import { BOX, GOAL, MIDDLE, PITCH } from "./liverpool";
import { melt } from "./mould";
import { PLATE } from "./parts";
import { BAR, football, markings, Shirts } from "./strips";
import type { Spot } from "./town";
import { MEETS, type World } from "./world";

const BIG = 0.74, FLOOR = 3 * PLATE + 0.1, TOP = FLOOR + BAR;
/** The ball is lighter than a brick, so a hard one keeps rising instead of dropping dead. */
const LIGHT = 0.42, PULL = 75 * LIGHT, DRAG = 0.28;
/** Where the ball crosses for a goal at the Kop end, and at the other one. */
const KOP = PITCH.x, ROAD = PITCH.x + PITCH.w;
/** How quick a goalkeeper is, and how far he reaches. Good, but you can put it past him. */
const KEEPER = { quick: 8, reach: 1.45, dives: 0.9, wakes: [0.14, 0.4] as const };
/** How long a slide takes to get there, how close it has to get to the ball, and how long whoever missed stays on the floor. */
const SLIDE = { takes: 0.32, reach: 2.3, floored: 1.1 };

/** You, for as long as you are about: where you stand and which way you look. */
export type You = { readonly at: Vector3; readonly way: Vector3 };
const YOU = "you";
/** One of the squad, or you. */
type Who = number | typeof YOU;
type Side = "home" | "away";
const SIDES = ["home", "away"] as const;
/** Everybody but the goalkeepers. */
const TEAM: Record<Side, readonly number[]> = { home: [1, 2, 3, 4], away: [6, 7, 8, 9] };
/** Each side's goalkeeper, the line he stands on, and which way is forward for them. */
const BACK: Record<Side, { keeper: number; line: number; ahead: 1 | -1 }> = { home: { keeper: 0, line: ROAD, ahead: -1 }, away: { keeper: 5, line: KOP, ahead: 1 } };
/** Who kicks off. */
const TAKES: Record<Side, number> = { home: 1, away: 6 };
const other = (side: Side): Side => side === "home" ? "away" : "home";
const sideOf = (who: Who): Side => who === YOU || who < 5 ? "home" : "away";
const keeps = (who: Who | null) => who === 0 || who === 5;
/** Where everybody wants to be, counted from the ball: how far forward and how far across, with the ball and without it. */
const SHAPE: Record<number, readonly [forward: number, across: number, back: number, inside: number]> = {
  1: [-6, 4, -9, 0], 2: [13, -2, 7, 2], 3: [8, -11, -6, -8], 4: [7, 11, -6, 8], 6: [11, 1, -5, 1], 7: [8, -10, -9, -7], 8: [8, 10, -9, 7], 9: [-8, 0, -14, 0],
};

const between = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
/** The nearest spot on the grass, or up to `by` studs off it. */
const onGrass = ({ x, z }: Spot, by: number): Spot => ({ x: clamp(x, KOP - by, ROAD + by), z: clamp(z, PITCH.z - by, PITCH.z + PITCH.d + by) });
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const wayTo = (from: Spot, to: Spot) => Math.atan2(to.x - from.x, to.z - from.z);
const named = (who: Who | null): Player => who === YOU ? { you: true, name: "Johnmicheal", side: "home" } : { you: false, name: who === null ? null : SQUAD[who]!.name, side: who === null ? "away" : sideOf(who) };

export type Player = { you: boolean; name: string | null; side: Side };
/** Something worth shouting about, with what a commentator would want to know. `from` is how far out he hit it, in studs. */
export type Moment =
  | { what: "goal"; by: Player; own: boolean; from: number; high: boolean; power: number; setUp: Player | null; /** How many you have now. */ yours: number }
  | { what: "saved" | "held"; by: Player; keeper: string | null; from: number }
  | { what: "over" | "wide" | "post"; by: Player; from: number }
  | { what: "tackle" | "robbed"; by: Player; on: Player }
  | { what: "cut out"; by: Player; on: Player }
  | { what: "missed"; by: Player }
  | { what: "kick-off" }
  | { what: "score"; home: number; away: number };

type Shot = { by: Who; from: number; power: number; line: number; /** It has been talked about already. */ told: boolean };
type Keeper = { side: Side; /** He sees a shot this many seconds after it is hit. */ asleep: number; dive: number; down: number };

/** A match: Liverpool against whoever turned up. Walk onto the pitch and you are in the team. They pass to you, you pass to them, the visitors come sliding in, and you can slide right back. */
export class Match {
  readonly root = new Group();
  private readonly ball: RigidBody;
  private readonly look: Mesh;
  private readonly players: Folk["people"];
  private readonly shirts: Shirts;
  /** Who has the ball, who it is on its way to, who touched it last, and whose it is. */
  private holder: Who | null = null;
  private receiver: Who | null = 1;
  private last: Who | null = null;
  private side: Side = "home";
  /** Until whoever has it does something, and until he can be tackled. */
  private wait = 1;
  private safe = 0;
  /** Seconds since somebody last hit it. */
  private flying = 0;
  private shot: Shot | null = null;
  /** The last pass that arrived, so whoever made the goal gets a mention. */
  private feed: { from: Who; to: Who; left: number } | null = null;
  /** The other side saw this one coming, and can cut it out. */
  private read = false;
  private readonly before = new Vector3();

  /** Who goes to the ball for each side, how long until that side may slide in again, and who is sliding now. */
  private readonly chaser: Record<Side, number> = { home: 1, away: 6 };
  private readonly rest: Record<Side, number> = { home: 0, away: 0 };
  private lunge: { who: number; on: Who; left: number; x: number; z: number } | null = null;
  /** Seconds until they are up again. */
  private readonly down: number[] = SQUAD.map(() => 0);
  private readonly slid: boolean[] = SQUAD.map(() => false);
  private readonly keepers: Keeper[] = SIDES.map((side) => ({ side, asleep: 0, dive: 0, down: 0 }));

  /** On the pitch, and so in the team. Where you were a moment ago, how fast you are going, and how long since you last had the ball. */
  playing = false;
  private readonly were = new Vector3();
  private readonly going = new Vector3();
  private waited = 0;
  private absent = 99;
  /** Seconds left of: you calling for it, your own slide, and not getting it back from whoever just took it off you. */
  private asked = 0;
  private sliding = 0;
  private barred = 0;
  /** He saw your slide coming. */
  private fooled = false;
  /** Who you would find with a pass. */
  private aim = 2;

  private score = { home: 0, away: 0, yours: 0 };
  /** Since the last goal, and since the ball went out. */
  private over = 0;
  private out = 0;
  onMoment: ((moment: Moment, at: Vector3) => void) | null = null;
  onTouch: ((hard: number, x: number) => void) | null = null;

  constructor(world: World, folk: Folk, font: string, snowy = false) {
    this.players = folk.people.filter((p) => p.part.led);
    this.ball = world.physics.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(MIDDLE.x, FLOOR + BIG, MIDDLE.z).setLinearDamping(DRAG).setAngularDamping(0.7).setGravityScale(LIGHT).setCcdEnabled(true));
    world.physics.createCollider(RAPIER.ColliderDesc.ball(BIG).setCollisionGroups(MEETS.loose).setRestitution(0.55).setFriction(0.7).setDensity(0.5), this.ball);
    this.look = football(BIG, snowy);
    this.shirts = new Shirts(font);
    this.root.add(this.look, this.shirts.root, markings());
  }

  private get at() { return this.ball.translation(); }
  /** Where the ball is, for the camera. */
  get spot(): Spot { return this.at; }
  /** Whether somebody standing here could kick it. */
  near(to: Spot, reach = 3.4): boolean { const { at } = this; return at.y < FLOOR + 3.4 && apart(at, to) < reach; }
  /** You have it. */
  get carrying() { return this.holder === YOU; }

  /** What you could do about the ball: pass it, have it passed to you, or go and get it. */
  get chance(): "pass" | "call" | "tackle" | null {
    if (this.over || !this.playing) return null;
    if (this.holder === YOU) return "pass";
    if (this.side === "away") return this.holder !== null && !keeps(this.holder) && this.sliding <= 0 && apart(this.at, this.were) < 12 ? "tackle" : null;
    return this.receiver === YOU || this.asked > 0 || this.shot || (this.holder === null && this.receiver === null) ? null : "call";
  }
  /** Who gets it if you pass now. */
  get mate(): string { return SQUAD[this.aim]!.name!; }

  /** Somebody could pass to you. Nobody in his right mind passes it across his own goal. */
  private get free() { return this.playing && this.were.x < ROAD - 7; }

  // ---- What you do

  /**
   * You kick it, as hard as `power` says, from 0 to 1. It goes where you look, with a little help if that is more or less
   * at a goal. More power is faster and higher: from far out you need all of it, from close in that is over the bar.
   */
  kick(from: Vector3, way: Vector3, power = 0.6): boolean {
    if (!this.near(from)) return false;
    const { at } = this, line = way.x < 0 ? KOP : ROAD, off = Math.abs(line - at.x), flat = way.clone().setY(0).normalize(), along = new Vector3(line - at.x, 0, MIDDLE.z - at.z), pace = 25 + 27 * power;
    // Which corner is up to you, if you look at one. Otherwise either, and more often that than down the middle.
    const looks = at.z + (flat.z / Math.max(0.05, Math.abs(flat.x))) * off - MIDDLE.z, corner = Math.abs(looks) > 2 && Math.abs(looks) < 26 ? Math.sign(looks) : Math.random() < 0.5 ? -1 : 1;
    // Nobody helps you put it past Alisson.
    if (line === KOP && off < 50 && along.normalize().dot(flat) > 0.64) {
      const up = Math.max(0, power - 0.2) / 0.8, rise = up * (0.92 + 1.05 * Math.max(0, 1 - Math.max(0, off - 8) / 11)) + between(-1, 1) * (0.03 + 0.09 * power);
      this.strike(YOU, line, MIDDLE.z + corner * Math.sqrt(Math.random()) * 5.1, pace, rise, power);
      return true;
    }
    this.release(YOU);
    this.hit(flat.multiplyScalar(pace).setY(2 + 17 * power * power));
    return true;
  }
  /** You pass it, to whoever is in front of you. */
  give(): boolean {
    if (this.holder !== YOU) return false;
    this.send(YOU, this.aim);
    return true;
  }
  /** For the developer: the ball at your feet, wherever you are. */
  serve(at: Vector3, way: Vector3) { this.ball.setTranslation({ x: at.x + way.x * 1.8, y: FLOOR + BIG, z: at.z + way.z * 1.8 }, true); this.ball.setLinvel({ x: 0, y: 0, z: 0 }, true); this.over = 0; this.take(YOU); }
  /** For the developer: nil-nil, and Liverpool kick off. */
  newGame() { this.score = { home: 0, away: 0, yours: 0 }; this.restart(TAKES.home, MIDDLE); this.tell({ what: "kick-off" }); }
  /** You want it. Whoever has it, or gets it next, plays it to you. */
  call() { if (this.playing) this.asked = 6; }
  /** You go in, feet first. Says which way, so the ball is where you end up. */
  tackle(): Vector3 | null {
    if (this.chance !== "tackle") return null;
    const { at } = this, v = this.ball.linvel(), way = new Vector3(at.x + v.x * 0.18 - this.were.x, 0, at.z + v.z * 0.18 - this.were.z).normalize();
    this.sliding = 0.5; this.fooled = Math.random() < 0.2;
    return way;
  }

  // ---- What anybody does with the ball

  private hit(v: Vector3) {
    this.ball.setLinvel(v, true); this.ball.setAngvel({ x: v.z / BIG, y: between(-4, 4), z: -v.x / BIG }, true);
    for (const k of this.keepers) k.asleep = between(...KEEPER.wakes);
    this.flying = 0; this.before.copy(v); this.onTouch?.(v.length(), this.at.x);
  }
  private release(by: Who) { this.holder = this.receiver = this.shot = null; this.last = by; this.side = sideOf(by); if (by !== YOU) this.players[by]!.swingLeg(); }

  /** At a goal. `rise` is how far up it is when it gets there: 0 stays on the grass, 1 is right under the bar. */
  private strike(by: Who, line: number, z: number, pace: number, rise: number, power: number) {
    const { at } = this, along = new Vector3(line - at.x, 0, z - at.z), time = -Math.log(1 - Math.min(0.9, (DRAG * along.length()) / pace)) / DRAG;
    this.release(by);
    this.shot = { by, from: Math.abs(line - at.x), power, line, told: false };
    this.hit(along.normalize().multiplyScalar(pace).setY(rise > 0.04 ? (rise * (BAR - BIG * 2)) / time + 0.5 * PULL * time : 0.6));
  }
  /** Along the ground to somebody, hard enough to get there. You get it where you are going to be. */
  private send(by: Who, to: Who) {
    const { at } = this, goal = to === YOU ? this.were : this.players[to]!.at, v = new Vector3(goal.x - at.x, 0, goal.z - at.z), pace = Math.min(42, 10 + v.length() * 0.95);
    if (to === YOU) v.addScaledVector(this.going, (v.length() / pace) * 0.8);
    const far = v.length();
    this.release(by);
    this.receiver = to; this.feed = { from: by, to, left: 5 };
    // Most passes arrive, and yours more than most. Now and then somebody reads one.
    this.read = Math.random() < (by === YOU || to === YOU ? 0.14 : 0.4);
    this.hit(v.normalize().multiplyScalar(pace).setY(far > 12 ? 3.4 : 0.5));
  }
  private take(who: Who) {
    const { last, receiver } = this;
    if (last !== null && receiver !== null && sideOf(last) !== sideOf(who) && (who === YOU || last === YOU)) this.tell({ what: "cut out", by: named(who), on: named(last) });
    this.holder = who; this.receiver = this.shot = null; this.last = who; this.side = sideOf(who);
    this.safe = who === YOU ? 1.4 : 0.8; this.wait = between(0.6, 1.7);
    if (who === YOU) this.waited = this.asked = 0;
    this.onTouch?.(6, this.at.x);
  }
  /** Keeps the ball at a spot in front of somebody's feet, who may be running. */
  private dribble(x: number, z: number, going: Spot = { x: 0, z: 0 }) {
    const { at } = this;
    this.ball.setLinvel({ x: (x - at.x) * 14 + going.x, y: Math.min(0, this.ball.linvel().y), z: (z - at.z) * 14 + going.z }, true);
  }
  /** Puts it down for somebody to start again. */
  private restart(to: number, at: Spot = this.players[to]!.at) {
    const { ahead } = BACK[sideOf(to)], { x, z } = onGrass(at, -1.5);
    this.ball.setTranslation({ x: x + ahead * 1.4, y: FLOOR + 3, z }, true); this.ball.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.holder = null; this.receiver = to; this.last = to; this.side = sideOf(to); this.shot = this.feed = this.lunge = null;
    this.over = this.out = this.flying = 0; this.wait = 1;
    // A goalkeeper has it in his hands already.
    if (keeps(to)) { this.holder = to; this.receiver = null; }
  }
  private tell(moment: Moment) { this.onMoment?.(moment, new Vector3().copy(this.at as Vector3)); }

  // ---- You

  /** Whether you are in the team, and what you are up to. */
  private join(seconds: number, you: You | null) {
    const on = !!you && you.at.x > KOP - 1 && you.at.x < ROAD + 1 && you.at.z > PITCH.z - 1 && you.at.z < PITCH.z + PITCH.d + 1;
    if (on && !this.playing) {
      this.waited = 99;
      // A new match, and it is your kick-off.
      if (this.absent > 15) { this.score = { home: 0, away: 0, yours: 0 }; this.restart(TAKES.home, MIDDLE); this.wait = 0.5; this.tell({ what: "kick-off" }); }
    }
    if (!on) this.asked = 0;
    this.absent = on ? 0 : this.absent + seconds;
    this.playing = on;
    if (!you) return;
    // Being put down somewhere else is not running there.
    this.going.subVectors(you.at, this.were).setY(0).divideScalar(Math.max(seconds, 0.001));
    if (this.going.length() > 40) this.going.set(0, 0, 0);
    this.were.copy(you.at);
    this.waited += seconds; this.asked = Math.max(0, this.asked - seconds); this.barred -= seconds;
    // Whoever is most in front of you. The next one has to be clearly better, or it would flick between two.
    const { way } = you, score = (i: number) => { const { x, z } = this.players[i]!.at, dx = x - you.at.x, dz = z - you.at.z, far = Math.hypot(dx, dz) || 1; return (dx * way.x + dz * way.z) / far - far / 110; };
    const best = TEAM.home.reduce((a, b) => score(b) > score(a) ? b : a);
    if (score(best) > score(this.aim) + 0.14) this.aim = best;
  }
  /** Your part of it: getting the ball, keeping it, winning it back, and a pass that finds you even if you don't stand still. */
  private play(seconds: number, you: You, v: Vector3) {
    const theirs = this.side === "away" && this.holder !== null;
    if (this.sliding > 0) {
      this.sliding -= seconds;
      if (theirs && !keeps(this.holder) && this.near(you.at, this.fooled ? 3.6 : 2.9)) {
        const on = this.holder as number;
        if (this.fooled) { this.sliding = 0; this.players[on]!.hop(1.2); this.decide(on); this.barred = 0.7; this.tell({ what: "missed", by: named(YOU) }); return; }
        this.down[on] = 1; this.slid[on] = false; this.players[on]!.hop(1.6);
        this.tell({ what: "tackle", by: named(YOU), on: named(on) });
        this.take(YOU);
      } else if (this.sliding <= 0 && theirs && this.near(you.at, 12)) this.tell({ what: "missed", by: named(YOU) });
    }
    if (this.holder !== YOU && !theirs && this.flying > 0.3 && this.barred <= 0 && this.near(you.at, this.receiver === YOU ? 3 : 2.3) && (this.receiver === YOU || v.length() < 26)) {
      // On the pitch it stays at your feet. Anywhere else you just bump into it.
      if (this.playing) this.take(YOU); else this.holder = this.receiver = null;
    }
    if (this.holder === YOU) {
      if (this.playing && this.near(you.at, 4.8)) this.dribble(you.at.x + you.way.x * 1.8, you.at.z + you.way.z * 1.8, this.going); else this.holder = null;
    } else if (this.receiver === YOU && !this.free) this.receiver = null;
    else if (this.receiver === YOU) {
      const { at } = this, to = new Vector3(you.at.x - at.x, 0, you.at.z - at.z).normalize().multiplyScalar(Math.max(Math.hypot(v.x, v.z), 9)), bend = 1 - Math.exp(-4 * seconds);
      this.ball.setLinvel({ x: v.x + (to.x - v.x) * bend, y: v.y, z: v.z + (to.z - v.z) * bend }, true);
    }
  }

  // ---- The goalkeepers

  private keep(k: Keeper, seconds: number, p: Vector3, v: Vector3) {
    const { keeper: i, line, ahead } = BACK[k.side], keeper = this.players[i]!, stand = line + ahead * 2.4, coming = -v.x * ahead, time = coming > 7 ? ((p.x - stand) * ahead) / coming : Infinity;
    k.asleep -= seconds;
    if (this.holder === i) {
      keeper.run({ x: stand, z: keeper.at.z }, 5, (ahead * Math.PI) / 2);
      this.dribble(keeper.at.x + ahead * 1.3, keeper.at.z);
      if ((this.wait -= seconds) < 0) { const to = TEAM[k.side]; this.send(i, k.side === "home" && this.free && this.waited > 5 ? YOU : to[Math.floor(Math.random() * to.length)]!); }
    }
    if (k.down > 0) { k.down -= seconds; if (k.down < 0.35) k.dive *= Math.exp(-8 * seconds); }
    else if (time > 0 && time < 1.2 && k.asleep < 0 && !this.over) {
      const z = p.z + v.z * time, off = z - keeper.at.z;
      if (Math.abs(z - MIDDLE.z) < GOAL.half + 1.5) {
        keeper.at.z += Math.sign(off) * Math.min(Math.abs(off), KEEPER.quick * seconds);
        // Only throws himself at the ones he can't just walk to.
        if (Math.abs(off) > 1.6 && time < 0.5) { k.dive = Math.sign(off); k.down = 1; keeper.hop(1.1); }
      }
    } else if (!this.over && this.holder !== i) keeper.run({ x: stand, z: MIDDLE.z + clamp((p.z - MIDDLE.z) * 0.4, -3.6, 3.6) }, 7, (ahead * Math.PI) / 2);
    keeper.lying += (-k.dive * ahead * (k.down > 0 ? 1 : 0) - keeper.lying) * (1 - Math.exp(-14 * seconds));

    const dz = p.z - keeper.at.z, reach = KEEPER.reach + (k.down > 0.35 ? KEEPER.dives : 0);
    if (this.over || this.holder === i || coming < 7 || Math.abs(p.x - keeper.at.x) > 1.3 || Math.abs(dz) > reach || p.y > FLOOR + (k.down > 0 ? 4.6 : 5.6)) return;
    const by = this.holder ?? this.shot?.by ?? null, from = this.shot?.from ?? 3, tame = this.holder !== null || Math.hypot(v.x, v.z) < 31;
    if (by !== null && sideOf(by) !== k.side) this.tell({ what: tame ? "held" : "saved", by: named(by), keeper: SQUAD[i]!.name, from });
    if (tame) { this.take(i); this.wait = 1.1; this.barred = 0.8; return; }
    this.holder = this.receiver = this.shot = null; this.last = i;
    this.hit(new Vector3(coming * between(0.3, 0.5) * ahead, between(4, 8), (Math.sign(dz) || 1) * between(6, 14)));
    for (const every of this.keepers) every.asleep = 0.6;
  }

  // ---- The referee

  private judge(seconds: number, p: Vector3, v: Vector3) {
    if (this.over) {
      if ((this.over += seconds) < 3.4) return;
      this.restart(TAKES[this.side], { x: MIDDLE.x - BACK[this.side].ahead * 1.4, z: MIDDLE.z }); this.waited = 99;
      this.tell({ what: "score", home: this.score.home, away: this.score.away });
      return;
    }
    const past: Side | null = p.x < KOP - 0.2 ? "away" : p.x > ROAD + 0.2 ? "home" : null, across = Math.abs(p.z - MIDDLE.z), { shot } = this;
    // Running back over your own line with it is a goal kick, not a disaster.
    if (past === "home" && this.holder === YOU) { this.barred = 0.8; this.restart(BACK.home.keeper); return; }
    if (past && across < GOAL.half + 0.3 && p.y < TOP && Math.abs(p.x - BACK[past].line) < GOAL.deep + 1) {
      const by = shot?.by ?? this.holder ?? this.last, own = by !== null && sideOf(by) === past, feed = this.feed?.to === by && this.feed.left > 0 ? this.feed.from : null;
      this.score[other(past)]++;
      if (by === YOU && !own) this.score.yours++;
      this.tell({ what: "goal", by: named(by), own, from: shot?.from ?? 3, high: p.y > FLOOR + BAR * 0.62, power: shot?.power ?? 0.3, setUp: feed === null || own ? null : named(feed), yours: this.score.yours });
      this.over = 0.01; this.holder = this.receiver = this.shot = this.lunge = null; this.side = past;
      this.ball.setLinvel({ x: v.x * 0.25, y: v.y * 0.3, z: v.z * 0.25 }, true);
      const glad = TEAM[other(past)];
      glad.forEach((i) => { for (let n = 0; n < 3; n++) setTimeout(() => this.players[i]!.hop(2.2), n * 520 + i * 60); });
      return;
    }
    if (shot && !shot.told) {
      // Off the frame: it turned, and nobody was near enough to do that.
      const by = named(shot.by), { from } = shot, turned = Math.hypot(this.before.x - v.x, this.before.z - v.z) > 10 && apart(this.players[BACK[shot.line === KOP ? "away" : "home"].keeper]!.at, p) > 2.6;
      if (turned && !past && Math.abs(p.x - shot.line) < 2.8 && (Math.abs(across - GOAL.half - 0.5) < 1.6 || (across < GOAL.half + 1.2 && Math.abs(p.y - TOP) < 2))) { shot.told = true; this.tell({ what: "post", by, from }); }
      else if (past && BACK[past].line === shot.line && across < 17) { shot.told = true; this.tell({ what: across < GOAL.half + 0.6 ? "over" : "wide", by, from }); }
    }
    this.before.copy(v);
    if (this.flying > 2.5) this.shot = null;

    // Out of play, or lost somewhere it won't come back from.
    const gone = !!past || p.x < KOP - 0.5 || p.x > ROAD + 0.5 || p.z < PITCH.z - 1.2 || p.z > PITCH.z + PITCH.d + 1.2 || p.y > 40;
    this.out = gone ? this.out + seconds : 0;
    if (this.out < 1.7) return;
    const last = this.last === null ? "away" : sideOf(this.last);
    // A goal kick, or else whoever didn't put it out gets it.
    this.restart(past && last !== past ? BACK[past].keeper : this.nearest(other(last), p));
  }

  // ---- Everybody else

  private nearest(side: Side, to: Spot): number { return TEAM[side].reduce((a, b) => { const far = (i: number) => apart(this.players[i]!.at, to) + (this.down[i]! > 0 ? 40 : 0) - (this.chaser[side] === i ? 1.5 : 0); return far(b) < far(a) ? b : a; }); }

  /** A loose ball belongs to whoever gets there first. A pass can be cut out, but only by somebody right in its way. */
  private contest(p: Vector3, v: Vector3) {
    if (this.holder !== null || p.y > FLOOR + 2.4 || this.flying < 0.12) return;
    const pace = Math.hypot(v.x, v.z);
    let best: number | null = null, least = Infinity;
    for (const side of SIDES) for (const i of TEAM[side]) {
      if (this.down[i]! > 0 || (i === this.last && this.flying < 0.5)) continue;
      const mine = this.receiver === i, foreign = this.receiver !== null && sideOf(this.receiver) !== side, far = apart(this.players[i]!.at, p);
      if (this.receiver !== null && !mine && (foreign ? !this.read : this.flying < 2.4)) continue;
      if (pace > (mine ? 60 : foreign ? 34 : 26) || far > (mine ? 1.9 : foreign ? 1.15 : 1.7) || far > least) continue;
      best = i; least = far;
    }
    if (best !== null) this.take(best);
  }

  /** What to do with it: a shot if there is one on, or else a pass to somebody who is free. */
  private decide(i: number) {
    const side = sideOf(i), who = this.players[i]!, { line } = BACK[other(side)], off = Math.abs(line - who.at.x), wide = Math.abs(who.at.z - MIDDLE.z);
    // The first ball after you walk on is for you. After that you get your share, and at once if you call for it.
    const yours = side === "home" && this.free && (this.asked > 0 || this.waited > 6 || Math.random() < 0.55);
    if (!yours && off < 24 && wide < 12 && (off < 9 || Math.random() < (side === "home" ? (this.playing ? 0.25 : 0.4) : 0.5))) {
      this.strike(i, line, MIDDLE.z + between(-8.4, 8.4), between(26, 35), between(-0.5, 1.15), 0.5);
      return;
    }
    if (yours) { this.send(i, YOU); return; }
    // Free, with nobody standing in the way, and forward if there is a choice.
    const them = this.rivals(side), { ahead } = BACK[side], from = who.at;
    const good = (j: number) => {
      const to = this.players[j]!.at, dx = to.x - from.x, dz = to.z - from.z, far = Math.hypot(dx, dz) || 1;
      const lane = Math.min(4, ...them.map((o) => { const t = clamp(((o.x - from.x) * dx + (o.z - from.z) * dz) / (far * far), 0, 1); return t < 0.08 ? 4 : Math.hypot(from.x + dx * t - o.x, from.z + dz * t - o.z); }));
      return lane * 1.6 + Math.min(8, ...them.map((o) => apart(o, to))) * 0.5 + (dx * ahead) * 0.12 + Math.random() * 3 - (this.down[j]! > 0 || far < 5 ? 20 : 0);
    };
    this.send(i, TEAM[side].filter((j) => j !== i).reduce((a, b) => good(b) > good(a) ? b : a));
  }
  /** Where everybody is who would rather this side didn't have the ball. */
  private rivals(side: Side): Spot[] { return [...TEAM[other(side)].filter((o) => !(this.down[o]! > 0)).map((o) => this.players[o]!.at), ...(side === "away" && this.playing ? [this.were] : [])]; }

  /** Has the ball: heads for goal, round whoever is in the way, and gets rid of it before he loses it. */
  private carry(i: number, seconds: number) {
    const side = sideOf(i), who = this.players[i]!, { ahead } = BACK[side], { line } = BACK[other(side)];
    const close = this.rivals(side).reduce<Spot | null>((a, b) => !a || apart(b, who.at) < apart(a, who.at) ? b : a, null), far = close ? apart(close, who.at) : 99;
    const round = close && far < 8 && (close.x - who.at.x) * ahead > -1 ? (Math.sign(who.at.z - close.z) || 1) * 6 : (MIDDLE.z - who.at.z) * 0.25;
    who.run({ x: clamp(who.at.x + ahead * 7, KOP + 5, ROAD - 5), z: clamp(who.at.z + round, PITCH.z + 3, PITCH.z + PITCH.d - 3) }, side === "home" ? 7 : 8, (ahead * Math.PI) / 2);
    this.dribble(who.at.x + Math.sin(who.facing) * 1.35, who.at.z + Math.cos(who.facing) * 1.35);
    this.wait -= seconds;
    if (side === "home" && this.asked > 0) this.wait = Math.min(this.wait, 0.12);
    if (far < 3.4 && this.safe < 0.35) this.wait = Math.min(this.wait, 0.3);
    if (this.wait < 0 || Math.abs(line - who.at.x) < 8) this.decide(i);
  }

  /** Sliding in on whoever has it. If he has moved the ball by the time they get there, they end up on the floor. */
  private slide(seconds: number, p: Vector3, v: Vector3) {
    for (const side of SIDES) this.rest[side] -= seconds;
    this.safe -= seconds;
    if (this.lunge) {
      const { who: i, on } = this.lunge;
      if ((this.lunge.left -= seconds) > 0) return;
      const who = this.players[i]!, side = sideOf(i), won = this.holder === on && apart(who.at, p) < SLIDE.reach && Math.random() < (on === YOU ? 0.8 : 0.45);
      this.lunge = null; this.slid[i] = true; this.down[i] = won ? 0.4 : SLIDE.floored;
      if (!won) return;
      this.tell(on === YOU ? { what: "robbed", by: named(i), on: named(on) } : { what: "tackle", by: named(i), on: named(on) });
      if (on === YOU) this.barred = 0.7; else { this.down[on] = 0.8; this.slid[on] = false; this.players[on]!.hop(1.4); }
      this.holder = this.receiver = null; this.last = i; this.side = side;
      this.hit(new Vector3(BACK[side].ahead * between(7, 12), 1.5, between(-7, 7)));
      return;
    }
    if (this.holder === null || keeps(this.holder) || this.safe > 0) return;
    const side = other(this.side), i = this.chaser[side], who = this.players[i]!, ball = { x: p.x + v.x * 0.2, z: p.z + v.z * 0.2 };
    // Your own side leaves it to you when you are there to do it, unless it is getting dangerous.
    if (side === "home" && this.playing && apart(this.were, p) < 15 && p.x < ROAD - 18) return;
    if (this.rest[side] > 0 || this.down[i]! > 0 || apart(who.at, p) > 4.4) return;
    this.lunge = { who: i, on: this.holder, left: SLIDE.takes, x: ball.x - who.at.x, z: ball.z - who.at.z };
    this.rest[side] = this.holder === YOU ? 1.9 : 1.4;
    this.onTouch?.(3, p.x);
  }

  private move(seconds: number, p: Vector3, v: Vector3, you: You | null) {
    for (const side of SIDES) {
      this.chaser[side] = this.nearest(side, { x: p.x + v.x * 0.2, z: p.z + v.z * 0.2 });
      const { ahead } = BACK[side], ours = this.side === side, loose = this.holder === null;
      for (const i of TEAM[side]) {
        const who = this.players[i]!, look = wayTo(who.at, p), going = this.lunge?.who === i;
        this.down[i] = Math.max(0, this.down[i]! - seconds);
        who.sliding += ((going || (this.down[i]! > 0.25 && this.slid[i]) ? 1 : 0) - who.sliding) * (1 - Math.exp(-16 * seconds));
        if (going) { const { x, z } = this.lunge!, far = Math.hypot(x, z) || 1; who.run({ x: who.at.x + (x / far) * 5, z: who.at.z + (z / far) * 5 }, 17, Math.atan2(x, z)); continue; }
        if (this.down[i]! > 0) { who.run(null, 0, who.facing); continue; }
        // A moment to be glad about it, or not. Then back for the kick-off, with one of them on the ball.
        if (this.over) { if (this.over < 1.1) who.run(null, 0, look); else who.run(i === TAKES[this.side] ? { x: MIDDLE.x - ahead * 1.5, z: MIDDLE.z } : HOMES[i]!, 15, look); continue; }
        if (i === this.holder) { this.carry(i, seconds); continue; }
        if (i === this.receiver) { who.run(onGrass({ x: p.x + v.x * 0.28, z: p.z + v.z * 0.28 }, 1), 12.5, look); continue; }
        // One of them goes to the ball. Yours don't fight you for one you will get to first.
        const nearer = side === "home" && this.playing && this.flying < 1.8 && apart(this.were, p) < Math.min(14, apart(who.at, p) + 3), wanted = loose ? !nearer && (this.receiver === null || sideOf(this.receiver) !== side) : !ours && !keeps(this.holder);
        if (i === this.chaser[side] && wanted) { who.run(onGrass({ x: p.x + v.x * 0.15, z: p.z + v.z * 0.15 }, 1), loose ? (this.receiver === null ? 12.5 : 8) : side === "away" ? (this.holder === YOU ? 12 : 9.5) : this.playing ? 8.5 : 9.5, look); continue; }
        const [forward, across, back, inside] = SHAPE[i]!, drift = Math.sin(this.absent * 0.3 + this.flying * 0.7 + i * 2) * 1.6;
        const to = { x: clamp(p.x + ahead * (ours ? forward : back), KOP + 6, ROAD - 6) + drift, z: clamp(MIDDLE.z + (p.z - MIDDLE.z) * 0.35 + (ours ? across : inside), PITCH.z + 2.5, PITCH.z + PITCH.d - 2.5) };
        // Marking is keeping an eye on somebody, not standing on his toes.
        for (const o of TEAM[other(side)]) { const { at } = this.players[o]!, dx = to.x - at.x, dz = to.z - at.z, far = Math.hypot(dx, dz) || 1; if (o !== this.holder && far < 5) { to.x += (dx / far) * (5 - far); to.z += (dz / far) * (5 - far); } }
        // Standing next to you is no use to anybody.
        if (side === "home" && this.playing && you) { const dx = to.x - you.at.x, dz = to.z - you.at.z, far = Math.hypot(dx, dz) || 1; if (far < 8) { to.x += (dx / far) * (8 - far); to.z += (dz / far) * (8 - far); } }
        who.run(to, 7.5, look);
      }
    }
  }

  update(seconds: number, you: You | null) {
    const p = new Vector3().copy(this.at as Vector3), v = new Vector3().copy(this.ball.linvel() as Vector3);
    this.join(seconds, you);
    this.flying += seconds;
    if (this.feed) this.feed.left -= seconds;
    for (const k of this.keepers) this.keep(k, seconds, p, v);
    this.judge(seconds, p, v);
    if (!this.over) {
      if (this.receiver !== null && this.flying > 3.2) this.receiver = null;
      if (you) this.play(seconds, you, v); else { if (this.holder === YOU) this.holder = null; if (this.receiver === YOU) this.receiver = null; }
      this.contest(p, v);
      this.slide(seconds, p, v);
    }
    this.move(seconds, p, v, you);

    this.look.position.lerp(p, 1 - Math.exp(-38 * seconds)); if (this.look.position.distanceTo(p) > 6) this.look.position.copy(p);
    this.look.quaternion.copy(this.ball.rotation() as Mesh["quaternion"]);
    this.shirts.wear(this.players.map((who) => who.shirt), this.holder === YOU ? this.aim : null);
  }

  /** For checks. */
  get state() { return { holder: this.holder, receiver: this.receiver, side: this.side, playing: this.playing, over: this.over, score: { ...this.score }, ball: { ...this.at } }; }

  dispose() { this.shirts.dispose(); melt(this.root); }
}

/** Whether somebody this far out is outside the big box. */
export const outside = (from: number) => from > BOX.deep + 0.5;
