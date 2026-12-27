import { type BufferGeometry, Color, CylinderGeometry, Euler, Group, InstancedMesh, Matrix4, MeshStandardMaterial, Quaternion, SphereGeometry, Vector3 } from "three";
import { MIDDLE, PITCH, ROWS, STANDS } from "./liverpool";
import type { ModelId } from "./models";
import { dice, PLATE } from "./parts";
import { softBox } from "./soft";
import { type Spot, STAND, type Town } from "./town";

type Limb = "body" | "head" | "armL" | "armR" | "legL" | "legR";
type Form = "box" | "round" | "wheel" | "dome";
/** One block of a body: which limb it belongs to, how big it is, and where its middle is from the joint. */
type Block = { limb: Limb; form: Form; size: readonly [number, number, number]; at: readonly [number, number, number]; color: string };

/** Where each limb is joined on, for someone standing with their feet at 0, facing +z. */
const JOINTS: Record<Limb, readonly [number, number, number]> = { legL: [-0.42, 1.35, 0], legR: [0.42, 1.35, 0], body: [0, 1.35, 0], armL: [-1.02, 2.72, 0], armR: [1.02, 2.72, 0], head: [0, 2.92, 0] };
const LIMBS = Object.keys(JOINTS) as Limb[];
const FORMS: Record<Form, () => BufferGeometry> = {
  box: () => softBox(1, 1, 1, 0.08),
  round: () => new CylinderGeometry(0.5, 0.5, 1, 12),
  wheel: () => new CylinderGeometry(0.5, 0.5, 1, 14).rotateZ(Math.PI / 2),
  dome: () => new SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 2, 1),
};

const INK = "#15171a", WHITE = "#f4f4f0";
const SKIN = ["#6b3d23", "#8a5230", "#a86b42", "#c98e63", "#e6b78f", "#54301c"], HAIR = ["#17110e", "#2b1a12"];
const b = (limb: Limb, form: Form, size: Block["size"], at: Block["at"], color: string): Block => ({ limb, form, size, at, color });

type Look = { skin: string; hair: string; top: string; legs: string; shoes?: string };
type Hair = "flat" | "puffs" | "bun" | "bob";

/** Somebody. Blocky like Johnmicheal, but plainer, so there is never a doubt who he is. */
function somebody({ skin, hair, top, legs, shoes = INK }: Look, style: Hair | null): Block[] {
  const out: Block[] = [];
  for (const [leg, arm, side] of [["legL", "armL", -1], ["legR", "armR", 1]] as const) {
    out.push(b(leg, "box", [0.76, 1.1, 0.84], [0, -0.52, 0], legs), b(leg, "box", [0.78, 0.3, 1.06], [0, -1.2, 0.1], shoes));
    out.push(b(arm, "box", [0.46, 1.05, 0.56], [side * 0.06, -0.42, 0], top), b(arm, "box", [0.42, 0.36, 0.46], [side * 0.06, -1.08, 0.02], skin));
  }
  out.push(b("body", "box", [1.72, 1.56, 1], [0, 0.78, 0], top), b("head", "box", [1.4, 1.14, 1.24], [0, 0.57, 0], skin));
  for (const x of [-0.29, 0.29]) out.push(b("head", "box", [0.17, 0.24, 0.06], [x, 0.62, 0.62], INK));
  out.push(b("head", "box", [0.44, 0.08, 0.06], [0, 0.3, 0.62], INK));
  if (style) out.push(b("head", "box", [1.48, 0.4, 1.32], [0, 1.18, -0.02], hair), b("head", "box", [1.46, 0.6, 0.3], [0, 0.82, -0.55], hair), b("head", "round", [0.56, 0.18, 0.56], [0, 1.45, 0], hair));
  if (style === "puffs") for (const x of [-0.86, 0.86]) out.push(b("head", "round", [0.62, 0.6, 0.62], [x, 1.16, -0.1], hair));
  if (style === "bun") out.push(b("head", "dome", [0.8, 0.6, 0.8], [0, 1.36, -0.2], hair));
  if (style === "bob") for (const x of [-0.72, 0.72]) out.push(b("head", "box", [0.2, 0.9, 1], [x, 0.72, -0.12], hair));
  return out;
}

