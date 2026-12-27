import { boxOf, type Color, letterOf, type Part } from "./parts";
import { airobosoc } from "./places/airobosoc";
import { brandscope } from "./places/brandscope";
import { braze } from "./places/braze";
import { career } from "./places/career";
import { drawly } from "./places/drawly";
import { flowdeck } from "./places/flowdeck";
import { greynote } from "./places/greynote";
import { mailbox } from "./places/mailbox";
import { mazebox } from "./places/mazebox";
import { nest } from "./places/nest";
import { ojami } from "./places/ojami";
import { quasar } from "./places/quasar";
import { studio } from "./places/studio";
import { tabetai } from "./places/tabetai";
import { whop } from "./places/whop";
import { Sculpture } from "./sculpt";

/** Every place you can walk to and read about, one to a block. */
export const MODELS = { career, tabetai, greynote, airobosoc, braze, flowdeck, brandscope, drawly, quasar, nest, ojami, studio, mazebox, whop, mailbox };
export type ModelId = keyof typeof MODELS;

const LETTERS: Readonly<Record<string, readonly string[]>> = {
  J: ["...##", "...##", "...##", "...##", "##.##", "##.##", ".###."],
  O: [".####.", "##..##", "##..##", "##..##", "##..##", "##..##", ".####."],
  H: ["##..##", "##..##", "##..##", "######", "##..##", "##..##", "##..##"],
  N: ["##..##", "###.##", "###.##", "######", "##.###", "##.###", "##..##"],
  M: ["##....##", "###..###", "########", "##.##.##", "##.##.##", "##....##", "##....##"],
  I: ["##", "##", "##", "##", "##", "##", "##"],
  C: [".####.", "##..##", "##....", "##....", "##....", "##..##", ".####."],
  E: ["######", "##....", "##....", "####..", "##....", "##....", "######"],
  A: [".####.", "##..##", "##..##", "######", "##..##", "##..##", "##..##"],
  L: ["##...", "##...", "##...", "##...", "##...", "##...", "#####"],
};
const STRAYS: readonly Color[] = ["red", "yellow", "azure", "lime", "magenta", "orange"];

/** Letters tall enough to be a landmark. Now and then a brick is the wrong colour, the way it goes when you build from what is in the box. */
function word(text: string, color: Color, scale: number, depth: number): Part[] {
  const s = new Sculpture(), ink = letterOf(color);
  let x = 0;
  for (const letter of text) {
    const rows = LETTERS[letter];
    if (!rows) throw new Error(`No brick letter for ${letter}`);
    const big = rows.flatMap((row) => Array<string>(scale).fill([...row].map((c) => (c === "#" ? ink : ".").repeat(scale)).join("")));
    s.wall(0, big, depth, { x });
    x += (rows[0]!.length + 1) * scale;
  }
  s.parts.forEach((p, i) => { if ((i * 7919) % 41 === 3) p.color = STRAYS[i % STRAYS.length]!; });
  return s.parts;
}

/** The name on the hill, and on the page while the island loads. */
export const nameBricks = () => word("JOHNMICHEAL", "white", 2, 3);

/** A flat tile with words on it, lying in front of what it names. */
export const sign = (text: string, w: number, d = 3): Part[] => new Sculpture().put("tile", "white", [0, 0, 0], [w, d, 1], { print: { face: "top", art: "text", text, ink: "black" } }).parts;

/** Slides parts so their back left corner lands on x, z, standing on y. */
export function place(parts: readonly Part[], x: number, z: number, y = 0): Part[] {
  const box = boxOf(parts);
  return parts.map((p) => ({ ...p, x: p.x - box.x0 + x, y: p.y + y, z: p.z - box.z0 + z }));
}
