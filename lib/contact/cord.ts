import { Vector3 } from "three";

/**
 * The phone box's cord and handset, worked out as they would really move. The whole cord is one string of beads on
 * springs: its first bead fixed to the telephone inside the box, one bead partway along held, softly, by the clip on the
 * door's edge, and the handset's weight on the end, a stiff bar hung by its top. Everything is in the box's own
 * coordinates, so it turns with the box; turning pushes the beads the way turning pushes anything carried round (out from
 * the middle, back against the turn as it starts, sideways as they move), only gentler than it really would, so a scroll
 * sets the handset swinging and does not fling it.
 */
export type CordPlace = {
  /** Where the cord leaves the telephone, and where the clip on the door holds it. */
  phone: Vector3; clip: Vector3;
  /** How much cord there is from telephone to clip, and from clip to handset; and how long the handset is. */
  inside: number; hanging: number; handset: number;
  /** The box, to keep out of: half its width, the height of its top, the ground, and the floor inside it. */
  half: number; top: number; ground: number; floor: number;
  /** The open door: where its hinge is, how far it stands open, and how wide it is. */
  hinge: Vector3; ajar: number; door: number;
};

/**
 * How it behaves: the length of cord between beads; what a bead of cord and each end of the handset weigh; how much a
 * length of cord gives (more is stretchier), how far it can stretch at most, how much the clip gives and how far the
 * cord can be pulled out of it; gravity; the
 * air's drag, how quickly a wiggle along the cord dies, and how quickly the handset stops swinging about its own top; how
 * many small steps a frame is worked out in; how much of the turning it feels, and over how long the turning is smoothed
 * before it is felt, so an uneven frame is not a jolt; and the most turning, and change of turning, it will feel at all.
 */
export const CORD = {
  length: 0.4, cordWeight: 0.12, handsetWeight: 0.6, give: 0.002, most: 1.7, clipGive: 0.001, clipSlip: 0.3, gravity: 40,
  drag: 1.1, calm: 9, steady: 2.2, steps: 12, felt: 0.16, smooth: 0.07, fastest: 9, sharpest: 60,
};

type Bead = { p: Vector3; v: Vector3; was: Vector3; w: number };
const UP = new Vector3(0, 1, 0);