const pupil = (look: Look, style: Hair, bag: string): Block[] => [
  ...somebody(look, style), b("body", "box", [1.2, 1.15, 0.5], [0, 0.85, -0.7], bag), b("body", "box", [0.8, 0.44, 0.16], [0, 0.6, -0.98], WHITE),
  b("body", "box", [1.8, 0.5, 1.08], [0, 0.22, 0], look.legs), b("body", "box", [0.28, 0.6, 0.06], [0, 1.1, 0.52], look.legs),
];
/** Market traders, in a wrapped headtie or a cap, with an apron for the money. */
const trader = (look: Look, cloth: string, trim: string, cap: boolean): Block[] => [
  ...somebody(look, null), b("body", "box", [1.4, 1.1, 0.12], [0, 0.55, 0.52], trim), b("body", "box", [0.9, 0.4, 0.1], [0, 0.42, 0.6], cloth),
  ...(cap ? [b("head", "box", [1.5, 0.62, 1.34], [0, 1.3, 0], cloth), b("head", "box", [1.1, 0.3, 1], [0.24, 1.7, 0], cloth)]
    : [b("head", "round", [1.72, 0.42, 1.6], [0, 1.2, 0], cloth), b("head", "round", [1.9, 0.44, 1.5], [0.08, 1.58, -0.06], trim), b("head", "dome", [1.5, 0.6, 1.2], [-0.12, 1.78, -0.1], cloth)]),
];
const shopper = (look: Look, style: Hair, basket: string): Block[] => [...somebody(look, style), b("armR", "box", [0.9, 0.5, 0.8], [0.1, -1.5, 0], basket), b("armR", "dome", [0.5, 0.4, 0.5], [0.1, -1.26, 0], "#d23b2a")];
const cook = (look: Look): Block[] => [...somebody(look, null), b("head", "round", [1.36, 0.5, 1.24], [0, 1.3, 0], WHITE), b("head", "dome", [1.7, 0.7, 1.6], [0, 1.5, 0], WHITE), b("body", "box", [0.5, 0.2, 0.1], [0, 1.42, 0.52], "#d23b2a")];
const crew = (look: Look): Block[] => [...somebody(look, "flat"), b("head", "box", [1.52, 0.34, 1.36], [0, 1.24, 0], "#0b7a6e"), b("head", "box", [1.1, 0.12, 0.6], [0, 1.1, -0.86], "#0b7a6e"), b("head", "wheel", [1.72, 0.5, 0.5], [0, 0.6, 0], INK)];

/** A robot on wheels, with its face on a screen. */
const rover = (shell: string, light: string): Block[] => [
  ...(["legL", "legR"] as const).flatMap((leg, i) => [-0.55, 0.55].map((z) => b(leg, "wheel", [0.4, 1, 1], [(i ? 1 : -1) * 0.5, -0.85, z], INK))),
  b("body", "box", [1.7, 0.95, 1.9], [0, 0.1, 0], shell), b("body", "box", [1.5, 0.2, 1.7], [0, 0.68, 0], light), b("body", "round", [0.4, 0.9, 0.4], [0, 1.15, 0], "#8d959c"),
  b("head", "box", [1.8, 1.15, 1.05], [0, 0.55, 0], shell), b("head", "box", [1.5, 0.8, 0.1], [0, 0.55, 0.52], INK),
  ...[-0.36, 0.36].map((x) => b("head", "box", [0.26, 0.36, 0.06], [x, 0.58, 0.59], light)), b("head", "round", [0.1, 0.6, 0.1], [0.5, 1.4, 0], "#8d959c"), b("head", "dome", [0.36, 0.36, 0.36], [0.5, 1.66, 0], light),
  ...(["armL", "armR"] as const).flatMap((arm, i) => [b(arm, "box", [0.24, 1, 0.24], [(i ? 1 : -1) * 0.06, -0.45, 0], "#8d959c"), b(arm, "box", [0.46, 0.3, 0.5], [(i ? 1 : -1) * 0.06, -1.05, 0.06], light)]),
];
/** And one that has learned to walk. */
const android = (shell: string, light: string): Block[] => [
  ...(["legL", "legR"] as const).flatMap((leg) => [b(leg, "round", [0.4, 0.9, 0.4], [0, -0.45, 0], "#8d959c"), b(leg, "box", [0.76, 0.42, 1.1], [0, -1.14, 0.1], shell)]),
  b("body", "box", [1.7, 1.5, 1.1], [0, 0.76, 0], shell), b("body", "round", [0.6, 0.12, 0.6], [0, 1.1, 0], light), b("body", "box", [0.9, 0.5, 0.1], [0, 0.8, 0.54], light),
  b("head", "box", [1.5, 1.1, 1.2], [0, 0.6, 0], shell), b("head", "box", [1.24, 0.42, 0.1], [0, 0.66, 0.6], INK), ...[-0.3, 0.3].map((x) => b("head", "round", [0.24, 0.24, 0.24], [x, 0.66, 0.6], light)),
  ...[-0.84, 0.84].map((x) => b("head", "wheel", [0.2, 0.5, 0.5], [x, 0.62, 0], light)),
  ...(["armL", "armR"] as const).flatMap((arm, i) => [b(arm, "round", [0.34, 0.9, 0.34], [(i ? 1 : -1) * 0.06, -0.4, 0], "#8d959c"), b(arm, "box", [0.5, 0.4, 0.5], [(i ? 1 : -1) * 0.06, -1, 0], shell)]),
];

