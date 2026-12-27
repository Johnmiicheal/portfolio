import { Ground } from "./ground";
import { COLORS, type Color, type Kind, type Part, type Print, type Turn } from "./parts";
import type { ModelId } from "./models";
import type { Berth, Patch, Seat, SetId, Spot, Town, Treasure, Water } from "./town";

const PAINTS = Object.keys(COLORS) as Color[];
export type Packed = [kind: Kind, color: number, x: number, y: number, z: number, w: number, d: number, h: number, turn: Turn, clip: 0 | 1, print?: Print];
/** The land as runs of the same cell: how many, how high, what colour, paved or not. A height of 0 is sea. */
type Run = [count: number, level: number, color: number, smooth: 0 | 1];
export type PackedTown = {
  w: number; d: number; land: Run[]; scenery: Packed[]; start: Spot; page: Patch; podium: Patch;
  sets: { id: SetId; door: Spot; parts: Packed[] }[];
  lots: [ModelId, Spot][]; gold: [SetId, Treasure][]; seats: readonly Seat[]; sea: Water; boats: readonly Berth[]; pier: Patch;
};

function fold(p: Part): Packed {
  const packed: Packed = [p.kind, PAINTS.indexOf(p.color), p.x, p.y, p.z, p.w, p.d, p.h, p.turn, p.clip ? 1 : 0];
  if (p.print) packed.push(p.print);
  return packed;
}
const unfold = ([kind, color, x, y, z, w, d, h, turn, clip, print]: Packed): Part => ({ kind, color: PAINTS[color]!, x, y, z, w, d, h, turn, ...(clip && { clip: true }), ...(print && { print }) });

/** One model's parts, packed to send and unpacked to build: for anything that wants a model without the whole town. */
export const packParts = (parts: readonly Part[]): Packed[] => parts.map(fold);
export const unpackParts = (packed: readonly Packed[]): Part[] => packed.map(unfold);

export function pack({ w, d, ground, sets, scenery, doors, lots, gold, ...rest }: Town): PackedTown {
  const land: Run[] = [];
  for (let z = 0; z < d; z++) for (let x = 0; x < w; x++) {
    const cell = ground.at(x, z), last = land.at(-1);
    const [level, color, smooth] = cell ? [cell.level, PAINTS.indexOf(cell.color), cell.smooth ? 1 : 0] as const : [0, 0, 0] as const;
    if (last && last[1] === level && last[2] === color && last[3] === smooth) last[0]++;
    else land.push([1, level, color, smooth]);
  }
  return { ...rest, w, d, land, lots: [...lots], gold: [...gold], scenery: scenery.map(fold), sets: [...sets].map(([id, parts]) => ({ id, door: doors.get(id)!, parts: parts.map(fold) })) };
}

export function unpack({ w, d, land, sets, scenery, lots, gold, ...rest }: PackedTown): Town {
  const ground = new Ground(w, d);
  let n = 0;
  for (const [count, level, color, smooth] of land) {
    if (level) for (let i = n; i < n + count; i++) ground.set(i % w, Math.floor(i / w), { level, color: PAINTS[color]!, smooth: smooth === 1 });
    n += count;
  }
  return { ...rest, w, d, ground, lots: new Map(lots), gold: new Map(gold), scenery: scenery.map(unfold), sets: new Map(sets.map((s) => [s.id, s.parts.map(unfold)])), doors: new Map(sets.map((s) => [s.id, s.door])) };
}
