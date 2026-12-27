import type { Brick } from "./world";

/** How big he gets, step by step, the way a mushroom does it: up, a bit back, further up, until he is five times the size. */
const GROW = [1, 2.6, 1.6, 3.4, 2.4, 4.2, 3.2, 5] as const;
/** Seconds a step lasts, and how long he stays big before it all goes back the other way. */
const STEP = 0.11, LASTS = 8;
/** How much of a letter has to be off the hill for it to count as knocked down, and how much back on for the name to count as built again. */
const DOWN = 0.6, BUILT = 0.9;

/** How big he is this many seconds after it started. */
export function sizeAt(t: number): number {
  if (t < 0) return 1;
  if (t < LASTS) return GROW[Math.min(GROW.length - 1, Math.floor(t / STEP))]!;
  const back = Math.floor((t - LASTS) / STEP);
  return back < GROW.length ? GROW[GROW.length - 1 - back]! : 1;
}
/** When it is all over and he is his own size again. */
export const OVER = LASTS + GROW.length * STEP;

/** The bricks of the name, a letter at a time: whatever stands in one run of columns, with nothing between it and the next. */
export function lettersOf(bricks: readonly Brick[]): Brick[][] {
  const named = bricks.filter((b) => b.from === "about" && "cell" in b.home).sort((a, b) => a.cell.x - b.cell.x), out: Brick[][] = [];
  let end = -Infinity;
  for (const brick of named) {
    // Touching still counts as the same letter. Only a gap starts a new one.
    if (brick.cell.x > end) out.push([]);
    out.at(-1)!.push(brick);
    end = Math.max(end, brick.cell.x + brick.cell.w);
  }
  return out;
}

/**
 * The easter egg. Knock every letter of the name off the hill and he grows five times bigger and lights up, for eight
 * seconds. It only happens again once the name has been put back up.
 */
export class Super {
  private readonly letters: Brick[][];
  /** Seconds since it started, or nothing if it isn't on. */
  private time: number | null = null;
  private armed = true;
  onStart: (() => void) | null = null;
  onEnd: (() => void) | null = null;

  constructor(bricks: readonly Brick[]) { this.letters = lettersOf(bricks); }

  private share = (letter: readonly Brick[]) => letter.filter((b) => b.where.at !== "set").length / letter.length;
  /** Every letter is down. */
  get floored() { return this.letters.every((l) => this.share(l) >= DOWN); }

  /** Looks at the name. `able` says whether he is somewhere he could grow: on his feet, out of the car and off the bench. */
  look(able: boolean) {
    if (this.time !== null) return;
    if (!this.armed) { if (this.letters.every((l) => this.share(l) <= 1 - BUILT)) this.armed = true; return; }
    if (able && this.floored) this.go();
  }
  /** Straight away, whatever state the name is in. */
  go() { this.time = 0; this.armed = false; this.onStart?.(); }

  /** How big he is, and how lit up, from 0 to 1. */
  update(seconds: number): { size: number; lit: number } {
    if (this.time === null) return { size: 1, lit: 0 };
    const t = this.time += seconds;
    if (t >= OVER) { this.time = null; this.onEnd?.(); return { size: 1, lit: 0 }; }
    const lit = Math.min(1, t / 0.3, (OVER - t) / 0.5);
    return { size: sizeAt(t), lit: lit * (0.86 + 0.14 * Math.sin(t * 9)) };
  }
  get on() { return this.time !== null; }
}