/** Orange overalls, and a flag in one hand. */
const marshal = (look: Look, flag: string): Block[] => [...somebody(look, "flat"), b("head", "round", [1.5, 0.5, 1.4], [0, 1.28, 0], "#f6f6f2"), b("armR", "box", [0.12, 2.6, 0.12], [0.1, -0.2, 0.3], "#8d959c"), b("armR", "box", [0.1, 1, 1.5], [0.1, 0.6, 1.1], flag)];
const duck = (feathers: string): Block[] => [b("body", "box", [1.3, 0.8, 1.9], [0, -0.95, 0], feathers), b("body", "box", [0.9, 0.5, 0.5], [0, -0.7, -1.05], feathers), b("head", "box", [0.95, 0.9, 0.95], [0, -1.6, 0.8], feathers), b("head", "box", [0.5, 0.22, 0.5], [0, -1.68, 1.4], "#f07a2b"), ...[-0.49, 0.49].map((x) => b("head", "box", [0.06, 0.2, 0.2], [x, -1.45, 1], INK))];
const dog = (coat: string, ears: string): Block[] => [
  b("body", "box", [1.1, 1, 2.2], [0, 0.1, 0], coat), b("body", "box", [0.24, 0.24, 0.9], [0, 0.6, -1.3], coat), b("head", "box", [1.1, 1, 1], [0, -0.9, 1.3], coat), b("head", "box", [0.6, 0.44, 0.6], [0, -1.08, 1.95], ears), b("head", "box", [0.24, 0.18, 0.1], [0, -0.92, 2.28], INK),
  ...[-0.5, 0.5].flatMap((x) => [b("head", "box", [0.24, 0.6, 0.5], [x, -0.7, 1.2], ears), b("head", "box", [0.14, 0.18, 0.06], [x * 0.5, -0.72, 1.82], INK)]),
  ...(["legL", "legR"] as const).flatMap((leg, i) => [0.8, -0.8].map((z) => b(leg, "box", [0.34, 0.8, 0.4], [i ? -0.08 : 0.08, -0.95, z], coat))),
];

/** Red all over, or purple and white for the visitors, who are nobody in particular. The two who may use their hands wear something else. */
const footballer = (skin: string, hair: string, { beard = false, keeper = false, away = false } = {}): Block[] => {
  const top = keeper ? (away ? "#f5b52e" : "#1d2126") : away ? "#5b35a8" : "#c81f12", out = somebody({ skin, hair, top, legs: away ? (keeper ? INK : WHITE) : top, shoes: away ? INK : WHITE }, "flat");
  for (const [arm, side] of [["armL", -1], ["armR", 1]] as const) out.push(b(arm, "box", [0.5, 0.12, 0.6], [side * 0.06, -0.86, 0], WHITE), ...(keeper ? [b(arm, "box", [0.56, 0.5, 0.6], [side * 0.06, -1.12, 0.04], WHITE)] : []));
  out.push(b("body", "box", [0.9, 0.16, 1.06], [0, 1.52, 0], WHITE));
  if (beard) out.push(b("head", "box", [1.46, 0.36, 1.3], [0, 0.14, 0.01], hair));
  return out;
};
/** Who plays, and with what on his back. Liverpool first and then the visitors, each with their goalkeeper in front. */
export const SQUAD: readonly { name: string | null; number: number; blocks(): Block[] }[] = [
  { name: "Alisson", number: 1, blocks: () => footballer("#e8bd95", "#3a2415", { beard: true, keeper: true }) }, { name: "Wirtz", number: 7, blocks: () => footballer("#f0c9a4", "#6b4a2b") },
  { name: "Isak", number: 9, blocks: () => footballer("#7a4a2c", "#17110e") }, { name: "Ekitike", number: 22, blocks: () => footballer("#6b3f25", "#17110e") }, { name: "Barcola", number: 29, blocks: () => footballer("#a9744c", "#2b1a12") },
  { name: null, number: 1, blocks: () => footballer(SKIN[3]!, "#2b1a12", { keeper: true, away: true }) }, { name: null, number: 5, blocks: () => footballer(SKIN[1]!, "#17110e", { away: true }) },
  { name: null, number: 8, blocks: () => footballer(SKIN[4]!, "#8a5a2c", { away: true, beard: true }) }, { name: null, number: 11, blocks: () => footballer(SKIN[2]!, "#17110e", { away: true }) },
  { name: null, number: 4, blocks: () => footballer(SKIN[5]!, "#17110e", { away: true, beard: true }) },
];