export function createCord(place: CordPlace) {
  const inside = Math.max(2, Math.round(place.inside / CORD.length)), hanging = Math.max(2, Math.round(place.hanging / CORD.length));
  const held = inside, top = inside + hanging, bottom = top + 1;
  const beads: Bead[] = [];
  for (let i = 0; i <= bottom; i++) {
    const p = i <= held ? place.phone.clone().lerp(place.clip, i / held) : place.clip.clone().addScaledVector(UP, -(i <= top ? (i - held) * CORD.length : hanging * CORD.length + place.handset));
    beads.push({ p, v: new Vector3(), was: new Vector3(), w: i === 0 ? 0 : 1 / (i < top ? CORD.cordWeight : CORD.handsetWeight) });
  }
  const clip: Bead = { p: place.clip.clone(), v: new Vector3(), was: new Vector3(), w: 0 };
  const gap = new Vector3(), local = new Vector3(), push = new Vector3(), wind = new Vector3(), mean = new Vector3();
  const turning = { was: 0, speed: 0, change: 0 }, twist = { at: 0, v: 0 };

  /** Pulls two beads towards a length; the more give, the softer. Pushing only, it just keeps them from folding up. */
  const tie = (a: Bead, b: Bead, rest: number, give: number, h: number, pushOnly = false) => {
    gap.subVectors(a.p, b.p);
    const len = gap.length(), sum = a.w + b.w;
    if (!sum || (pushOnly && len > rest)) return;
    if (len < 1e-6) { if (rest > 0) return; gap.set(0, 0, 0); } else gap.divideScalar(len);
    const move = -(len - rest) / (sum + give / (h * h));
    a.p.addScaledVector(gap, a.w * move); b.p.addScaledVector(gap, -b.w * move);
  };
  /** A curly cord stretches only so far. */
  const limit = (a: Bead, b: Bead, most: number) => {
    gap.subVectors(a.p, b.p);
    const len = gap.length(), sum = a.w + b.w;
    if (len > most && sum) { const move = (len - most) / sum / len; a.p.addScaledVector(gap, -a.w * move); b.p.addScaledVector(gap, b.w * move); }
  };
  /**
   * Keeps a bead, r round, where it can be. The cord inside the box stays inside its walls, over its floor, and comes out
   * only through the doorway; everything outside stays out of the box, off the ground, and clear of the open door.
   */
  const clear = (p: Vector3, r: number, within: boolean) => {
    const wall = place.half + 0.5, mouth = 0.8;
    if (within && p.z < wall + mouth) {
      // The doorway widens smoothly just outside it, like a funnel, so a bead coming back in is eased in, not snapped.
      const room = place.half - 0.5 - r, wide = room + Math.max(0, p.z - wall) * 2.2;
      p.x = Math.min(wide, Math.max(-wide, p.x)); p.z = Math.max(-room, p.z);
      p.y = Math.max((p.z < wall ? place.floor : place.ground) + r, p.y);
    } else {
      if (p.y < place.ground + r) p.y = place.ground + r;
      const edge = wall + r;
      if (!within && p.y < place.top && Math.abs(p.x) < edge && Math.abs(p.z) < edge) {
        if (edge - Math.abs(p.x) < edge - Math.abs(p.z)) p.x = Math.sign(p.x || 1) * edge; else p.z = Math.sign(p.z || 1) * edge;
      }
    }
    local.copy(p).sub(place.hinge).applyAxisAngle(UP, -place.ajar);
    if (local.x > -place.door - r && local.x < r && Math.abs(local.z) < 0.15 + r && p.y < place.top) {
      // Out by the nearer way: off the door's face, or, near its free edge, back round the end of it.
      const off = 0.15 + r - Math.abs(local.z), round = local.x + place.door + r;
      if (round < off) local.x = -place.door - r; else local.z = Math.sign(local.z || 1) * (0.15 + r);
      p.copy(local.applyAxisAngle(UP, place.ajar).add(place.hinge));
    }
  };

  /**
   * Moves it on by a while. `turned` is how far round the box is now, `time` the clock for the breeze, and `breeze` how
   * strong that is (none while it settles). `heave` is how hard the box itself is being pushed upward: dropped, it is
   * falling and the cord floats; landing, it is stopped short and the cord is thrown down and bounces.
   */
  const step = (dt: number, turned: number, time = 0, breeze = 0, heave = 0) => {
    if (!(dt > 0)) return;
    const pull = CORD.gravity + Math.max(-CORD.gravity * 0.92, Math.min(CORD.gravity * 4, heave));
    // The turning it feels: smoothed, so one long frame is not a jolt, and never more than a box could be spun.
    const raw = Math.max(-CORD.fastest, Math.min(CORD.fastest, (turned - turning.was) / dt)), was = turning.speed;
    turning.was = turned;
    turning.speed += (raw - turning.speed) * (1 - Math.exp(-dt / CORD.smooth));
    turning.change = Math.max(-CORD.sharpest, Math.min(CORD.sharpest, (turning.speed - was) / dt));
    const h = dt / CORD.steps, w = turning.speed, a = turning.change;
    wind.set(Math.sin(time * 1.3) + 0.4 * Math.sin(time * 2.9), 0, 0.7 * Math.sin(time * 0.9 + 1)).multiplyScalar(breeze).applyAxisAngle(UP, -turned);
    const keep = Math.exp(-CORD.drag * h), calm = 1 - Math.exp(-CORD.calm * h), steady = 1 - Math.exp(-CORD.steady * h);
    for (let s = 0; s < CORD.steps; s++) {
      for (const b of beads) if (b.w) {
        // Out from the middle, back against a change of turn, and sideways across its own movement.
        push.set(w * w * b.p.x - a * b.p.z - 2 * w * b.v.z, 0, w * w * b.p.z + a * b.p.x + 2 * w * b.v.x).multiplyScalar(CORD.felt);
        b.v.y -= pull * h; b.v.addScaledVector(wind, h).addScaledVector(push, h);
        b.was.copy(b.p); b.p.addScaledVector(b.v, h);
      }
      for (let i = 0; i < top; i++) tie(beads[i]!, beads[i + 1]!, CORD.length, CORD.give, h);
      for (let i = 0; i < top - 1; i++) tie(beads[i]!, beads[i + 2]!, CORD.length * 1.8, 0.002, h, true);
      tie(beads[held]!, clip, 0, CORD.clipGive, h);
      for (let i = 0; i < top; i++) limit(beads[i]!, beads[i + 1]!, CORD.length * CORD.most);
      tie(beads[top]!, beads[bottom]!, place.handset, 0, h);
      for (let i = 1; i <= bottom; i++) if (i !== held) clear(beads[i]!.p, i >= top ? 0.42 : 0.18, i < held);
      tie(beads[top]!, beads[bottom]!, place.handset, 0, h);
      // The clip has the last word: the cord can pull a little way out of it, and no further.
      limit(beads[held]!, clip, CORD.clipSlip);
      for (const b of beads) if (b.w) b.v.subVectors(b.p, b.was).multiplyScalar(keep / h);
      // A wiggle running along the cord dies quickly, as it does in a real one: each bead is drawn towards moving as its
      // neighbours do. And the handset stops swinging about its own top.
      for (let i = 1; i < top; i++) { mean.addVectors(beads[i - 1]!.v, beads[i + 1]!.v).multiplyScalar(0.5); beads[i]!.v.lerp(mean, calm); }
      beads[bottom]!.v.lerp(beads[top]!.v, steady);
    }
    // The handset twists on the cord: it lags as a turn starts, overshoots as it stops, and settles back.
    twist.v += (-14 * twist.at - 3 * twist.v - a * CORD.felt * 2) * dt; twist.at += twist.v * dt;
    twist.at = Math.max(-1.6, Math.min(1.6, twist.at));
  };

  return {
    beads,
    /** The cord's middle line, telephone to handset: the beads' own positions, which move in place. */
    line: beads.slice(0, top + 1).map((b) => b.p),
    /** The handset's two ends. */
    top: beads[top]!.p, bottom: beads[bottom]!.p,
    step,
    /** How far the handset is twisted round from how it hangs. */
    get twist() { return twist.at; },
    /** A knock on the handset, as a speed. */
    knock(by: Vector3) { beads[top]!.v.addScaledVector(by, 0.7); beads[bottom]!.v.add(by); },
    /** Lets it hang until it is still, before it is first seen. */
    settle(turned = 0) { turning.was = turned; for (let i = 0; i < 720; i++) step(1 / 120, turned); for (const b of beads) b.v.set(0, 0, 0); twist.at = twist.v = 0; },
    /** How fast its fastest bead is moving. */
    speed() { return Math.max(...beads.map((b) => b.v.length())); },
    counts: { held, top, bottom },
  };
}
export type Cord = ReturnType<typeof createCord>;
