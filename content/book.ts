import type { ModelId } from "@/lib/bricks/models";
import type { Color, Kind, Part } from "@/lib/bricks/parts";
import type { SetId } from "@/lib/bricks/town";
import { FEATURED, MORE } from "./site";

/** The order you turn the pages in. */
export const PAGES: readonly SetId[] = ["about", "career", ...[...FEATURED, ...MORE].map((p) => p.slug as ModelId), "mailbox"];

export const TITLES = {
  about: "Johnmicheal",
  career: "Career, from the ground up",
  mailbox: "Say hi",
  ...Object.fromEntries([...FEATURED, ...MORE].map((p) => [p.slug, p.name])),
} as Record<SetId, string>;

/** Short enough for a sign, or for one brick in a wall. */
export const LABELS = {
  ...TITLES, about: "Me", career: "Career", airobosoc: "AI Robotics Society", greynote: "Greynote", whop: "Whop Wins", nest: "Nest", quasar: "Quasar",
} as Record<SetId, string>;

export const isPage = (id: string): id is SetId => (PAGES as readonly string[]).includes(id);

export type Piece = { kind: Kind; w: number; d: number; h: number; color: Color; count: number };
/** What a model is made of: how many bricks in all, and the ones it uses most. */
export type PartsList = { total: number; most: readonly Piece[] };
export type PartsLists = Readonly<Record<ModelId, PartsList>>;

const KINDS_SHOWN = 5;
/** The parts a small drawing can do justice to. */
const DRAWN: ReadonlySet<Kind> = new Set(["brick", "tile", "round", "cone", "slope"]);

export function partsList(parts: readonly Part[]): PartsList {
  const kinds = new Map<string, Piece>();
  for (const { kind, color, h, ...p } of parts) {
    const w = Math.max(p.w, p.d), d = Math.min(p.w, p.d), key = `${kind} ${color} ${w} ${d} ${h}`;
    const piece = kinds.get(key) ?? { kind, w, d, h, color, count: 0 };
    piece.count++;
    kinds.set(key, piece);
  }
  return { total: parts.length, most: [...kinds.values()].filter((k) => DRAWN.has(k.kind) && k.w * k.d <= 16).sort((a, b) => b.count - a.count || b.w * b.d - a.w * a.d).slice(0, KINDS_SHOWN) };
}