type Area = { x0: number; x1: number; z0: number; z1: number };
/** Somebody either keeps to an area, or has a spot they stay at and a way they look, or goes where they are told. A spot can be up on something, and it can be a seat at the race or the match. */
type Part = { blocks: Block[]; size: number; pace: number; rest: number; lively: boolean; led?: boolean } & ({ area: Area } | { post: Spot; facing: number; up?: number; fan?: boolean });

/** Who is about, and where. Places are measured from the corner of the land they belong to. */
function cast(town: Town): Part[] {
  const roll = dice(77), pick = <T,>(of: readonly T[]) => of[Math.floor(roll() * of.length)]!, lot = (id: ModelId) => town.lots.get(id)!;
  const within = (id: ModelId, x0: number, z0: number, x1: number, z1: number): Area => { const { x, z } = lot(id); return { x0: x + x0, z0: z + z0, x1: x + x1, z1: z + z1 }; };
  const at = (id: ModelId, x: number, z: number): Spot => ({ x: lot(id).x + x, z: lot(id).z + z });
  const look = (top: string, legs: string): Look => ({ skin: pick(SKIN), hair: pick(HAIR), top, legs });
  const styles: readonly Hair[] = ["puffs", "flat", "bun", "bob"], bags = ["#d23b2a", "#f5b52e", "#7b46c4", "#2b8fd6", "#e8418f", "#8bc63f", "#f07a2b"];
  const yard = within("greynote", -8, 13, 34, 25), lab = within("airobosoc", -4, 9, 30, 25), market = within("ojami", -4, 10, 30, 25);
  return [
    ...bags.map((bag, i): Part => ({ blocks: pupil(look(WHITE, "#0b7a6e"), styles[i % 4]!, bag), size: 0.62 + roll() * 0.08, pace: 7.5 + roll() * 3, rest: 0.7, lively: true, area: yard })),
    { blocks: somebody(look("#7b46c4", "#2b3a55"), "bun"), size: 0.95, pace: 2.6, rest: 4, lively: false, area: yard },
    { blocks: rover("#f4f4f0", "#3fc3f0"), size: 0.78, pace: 5, rest: 1.6, lively: true, area: lab }, { blocks: rover("#f07a2b", "#ffe07a"), size: 0.62, pace: 7, rest: 1, lively: true, area: lab },
    { blocks: android("#c9d0d4", "#ff5fa8"), size: 0.86, pace: 3, rest: 2.4, lively: true, area: lab }, { blocks: android("#8f6fe0", "#7df0c0"), size: 0.66, pace: 4.2, rest: 1.4, lively: true, area: lab },
    { blocks: trader({ ...look("#f07a2b", "#5a331c"), skin: SKIN[0]! }, "#e8418f", "#f5b52e", false), size: 0.94, pace: 0, rest: 0, lively: true, post: at("ojami", 4.5, 6.7), facing: 0 },
    { blocks: trader({ ...look("#0b7a6e", "#2b1a12"), skin: SKIN[5]! }, "#2b5fd0", "#f4f4f0", true), size: 0.98, pace: 0, rest: 0, lively: true, post: at("ojami", 13.5, 4.7), facing: 0 },
    { blocks: trader({ ...look("#b3297a", "#17110e"), skin: SKIN[1]! }, "#8bc63f", "#7b46c4", false), size: 0.94, pace: 0, rest: 0, lively: true, post: at("ojami", 21.5, 7.7), facing: 0 },
    ...(["#d23b2a", "#2b8fd6", "#f5b52e"] as const).map((top, i): Part => ({ blocks: shopper(look(top, pick(["#2b3a55", "#5a331c", "#3c4146"])), styles[(i + 1) % 4]!, "#b9793f"), size: 0.92, pace: 3 + roll(), rest: 3, lively: false, area: market })),
    { blocks: cook(look(WHITE, "#2b3a55")), size: 0.95, pace: 0, rest: 0, lively: true, post: at("tabetai", 9, 9.4), facing: 0 },
    { blocks: crew(look("#3c4146", "#17110e")), size: 0.94, pace: 0, rest: 0, lively: false, post: at("studio", 11, 17), facing: Math.PI },
    // The crowd, with the odd empty seat.
    ...Array.from({ length: STAND.rows * 12 }, (_, i): Part[] => {
      const row = Math.floor(i / 12), shirt = pick(["#d23b2a", "#1f7f92", "#f5b52e", "#7b46c4", "#e8418f", WHITE, "#2b6fd6", "#8bc63f"]), trousers = pick(["#2b3a55", "#5a331c", "#3c4146"]), style = pick(styles), size = 0.8 + roll() * 0.12, x = STAND.x + 1.8 + (i % 12) * 2.4 + (roll() - 0.5) * 0.9;
      return roll() < 0.24 ? [] : [{ blocks: somebody(look(shirt, trousers), style), size, pace: 0, rest: 0, lively: true, fan: true, post: { x, z: STAND.z + row * 3 + 1.7 }, facing: (roll() - 0.5) * 0.4, up: (STAND.rows - row) * 3 * PLATE }];
    }).flat(),
    { blocks: marshal(look("#f07a2b", "#f07a2b"), "#f4b52e"), size: 0.92, pace: 0, rest: 0, lively: true, post: { x: 157, z: 115 }, facing: -0.3 },
    { blocks: marshal(look("#f07a2b", "#f07a2b"), "#2fae55"), size: 0.92, pace: 0, rest: 0, lively: true, post: { x: 262, z: 97 }, facing: -Math.PI / 2 },
    // The other crowd, all in red, more of them the nearer you get to the Kop.
    ...STANDS.flatMap(({ id, x, z, long, turn }) => Array.from({ length: ROWS }, (_, row) => Array.from({ length: Math.floor((long - 3) / 3) }, (_, i): Part[] => {
      const top = pick(["#c81f12", "#c81f12", "#c81f12", WHITE, "#8f1a12"]), legs = pick(["#2b3a55", "#3c4146", "#17110e"]), style = pick(styles), size = 0.8 + roll() * 0.1, along = 2 + i * 3 + (roll() - 0.5), back = 1 + row * 3 + 1.6;
      if (roll() > (id === "kop" ? 0.72 : id === "main" ? 0.4 : 0.3)) return [];
      const spot = turn === 0 ? { x: x + along, z: z + back } : turn === 1 ? { x: x + back, z: z + long - along } : { x: x + ROWS * 3 + 1 - back, z: z + along };
      return [{ blocks: somebody(look(top, legs), style), size, pace: 0, rest: 0, lively: true, fan: true, post: spot, facing: (turn * Math.PI) / 2 + (roll() - 0.5) * 0.3, up: (ROWS - row) * 3 * PLATE }];
    }).flat()).flat()),
    ...SQUAD.map(({ blocks }, i): Part => ({ blocks: blocks(), size: i % 5 ? 0.96 : 1.04, pace: 0, rest: 0, lively: true, led: true, post: HOMES[i]!, facing: i < 5 ? -Math.PI / 2 : Math.PI / 2 })),
    // Out for some air.
    ...([["#2b8fd6", 46], ["#e8418f", 82], ["#f5b52e", 196], ["#1f7f92", 226], ["#7b46c4", 180]] as const).map(([top, x], i): Part => ({ blocks: somebody(look(top, pick(["#2b3a55", "#d8b98a", "#3c4146"])), styles[i % 4]!), size: 0.92, pace: i === 2 ? 9 : 2.6 + roll(), rest: i === 2 ? 0.1 : 3, lively: i !== 2, area: { x0: x - 26, x1: x + 26, z0: 164, z1: 182 } })),
    { blocks: dog("#b9793f", "#5a331c"), size: 0.62, pace: 8, rest: 1.2, lively: true, area: { x0: 60, x1: 110, z0: 164, z1: 184 } },
    { blocks: dog("#f4f4f0", "#15171a"), size: 0.55, pace: 7, rest: 1.6, lively: true, area: { x0: 250, x1: 292, z0: 78, z1: 92 } },
    ...(["#ffd23c", "#ffd23c", "#f6f6f2"] as const).map((feathers, i): Part => ({ blocks: duck(feathers), size: 0.5 + i * 0.08, pace: 1.5, rest: 1.4, lively: false, area: { x0: 111, x1: 125, z0: 88, z1: 96 } })),
  ];
}

