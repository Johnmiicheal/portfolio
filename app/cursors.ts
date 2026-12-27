import { deflateSync } from "node:zlib";

/** One letter is one square: k is the outline, w the hand, s its shaded side. */
const INKS: Record<string, readonly [number, number, number, number]> = { k: [20, 22, 28, 255], w: [255, 255, 255, 255], s: [200, 208, 216, 255], ".": [0, 0, 0, 0] };
/** Pixels of the screen for every square. */
const SQUARE = 2;

type Cursor = { rows: readonly string[]; /** The square that does the pointing. */ tip: readonly [number, number]; where: string; otherwise: string };
const CURSORS: readonly Cursor[] = [
  { where: "html", otherwise: "default", tip: [0, 0], rows: [
    "kk..............", "kwk.............", "kwwk............", "kwwwk...........", "kwwwwk..........", "kwwwwwk.........", "kwwwwwwk........", "kwwwwwwwk.......",
    "kwwwwwwwwk......", "kwwwwwwwwwk.....", "kwwwwwwsssk.....", "kwwwkwwkkkk.....", "kwwkkwwsk.......", "kwk..kwwsk......", "kk...kwwsk......", "......kkk.......",
  ] },
  { where: "a, button, summary, [data-cursor=press]", otherwise: "pointer", tip: [5, 0], rows: [
    "....kkk.........", "...kwwsk........", "...kwwsk........", "...kwwsk........", "...kwwskkk......", "...kwwswwskkk...", "...kwwswwswwskk.", "kk.kwwswwswwswsk",
    "kwskwwwwwwwwwwsk", "kwwswwwwwwwwwwsk", ".kwwwwwwwwwwwwsk", "..kwwwwwwwwwwwsk", "..kwwwwwwwwwwsk.", "...kwwwwwwwwwsk.", "....kwwwwwwwsk..", "....kkkkkkkkkk..",
  ] },
  { where: "input[type=range], [data-cursor=grab]", otherwise: "grab", tip: [8, 8], rows: [
    "......kkk.......", "..kkkkwwskkk....", ".kwwskwwswwskk..", ".kwwskwwswwswsk.", "..kwwswwswwswsk.", "..kwwswwswwswsk.", "kk.kwwwwwwwwwsk.", "kwskwwwwwwwwwsk.",
    "kwwswwwwwwwwwsk.", ".kwwwwwwwwwwwsk.", "..kwwwwwwwwwwsk.", "..kwwwwwwwwwsk..", "...kwwwwwwwwsk..", "....kwwwwwwsk...", "....kwwwwwwsk...", "....kkkkkkkkk...",
  ] },
  { where: "input[type=range]:active, [data-cursor=hold]", otherwise: "grabbing", tip: [8, 8], rows: [
    "................", "................", "................", "................", "...kkkkkkkkk....", "..kwwswwswwskk..", "..kwwswwswwswsk.", "..kwwwwwwwwwwsk.",
    ".kkwwwwwwwwwwsk.", "kwwwwwwwwwwwwsk.", "kwwwwwwwwwwwwsk.", ".kwwwwwwwwwwsk..", "..kwwwwwwwwwsk..", "...kwwwwwwwsk...", "....kwwwwwwsk...", "....kkkkkkkkk...",
  ] },
];

const TABLE = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (bytes: Buffer) => { let c = 0xffffffff; for (const byte of bytes) c = TABLE[(c ^ byte) & 255]! ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

/** A PNG, because Safari takes nothing else for a cursor. */
function png(rows: readonly string[], scale: number): string {
  const size = rows.length * scale, dots = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) dots.set(INKS[rows[Math.floor(y / scale)]![Math.floor(x / scale)]!]!, y * (size * 4 + 1) + 1 + x * 4);
  const chunk = (name: string, data: Buffer) => { const body = Buffer.concat([Buffer.from(name), data]), out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4); return out; };
  const head = Buffer.alloc(13);
  head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head.set([8, 6, 0, 0, 0], 8);
  return `url(data:image/png;base64,${Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(dots, { level: 9 })), chunk("IEND", Buffer.alloc(0))]).toString("base64")})`;
}

/** The rules that put them on. The browser draws these itself, so they never lag behind the hand. */
export const cursorStyles = CURSORS.map(({ rows, tip: [x, y], where, otherwise }) => {
  const one = png(rows, SQUARE), two = png(rows, SQUARE * 2), rest = `${x * SQUARE + 1} ${y * SQUARE + 1}, ${otherwise}`;
  return `${where}{cursor:${one} ${rest};cursor:image-set(${one} 1x,${two} 2x) ${rest}}`;
}).join("");
