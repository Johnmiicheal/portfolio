/** How much work goes into a picture. */
export type Quality = {
  /** The most dots a frame may have. A big screen gets fewer dots for its size, not a slower world. */
  dots: number;
  /** Soft shade in the corners. The dearest part of the picture. */
  shade: boolean;
  /** What smooths the edges. */
  smooth: "best" | "quick" | "none";
  /** How many dots across the shadow map is, and how many frames each one lasts. */
  shadow: number; every: number;
  /** Within how many studs a brick has its soft edges and stamps. */
  close: number;
  /** How far off somebody has to be before they only move now and then. */
  crowd: number;
  /** How many snowflakes are in the air at once. */
  flakes: number;
};

/** From a machine with no graphics card to speak of, up to a good one. */
export const LEVELS: readonly Quality[] = [
  { dots: 0.75e6, shade: false, smooth: "none", shadow: 1024, every: 3, close: 0, crowd: 40, flakes: 450 },
  { dots: 1.5e6, shade: false, smooth: "quick", shadow: 2048, every: 2, close: 55, crowd: 70, flakes: 1100 },
  { dots: 2.6e6, shade: true, smooth: "best", shadow: 2048, every: 1, close: 75, crowd: 100, flakes: 2000 },
  { dots: 4.2e6, shade: true, smooth: "best", shadow: 4096, every: 1, close: 95, crowd: 120, flakes: 3000 },
];
export const BEST = LEVELS.length - 1;

/** No graphics card, so the processor would have to colour in every dot. It can, a few times a second, which is no way to walk around. */
export const HOPELESS = /swiftshader|llvmpipe|software|basic render/i;

export type Machine = { card: string; memory?: number; cores?: number };
/** Where to begin. It only has to be close, because it is corrected within seconds, so it leans towards smooth. */
export function guess({ card, memory = 8, cores = 8 }: Machine): number {
  const most = memory <= 2 ? 0 : memory <= 4 || cores <= 2 ? 1 : cores <= 4 ? 2 : BEST;
  const level = HOPELESS.test(card) ? 0
    : /mali-[gt]?[4-6]\d|adreno.*[3-5]\d\d|powervr|videocore|(hd|uhd) graphics|intel\(r\) graphics|gma|radeon.*(r[2-5]|hd)|geforce.*(gt |[4-8]\d\dm)/i.test(card) ? 1
      : /nvidia|geforce rtx|radeon (rx|pro)|apple m\d|apple gpu/i.test(card) ? BEST : 2;
  return Math.min(level, most);
}

/** Longer than this between frames is a struggle, and shorter than this has room to spare. Both in milliseconds. */
const SLOW = 21.5, EASY = 17.6;
/** Frames looked at before deciding, and how long a level has to go well before trying a better one. */
const LOOK = 80, SETTLED = 12_000;
/** A pause longer than this is the browser doing something else. */
const PAUSE = 250;

/** Watches how long frames take and says when to do more or less. Every level gets one chance to prove too much. */
export class Governor {
  private times: number[] = [];
  private calm = 0;
  private most = BEST;

  constructor(public level: number, private readonly change: (level: number) => void) {}

  /** Starts looking again, after something that says nothing about how fast the machine is. */
  rest() { this.times.length = 0; }

  frame(long: number) {
    if (long > PAUSE) return this.rest();
    this.times.push(long);
    this.calm += long;
    if (this.times.length < LOOK) return;
    // Three frames in four have to make it. One hiccup doesn't count, and neither does a run of good luck.
    const typical = this.times.sort((a, b) => a - b)[Math.floor(LOOK * 0.75)]!;
    this.rest();
    if (typical > EASY) this.calm = 0;
    if (typical > SLOW && this.level > 0) { this.most = this.level - 1; this.go(this.level - 1); }
    else if (this.calm > SETTLED && this.level < this.most) this.go(this.level + 1);
  }

  private go(level: number) { this.level = level; this.calm = 0; this.change(level); }
}

const SAVED = "level";
/** What this machine managed last time. */
export function remembered(): number | null { try { const n = Number(localStorage.getItem(SAVED) ?? NaN); return LEVELS[n] ? n : null; } catch { return null; } }
export function remember(level: number) { try { localStorage.setItem(SAVED, String(level)); } catch { /* A private window. It will find out again next time. */ } }