/** Where each of them stands for the kick-off, in the same order. Liverpool play towards the Kop, the way they like it. */
export const HOMES: readonly Spot[] = [
  { x: PITCH.x + PITCH.w - 2.4, z: MIDDLE.z }, { x: MIDDLE.x + 9, z: MIDDLE.z + 3 }, { x: MIDDLE.x + 2, z: MIDDLE.z }, { x: MIDDLE.x + 4, z: MIDDLE.z - 10 }, { x: MIDDLE.x + 4, z: MIDDLE.z + 10 },
  { x: PITCH.x + 2.4, z: MIDDLE.z }, { x: MIDDLE.x - 8, z: MIDDLE.z }, { x: MIDDLE.x - 12, z: MIDDLE.z - 9 }, { x: MIDDLE.x - 12, z: MIDDLE.z + 9 }, { x: MIDDLE.x - 18, z: MIDDLE.z },
];

const NOTICE = 7.5, ROOM = 1.7;
const turnTo = (from: number, to: number, by: number) => { const off = Math.atan2(Math.sin(to - from), Math.cos(to - from)); return from + off * Math.min(1, by); };

class Someone {
  readonly at: Spot;
  facing: number;
  private goal: Spot | null = null;
  private wait: number;
  private speed = 0;
  private stride: number;
  private greeting = 0;
  private shy = 0;
  /** A jump: how long until it starts, how far through it is, and how high it goes. */
  private jump = { in: 0, at: 1, high: 0 };
  /** What they stand on, above the ground. If somebody knocks it away they come down with it. */
  up: number;
  private falling = 0;
  private look = 0;

