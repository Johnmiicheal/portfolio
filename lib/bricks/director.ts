import { MIDDLE, PITCH } from "./liverpool";
import type { Spot } from "./town";

/** How long your own view is left alone after you let go of it, and how fast it swings back after that, in turns of a radian a second. */
const PATIENCE = 1.6, SWING = 1.9;

/** The view while walking, and whether you turned it yourself. */
export type Gaze = { yaw: number; pitch: number; /** Seconds since you last turned it. */ since: number };

/**
 * Everything on the island faces the front, so that is where the view wants to be. Turn it and it stays while you look
 * around, but once you walk on (or something is `calling` for it) it swings back the short way round.
 */
export function homeward(gaze: Gaze, seconds: number, { moving, calling, pitch }: { moving: boolean; calling: boolean; pitch: number }) {
  gaze.since += seconds;
  if (gaze.since < PATIENCE || !(moving || calling)) return;
  const ease = 1 - Math.exp(-2.2 * seconds), full = Math.PI * 2, off = gaze.yaw - Math.round(gaze.yaw / full) * full;
  gaze.yaw -= Math.sign(off) * Math.min(Math.abs(off), SWING * seconds, Math.max(Math.abs(off) * ease, 0.0004));
  gaze.pitch += (pitch - gaze.pitch) * ease;
}

/** What the camera looks at, from how far, and how steeply. */
export type Shot = Spot & { reach: number; pitch: number };

/** Near enough to the pitch to be at the match. Once you are, you have to walk a bit further off before you aren't. */
export function atTheMatch({ x, z }: Spot, already: boolean): boolean {
  const more = already ? 5 : 0;
  return x > PITCH.x - 4 - more && x < PITCH.x + PITCH.w + 4 + more && z > PITCH.z - 3 - more && z < PITCH.z + PITCH.d + 9 + more;
}

const LENS = 2 * Math.tan((18 * Math.PI) / 180), ROOM = 24;
/** The way it looks on television: from the side, with you, the ball and a goal in one picture. That is the one you attack, until you are far back in your own half. */
export function matchShot(you: Spot, ball: Spot, aspect: number): Shot {
  const goal = you.x < MIDDLE.x + 14 ? PITCH.x : PITCH.x + PITCH.w, inPlay = Math.hypot(ball.x - you.x, ball.z - you.z) < 48, xs = [you.x, goal, ...(inPlay ? [ball.x] : [])], left = Math.min(...xs), right = Math.max(...xs);
  const reach = Math.max(62, Math.min(104, (right - left + ROOM) / (LENS * aspect)));
  return { x: (left + right) / 2, z: Math.max(PITCH.z + 9, Math.min(PITCH.z + PITCH.d - 9, (inPlay ? (you.z + ball.z) / 2 : you.z) - 3)), reach, pitch: 0.6 };
}
