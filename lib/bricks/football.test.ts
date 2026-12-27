import { describe, expect, test } from "bun:test";
import { Vector3 } from "three";
import { commentary, EVERY_LINE } from "@/content/commentary";
import { Folk, HOMES, SQUAD } from "./folk";
import { Match, type Moment, type Player } from "./football";
import { BOX, MIDDLE, PITCH } from "./liverpool";
import { buildTown } from "./town";
import { World } from "./world";

// Names on shirts are drawn on a canvas, and there is nobody here to read them.
Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => new Proxy({}, { get: (_, key) => key === "measureText" ? () => ({ width: 0 }) : () => {}, set: () => true }) }) } });

const STEP = 1 / 60, town = buildTown();
type Inside = { ball: { setTranslation(p: object, w: boolean): void; setLinvel(p: object, w: boolean): void; translation(): { x: number; y: number; z: number } }; take(who: number | "you"): void; restart(to: number, at?: { x: number; z: number }): void };

/** A game with you in it, one step at a time, until something is so or the time is up. */
function game(at: Vector3) {
  const world = new World(town, { snap() {}, pop() {}, knock() {} });
  world.build(() => true, 0); world.hurry(); world.update(STEP);
  // The clock only runs while something is walking about.
  world.onStep = () => {};
  const folk = new Folk(town, { tall: world.tall, level: town.ground.level }, () => 1.3), match = new Match(world, folk, "sans-serif"), you = { at, way: new Vector3(-1, 0, 0) }, said: Moment[] = [];
  match.onMoment = (m) => said.push(m);
  const until = (so: () => boolean, seconds: number, move?: (time: number) => void) => { for (let t = 0; t < seconds; t += STEP) { if (so()) return t; move?.(t); folk.update(STEP, you.at); match.update(STEP, you); world.update(STEP); } return Infinity; };
  // Walking on is what starts the match.
  until(() => false, 0.1);
  return { match, you, until, said, folk, bench: match as unknown as Inside };
}

/** Puts the ball at your feet. */
function hand(bench: Inside, { x, z }: Vector3) { bench.ball.setTranslation({ x: x - 1.8, y: 2, z }, true); bench.ball.setLinvel({ x: 0, y: 0, z: 0 }, true); bench.take("you"); }

/** Kicks the ball at the Kop end, again and again, and says how each of them ended and how high it got. */
function shots(n: number, away: number, power: number) {
  const g = game(new Vector3(PITCH.x + away, 1.4, MIDDLE.z)), ends: string[] = [];
  let high = 0, fast = 0;
  for (let i = 0; i < n; i++) {
    g.until(() => !g.match.state.over, 6);
    g.you.at.set(PITCH.x + away, 1.4, MIDDLE.z - 5 + (i * 7) % 11); g.you.way.set(-1, 0, 0);
    hand(g.bench, g.you.at);
    g.until(() => false, 0.15);
    g.said.length = 0;
    const from = g.match.state.ball.x;
    g.match.kick(g.you.at, g.you.way, power);
    g.until(() => { high = Math.max(high, g.match.state.ball.y); return false; }, 0.2); fast = Math.max(fast, (from - g.match.state.ball.x) / 0.2);
    // What a goalkeeper or a defender does to it later on is not the kick.
    let time = 0;
    g.until(() => { if ((time += STEP) < 0.25) high = Math.max(high, g.match.state.ball.y); return g.said.some((m) => ["goal", "saved", "held", "over", "wide", "post"].includes(m.what)); }, 2);
    ends.push(g.said.find((m) => ["goal", "saved", "held", "over", "wide", "post"].includes(m.what))?.what ?? "nothing");
  }
  return { share: (...what: string[]) => ends.filter((e) => what.includes(e)).length / n, high, fast };
}

describe("shooting", () => {
  test("the goalkeeper stops some and lets some in", () => {
    const { share } = shots(90, 17, 0.62);
    expect(share("goal")).toBeGreaterThan(0.2); expect(share("goal")).toBeLessThan(0.75);
    expect(share("saved", "held")).toBeGreaterThan(0.12);
  }, 60_000);

  test("the longer you hold it, the faster and higher it goes", () => {
    const tap = shots(12, 22, 0.08), full = shots(12, 22, 1);
    expect(full.fast).toBeGreaterThan(tap.fast * 1.5);
    expect(tap.high).toBeLessThan(3.4); expect(full.high).toBeGreaterThan(4.6);
    expect(full.share("goal")).toBeGreaterThan(tap.share("goal"));
  }, 60_000);

  test("all of it from outside the box finds the top corner, and from close in it goes over the bar", () => {
    const far = shots(24, 23, 1), near = shots(24, 9, 1);
    expect(far.share("goal")).toBeGreaterThan(0.25);
    expect(near.share("over", "post")).toBeGreaterThan(0.5); expect(near.share("goal")).toBeLessThan(0.15);
  }, 60_000);
});