  constructor(readonly part: Part, private readonly world: Ways, private readonly roll: () => number) {
    this.at = "post" in part ? { ...part.post } : this.somewhere() ?? { x: (part.area.x0 + part.area.x1) / 2, z: part.area.z1 };
    this.facing = "post" in part ? part.facing : roll() * 6;
    this.wait = roll() * 2;
    this.stride = roll() * 9;
    this.up = "post" in part ? part.up ?? 0 : 0;
    this.look = roll();
  }

  private free = (x: number, z: number) => this.world.level(Math.floor(x), Math.floor(z)) > 0 && !this.world.busy?.(x, z) && ![-1, 0, 1].some((i) => [-1, 0, 1].some((j) => this.world.tall(Math.floor(x) + i, Math.floor(z) + j)));
  private somewhere(): Spot | null {
    if (!("area" in this.part)) return null;
    const { x0, x1, z0, z1 } = this.part.area;
    for (let i = 0; i < 24; i++) { const x = x0 + this.roll() * (x1 - x0), z = z0 + this.roll() * (z1 - z0); if (this.free(x, z)) return { x, z }; }
    return null;
  }
  private open(to: Spot): boolean {
    const n = Math.ceil(Math.hypot(to.x - this.at.x, to.z - this.at.z));
    for (let i = 1; i <= n; i++) if (!this.free(this.at.x + ((to.x - this.at.x) * i) / n, this.at.z + ((to.z - this.at.z) * i) / n)) return false;
    return true;
  }

  // ---- For those who go where they are told

  private hurry = 0;
  private aim = 0;
  /** How far through a kick, and how far over on one side. */
  private swing = 1;
  lying = 0;
  /** Feet first along the grass, from 0 to 1. */
  sliding = 0;
  /** Where his shirt is, for whatever is printed on it. */
  readonly shirt = new Matrix4();
  /** Runs somewhere, this fast, and looks this way once there. */
  run(to: Spot | null, pace: number, look: number) { this.goal = to && Math.hypot(to.x - this.at.x, to.z - this.at.z) > 0.6 ? to : null; this.hurry = pace; this.aim = look; }
  swingLeg() { this.swing = 0; }

  hop(high: number, delay = 0) { if (this.jump.at >= 1) this.jump = { in: delay, at: 0, high }; }

  /** Something fast is coming. Out of its way, to whichever side is nearer. */
  dodge(x: number, z: number, way: Vector3, seconds: number) {
    if (!this.part.pace) return;
    const dx = this.at.x - x, dz = this.at.z - z, ahead = dx * way.x + dz * way.z, aside = dx * way.z - dz * way.x;
    if (ahead < -4 || ahead > 13 || Math.abs(aside) > 4.6) return;
    const by = (aside < 0 ? -1 : 1) * 26 * seconds;
    this.at.x += way.z * by; this.at.z -= way.x * by;
    this.goal = null;
    this.hop(2.6);
  }

