import { BufferAttribute, BufferGeometry } from "three";
import type { Print } from "./parts";

type Words = Pick<Extract<Print, { art: "text" }>, "text" | "sub">;
/** Words as squares: where each unbroken run starts, how long it is, and how wide and tall the whole thing is. */
type Squares = { runs: { x: number; y: number; long: number }[]; wide: number; tall: number };

/** Dots drawn for every square of the font, enough to tell for certain whether the square is there. */
const FINE = 6;

/** Reads the squares out of a pixel font. Its upright strokes are two squares thick, which gives the size of one. */
function squares(words: string, font: string): Squares {
  const g = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  g.font = `1000px ${font}`;
  const stem = g.measureText("l"), size = (FINE * 2 * 1000) / (stem.actualBoundingBoxRight + stem.actualBoundingBoxLeft);
  g.font = `${size}px ${font}`;
  const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right } = g.measureText(words), box = g.measureText("Ély");
  const wide = Math.round((left + right) / FINE), up = Math.round(box.actualBoundingBoxAscent / FINE), tall = up + Math.round(box.actualBoundingBoxDescent / FINE);
  g.canvas.width = wide * FINE; g.canvas.height = tall * FINE;
  g.font = `${size}px ${font}`;
  g.fillText(words, left, up * FINE);
  const { data } = g.getImageData(0, 0, wide * FINE, tall * FINE), runs: Squares["runs"] = [];
  const on = (x: number, y: number) => x < wide && data[((y + 0.5) * FINE | 0) * wide * FINE * 4 + ((x + 0.5) * FINE | 0) * 4 + 3]! > 127;
  for (let y = 0; y < tall; y++) for (let x = 0; x < wide; x++) if (on(x, y)) { let long = 1; while (on(x + long, y)) long++; runs.push({ x, y, long }); x += long; }
  return { runs, wide, tall };
}

/** A line of words laid out on a face, in studs from its middle. */
function lay({ runs, wide, tall }: Squares, most: { wide: number; tall: number }, at: { x: number | "middle"; y: number }) {
  const s = Math.min(most.wide / wide, most.tall / tall), x0 = at.x === "middle" ? (-wide * s) / 2 : at.x;
  return runs.map(({ x, y, long }) => ({ x: x0 + x * s, y: at.y + (tall / 2 - y - 1) * s, w: long * s, h: s }));
}

/** Words built out of small square tiles standing a little proud of a face that is w by h studs. With a caption they leave room for it. */
export function letters({ text, sub }: Words, w: number, h: number, font: string): BufferGeometry {
  const rects = sub
    ? lay(squares(text, font), { wide: w - h * 0.4, tall: h * 0.64 }, { x: -w / 2 + h * 0.16, y: h * 0.13 })
    : lay(squares(text, font), { wide: w - Math.min(1, h * 0.4), tall: h * 0.86 }, { x: "middle", y: 0 });
  const p: number[] = [], n: number[] = [], out = Math.min(0.09, h * 0.05), low = -0.02;
  const face = (a: number[], b: number[], c: number[], d: number[], way: number[]) => { for (const v of [a, b, c, a, c, d]) { p.push(...v); n.push(...way); } };
  for (const { x, y, w: rw, h: rh } of rects) {
    // A hair of space between the rows, so you can see they are separate pieces.
    const x1 = x + rw, y0 = y + rh * 0.03, y1 = y + rh * 0.97;
    face([x, y0, out], [x1, y0, out], [x1, y1, out], [x, y1, out], [0, 0, 1]);
    face([x, y0, low], [x1, y0, low], [x1, y0, out], [x, y0, out], [0, -1, 0]);
    face([x, y1, out], [x1, y1, out], [x1, y1, low], [x, y1, low], [0, 1, 0]);
    face([x, y0, low], [x, y0, out], [x, y1, out], [x, y1, low], [-1, 0, 0]);
    face([x1, y0, out], [x1, y0, low], [x1, y1, low], [x1, y1, out], [1, 0, 0]);
  }
  const g = new BufferGeometry();
  g.setAttribute("position", new BufferAttribute(new Float32Array(p), 3));
  g.setAttribute("normal", new BufferAttribute(new Float32Array(n), 3));
  return g;
}