describe("the team", () => {
  test("the first ball after you walk on comes to you soon, and it stays at your feet while you run", () => {
    const waits: number[] = [];
    for (let n = 0; n < 12; n++) {
      const { match, you, until } = game(new Vector3(PITCH.x + 24 + (n % 4) * 8, 1.4, PITCH.z + 6 + (n * 5) % 22));
      waits.push(until(() => match.state.holder === "you", 25));
      const { x } = you.at, way = x > MIDDLE.x ? -1 : 1;
      expect(until(() => match.state.holder !== "you", 0.8, (t) => { you.at.x = x + way * t * 15; you.way.set(way, 0, 0); })).toBe(Infinity);
    }
    waits.sort((a, b) => a - b);
    expect(waits[6]!).toBeLessThan(4); expect(waits[11]!).toBeLessThan(15);
  }, 60_000);

  test("it is your kick-off, and the score starts from nothing", () => {
    const { said, match, until, you } = game(new Vector3(MIDDLE.x + 6, 1.4, MIDDLE.z));
    expect(said[0]!.what).toBe("kick-off");
    expect(match.state).toMatchObject({ side: "home", score: { home: 0, away: 0, yours: 0 } });
    // Stepping off for a moment doesn't start it all over again.
    you.at.set(MIDDLE.x, 1.4, PITCH.z + PITCH.d + 6); until(() => false, 3); you.at.set(MIDDLE.x, 1.4, MIDDLE.z); until(() => false, 0.5);
    expect(said.filter((m) => m.what === "kick-off").length).toBe(1);
  }, 60_000);

  test("your pass goes to whoever you look at", () => {
    const { match, you, until, bench } = game(new Vector3(MIDDLE.x + 2, 1.4, MIDDLE.z));
    let found = 0;
    for (let n = 0; n < 24; n++) {
      until(() => !match.state.over, 6);
      hand(bench, you.at);
      you.way.set(-1, 0, n % 2 ? 0.7 : -0.7).normalize();
      until(() => false, 0.3);
      expect(match.chance).toBe("pass");
      const to = SQUAD.findIndex((p) => p.name === match.mate);
      expect(to).toBeGreaterThan(0); expect(to).toBeLessThan(5);
      match.give();
      if (until(() => match.state.holder !== null, 3) < 3 && match.state.holder === to) found++;
    }
    expect(found).toBeGreaterThan(14);
  }, 60_000);

  test("whoever has it passes to you when you call for it", () => {
    const { match, until, bench } = game(new Vector3(MIDDLE.x + 6, 1.4, MIDDLE.z + 8));
    let got = 0;
    for (let n = 0; n < 20; n++) {
      until(() => !match.state.over, 6);
      bench.restart(1 + (n % 4)); bench.take(1 + (n % 4)); until(() => false, 0.1);
      if (match.chance === "call") match.call();
      if (until(() => match.state.holder === "you", 3.5) < 3.5) got++;
    }
    expect(got).toBeGreaterThan(13);
  }, 60_000);

  test("they play on without you when you walk off", () => {
    const { match, you, until } = game(new Vector3(MIDDLE.x, 1.4, MIDDLE.z));
    until(() => match.state.holder === "you", 20);
    you.at.set(MIDDLE.x, 1.4, PITCH.z + PITCH.d + 20);
    expect(until(() => typeof match.state.holder === "number", 10)).toBeLessThan(10);
    expect(match.chance).toBeNull();
    let mine = 0;
    until(() => { if (match.state.receiver === "you" || match.state.holder === "you") mine++; return false; }, 20);
    expect(mine).toBe(0);
  }, 60_000);

  test("nobody stands about: the ball is never lost for long", () => {
    const { match, you, until } = game(new Vector3(MIDDLE.x, 1.4, MIDDLE.z));
    let lost = 0, longest = 0;
    const seen = new Set<string>();
    until(() => { const { holder, over } = match.state; lost = holder === null && !over ? lost + STEP : 0; longest = Math.max(longest, lost); if (holder !== null) seen.add(holder === "you" || holder < 5 ? "home" : "away"); return false; }, 240, (t) => { you.at.set(MIDDLE.x + Math.sin(t * 0.5) * 20, 1.4, MIDDLE.z + Math.cos(t * 0.3) * 10); });
    expect(longest).toBeLessThan(9); expect([...seen].sort()).toEqual(["away", "home"]);
  }, 60_000);

  test("everybody has a place to start, on their own side", () => {
    expect(HOMES.length).toBe(SQUAD.length);
    HOMES.forEach(({ x, z }, i) => { expect(i < 5 ? x >= MIDDLE.x : x <= MIDDLE.x).toBe(true); expect(z > PITCH.z && z < PITCH.z + PITCH.d).toBe(true); });
  });
});