  update(seconds: number, visitor: Vector3 | null, time = 0) {
    const { part, roll, at } = this, { rest, lively, led } = part, pace = led ? this.hurry : part.pace;
    this.swing = Math.min(1, this.swing + seconds * 3.2);
    if ("post" in part && part.up) {
      if ((this.look -= seconds) < 0) { this.look = 0.5; this.falling ||= (this.world.under?.(at.x, at.z, this.up) ?? this.up) < this.up - 0.5 ? 0.01 : 0; }
      if (this.falling) { this.falling += 60 * seconds; this.up = Math.max(0, this.up - this.falling * seconds); if (!this.up) this.falling = 0; }
      // The wave goes round.
      if (part.fan && (time * 0.21 - at.x * 0.011) % 1 < seconds * 0.21 * 1.5) this.hop(1.5 + roll());
    }
    const dx = visitor ? visitor.x - at.x : 99, dz = visitor ? visitor.z - at.z : 99, far = Math.hypot(dx, dz);
    this.shy -= seconds;
    this.greeting = Math.max(0, this.greeting - seconds);
    if (far < NOTICE && this.shy < 0 && !led) { this.greeting = 2.4; this.shy = 9 + roll() * 6; this.goal = null; }
    if (this.greeting) {
      this.facing = turnTo(this.facing, Math.atan2(dx, dz), 9 * seconds);
      if (lively && pace && this.jump.at >= 1) this.hop(0.9);
    } else if (led) { if (!this.goal) this.facing = turnTo(this.facing, this.aim, 10 * seconds); }
    else if ("post" in part) this.facing = turnTo(this.facing, part.facing, 5 * seconds);

    let go = 0;
    if (this.goal && !this.greeting) {
      const gx = this.goal.x - at.x, gz = this.goal.z - at.z, left = Math.hypot(gx, gz), step = this.speed * seconds;
      if (left < 0.4 + step) { this.goal = null; this.wait = rest * (0.3 + roll() * 1.2); }
      else { go = pace; this.facing = turnTo(this.facing, Math.atan2(gx, gz), 8 * seconds); at.x += (gx / left) * step; at.z += (gz / left) * step; }
    } else if (pace && !led && !this.greeting && (this.wait -= seconds) < 0) {
      const to = this.somewhere();
      if (to && this.open(to)) this.goal = to; else this.wait = 0.2;
    }
    this.speed += (go - this.speed) * (1 - Math.exp(-9 * seconds));
    // Makes way.
    if (pace && far < ROOM && far > 0.01) { const x = at.x - (dx / far) * (ROOM - far), z = at.z - (dz / far) * (ROOM - far); if (this.free(x, z)) { at.x = x; at.z = z; } }

    this.stride += this.speed * seconds * (1.15 / part.size);
    if (this.jump.in > 0) this.jump.in -= seconds; else if (this.jump.at < 1) this.jump.at = Math.min(1, this.jump.at + seconds / (0.34 + this.jump.high * 0.035));
  }

  /** How it stands right now: height off the ground, and a turn for every limb. */
  pose(time: number): { up: number; limbs: Record<Limb, readonly [number, number, number]> } {
    const { at: k, high } = this.jump, up = this.jump.in > 0 ? 0 : 4 * k * (1 - k) * high, go = Math.min(1, this.speed / 4), swing = Math.sin(this.stride) * go, idle = Math.sin(time * 2 + this.stride);
    const waving = this.greeting > 0, air = Math.min(1, up), kick = Math.sin(this.swing * Math.PI), reach = Math.abs(this.lying);
    if (reach > 0.05) return { up, limbs: { legL: [0.2, 0, 0], legR: [-0.3, 0, 0], body: [0, 0, 0], armL: [-2.9 * reach, 0, 0.2], armR: [-2.9 * reach, 0, -0.2], head: [0, 0, 0] } };
    if (this.sliding > 0.05) { const s = this.sliding; return { up: up + s * 0.35, limbs: { legL: [-0.45 * s, 0, 0], legR: [0.12 * s, 0, 0], body: [0.25 * s, 0, 0], armL: [0.9 * s, 0, -0.7 * s], armR: [0.9 * s, 0, 0.7 * s], head: [0.35 * s, 0, 0] } }; }
    return { up: up + Math.abs(Math.cos(this.stride)) * go * 0.14, limbs: {
      legL: [swing * 0.9 + air * 0.4, 0, 0], legR: [-swing * 0.9 - air * 0.4 - kick * 1.5, 0, 0], body: [go * 0.1, 0, idle * 0.012],
      armL: [-swing * 0.8 - air * 1.6 + kick * 0.7, 0, -0.08 - air * 0.4], armR: waving ? [0, 0, 2.5 + Math.sin(time * 13) * 0.4] : [swing * 0.8 - air * 1.6, 0, 0.08 + air * 0.4],
      head: [-0.06 - go * 0.05, idle * 0.1 * (1 - go), 0],
    } };
  }
}

/** What they need to know about the land. */
type Ways = {
  tall(x: number, z: number): boolean; level(x: number, z: number): number;
  /** Not somewhere to stroll. */
  busy?(x: number, z: number): boolean;
  /** How far off the ground the top of whatever is there is, looking down from `up`. */
  under?(x: number, z: number, up: number): number;
};

/** Everybody else in town. They go about their day, say hello when you come close, and jump when something heavy lands. */
export class Folk {
  readonly root = new Group();
  readonly people: Someone[];
  private readonly meshes: Record<Form, InstancedMesh>;
  private readonly bodies: { who: Someone; blocks: { form: Form; n: number; limb: Limb; local: Matrix4 }[] }[];
  private readonly material = new MeshStandardMaterial({ roughness: 0.34 });
  private time = 0;

  constructor(town: Town, private readonly ways: Ways, private readonly floorAt: (spot: Spot) => number) {
    const parts = cast(town), counts: Record<Form, number> = { box: 0, round: 0, wheel: 0, dome: 0 }, color = new Color();
    this.people = parts.map((part, i) => new Someone(part, ways, dice(100 + i)));
    this.bodies = this.people.map((who) => ({ who, blocks: who.part.blocks.map(({ form, limb, size, at }) => ({ form, limb, n: counts[form]++, local: new Matrix4().makeScale(...size).setPosition(...at) })) }));
    const mould = (form: Form) => { const mesh = new InstancedMesh(FORMS[form](), this.material, counts[form]); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; this.root.add(mesh); return mesh; };
    this.meshes = { box: mould("box"), round: mould("round"), wheel: mould("wheel"), dome: mould("dome") };
    this.bodies.forEach(({ who, blocks }) => blocks.forEach(({ form, n }, i) => this.meshes[form].setColorAt(n, color.set(who.part.blocks[i]!.color))));
    this.update(0, null);
  }

  /** Something heavy came down at a spot. Everyone near enough feels it. */
  startle({ x, z }: Spot, reach: number, high: number, speed = 190) {
    for (const who of this.people) { const far = Math.hypot(who.at.x - x, who.at.z - z); if (far < reach) who.hop(high * (0.7 + 0.3 * (1 - far / reach)), far / speed); }
  }

  private turn = 0;
  /** Further than this from the camera they only move now and then. */
  crowd = 120;
  /** `rush` is something fast that nobody wants to be in front of. `eye` is what the camera is on: whoever is far from it only moves now and then. */
  update(seconds: number, visitor: Vector3 | null, rush: { at: Vector3; way: Vector3 } | null = null, eye: Spot | null = null) {
    this.time += seconds; this.turn++;
    let n = 0;
    const root = new Matrix4(), joint = new Matrix4(), q = new Quaternion(), e = new Euler(), p = new Vector3(), s = new Vector3(), m = new Matrix4();
    for (const { who, blocks } of this.bodies) {
      if (rush) who.dodge(rush.at.x, rush.at.z, rush.way, seconds);
      who.update(seconds, visitor, this.time);
      if (eye && (n++ + this.turn) % 6 && Math.hypot(who.at.x - eye.x, who.at.z - eye.z) > this.crowd) continue;
      const { up, limbs } = who.pose(this.time), { size } = who.part;
      root.compose(p.set(who.at.x, this.floorAt(who.at) + who.up + up, who.at.z), q.setFromEuler(e.set(-who.sliding * 1.2, who.facing, who.lying * 1.35, "YXZ")), s.setScalar(size));
      const joints = Object.fromEntries(LIMBS.map((limb) => [limb, new Matrix4().multiplyMatrices(root, joint.compose(p.set(...JOINTS[limb]), q.setFromEuler(e.set(...limbs[limb], "XYZ")), s.setScalar(1)))])) as Record<Limb, Matrix4>;
      who.shirt.copy(joints.body);
      for (const { form, n, limb, local } of blocks) this.meshes[form].setMatrixAt(n, m.multiplyMatrices(joints[limb], local));
    }
    for (const mesh of Object.values(this.meshes)) mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() { for (const mesh of Object.values(this.meshes)) { mesh.geometry.dispose(); mesh.dispose(); } this.material.dispose(); }
}