describe("tackling", () => {
  test("your slide mostly wins it, and the one you took it off knows about it", () => {
    let won = 0, missed = 0;
    const { match, you, until, said, bench, folk } = game(new Vector3(MIDDLE.x, 1.4, MIDDLE.z));
    for (let n = 0; n < 40; n++) {
      until(() => !match.state.over, 6);
      const i = 6 + (n % 4), who = folk.people.filter((p) => p.part.led)[i]!;
      bench.restart(i, { x: MIDDLE.x - 10, z: MIDDLE.z }); who.at.x = MIDDLE.x - 10; who.at.z = MIDDLE.z; until(() => match.state.holder === i, 1);
      you.at.set(who.at.x + 6, 1.4, who.at.z); until(() => false, STEP * 2);
      if (match.chance !== "tackle") continue;
      said.length = 0;
      const way = match.tackle()!;
      until(() => said.some((m) => m.what === "tackle" || m.what === "missed"), 0.7, (t) => { if (t < 0.34) you.at.addScaledVector(way, 26 * STEP); });
      if (said.some((m) => m.what === "tackle" && m.by.you)) { won++; expect(match.state.holder).toBe("you"); } else missed++;
    }
    expect(won + missed).toBeGreaterThan(25);
    expect(won / (won + missed)).toBeGreaterThan(0.5); expect(missed).toBeGreaterThan(0);
  }, 60_000);

  test("stand still with the ball and they take it off you", () => {
    let robbed = 0;
    for (let n = 0; n < 16; n++) {
      const { until, said, bench, you } = game(new Vector3(MIDDLE.x - 4 + (n % 8), 1.4, MIDDLE.z - 6 + (n % 8) * 2));
      until(() => false, 0.5); hand(bench, you.at); said.length = 0;
      if (until(() => said.some((m) => m.what === "robbed"), 9) < 9) robbed++;
    }
    expect(robbed).toBeGreaterThan(7);
  }, 60_000);
});

describe("the commentator", () => {
  const me: Player = { you: true, name: "Johnmicheal", side: "home" }, isak: Player = { you: false, name: "Isak", side: "home" }, them: Player = { you: false, name: null, side: "away" };
  const goal = (over: Partial<Extract<Moment, { what: "goal" }>>): Moment => ({ what: "goal", by: me, own: false, from: 9, high: false, power: 0.4, setUp: null, yours: 1, ...over });
  const every = (m: Moment) => new Set(Array.from({ length: 60 }, () => commentary(m)!.text));

  test("knows a screamer from a tap-in", () => {
    const far = every(goal({ from: BOX.deep + 6, power: 0.9, high: true })), near = every(goal({ from: 3 }));
    expect([...far].some((t) => t.includes("screamer"))).toBe(true); expect([...far].some((t) => t.includes("rocket"))).toBe(true);
    expect([...near].some((t) => t.includes("tap-in"))).toBe(true);
    for (const line of near) expect(far.has(line)).toBe(false);
  });
  test("says who did it, and who laid it on", () => {
    expect([...every(goal({ by: isak, setUp: me }))].every((t) => t.includes("Isak") && t.includes("Johnmicheal"))).toBe(true);
    expect([...every(goal({ yours: 3, from: 20 }))].every((t) => /hat-trick|three/i.test(t))).toBe(true);
    expect([...every({ what: "saved", by: them, keeper: "Alisson", from: 9 })].every((t) => t.includes("Alisson"))).toBe(true);
    expect(commentary({ what: "score", home: 2, away: 1 })!.text).toBe("Liverpool 2, Visitors 1");
  });
  test("never says the same thing twice in a row", () => {
    let before = "";
    for (let i = 0; i < 200; i++) { const { text } = commentary(goal({ from: 20, power: 0.9 }))!; expect(text).not.toBe(before); before = text; }
  });
  test("keeps it short enough to read while you play", () => {
    for (const line of EVERY_LINE) { expect(line.replaceAll("{me}", "Johnmicheal").replaceAll("{who}", "Ekitike").length).toBeLessThanOrEqual(48); expect(line).not.toMatch(/[—–]/); }
  });
});
