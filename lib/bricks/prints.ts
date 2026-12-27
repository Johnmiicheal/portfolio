import { CanvasTexture, SRGBColorSpace } from "three";
import { fitText } from "../fit-text";
import { COLORS, type Print } from "./parts";

const DOTS = 72;

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.round(w); c.height = Math.round(h);
  return { c, g: c.getContext("2d")! };
}

type Drawing = Exclude<Print, { art: "text" }>;
const inks: Record<Drawing["art"], (g: CanvasRenderingContext2D, w: number, h: number) => void> = {
  swirl(g, w, h) {
    g.lineWidth = w * 0.09; g.lineCap = "round"; g.beginPath();
    for (let a = 0; a < Math.PI * 4.4; a += 0.1) { const r = w * (0.03 + a * 0.023); g.lineTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); }
    g.stroke();
  },
  clock(g, w, h) {
    const r = Math.min(w, h) * 0.42;
    g.lineWidth = r * 0.16; g.lineCap = "round";
    g.beginPath(); g.arc(w / 2, h / 2, r, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.moveTo(w / 2, h / 2 - r * 0.6); g.lineTo(w / 2, h / 2); g.lineTo(w / 2 + r * 0.45, h / 2 + r * 0.2); g.stroke();
  },
  /** A clock with no hands on it. Those are separate, because they move. */
  dial(g, w, h) {
    const r = Math.min(w, h) * 0.46, spoke = (a: number, from: number, to: number) => { g.beginPath(); g.moveTo(w / 2 + Math.sin(a) * r * from, h / 2 - Math.cos(a) * r * from); g.lineTo(w / 2 + Math.sin(a) * r * to, h / 2 - Math.cos(a) * r * to); g.stroke(); };
    g.strokeStyle = COLORS.gold; g.lineWidth = r * 0.11; g.beginPath(); g.arc(w / 2, h / 2, r, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = COLORS.black; g.lineWidth = r * 0.025; g.beginPath(); g.arc(w / 2, h / 2, r * 0.9, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 60; i++) { g.lineWidth = r * (i % 5 ? 0.02 : i % 15 ? 0.09 : 0.14); spoke((i / 60) * Math.PI * 2, i % 5 ? 0.82 : 0.62, 0.88); }
  },
  envelope(g, w, h) {
    const x = w * 0.16, y = h * 0.16, W = w - x * 2, H = h - y * 2;
    g.lineWidth = h * 0.07; g.lineJoin = "round";
    g.strokeRect(x, y, W, H);
    g.beginPath(); g.moveTo(x, y); g.lineTo(w / 2, y + H * 0.58); g.lineTo(x + W, y); g.stroke();
  },
  star(g, w, h) {
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = Math.min(w, h) * (i % 2 ? 0.18 : 0.42); g.lineTo(w / 2 + Math.cos(a) * r, h / 2 + Math.sin(a) * r); }
    g.fill();
  },
  shades(g, w, h) {
    g.fillRect(w * 0.12, h * 0.3, w * 0.28, h * 0.42); g.fillRect(w * 0.6, h * 0.3, w * 0.28, h * 0.42);
  },
  check(g, w, h) {
    g.lineWidth = Math.min(w, h) * 0.16; g.lineCap = g.lineJoin = "round";
    g.beginPath(); g.moveTo(w * 0.28, h * 0.54); g.lineTo(w * 0.44, h * 0.7); g.lineTo(w * 0.74, h * 0.32); g.stroke();
  },
};

/** A drawing on a face of a brick, w by h studs, or the caption under its words. */
export function printTexture(print: Print, w: number, h: number, font: string): CanvasTexture {
  const { c, g } = canvas(w * DOTS, h * DOTS);
  g.fillStyle = g.strokeStyle = COLORS[print.ink];
  if (print.art !== "text") inks[print.art](g, c.width, c.height);
  else {
    const size = c.height * 0.24;
    g.font = `600 ${size}px ${font}`;
    fitText(g, print.sub ?? "", c.height * 0.165, c.height * 0.86, c.width - c.height * 0.3);
  }
  const texture = new CanvasTexture(c);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

/** The initials pressed into the top of every stud, as a normal map. */
export function stampTexture(font: string): CanvasTexture {
  const size = 256;
  const { c, g } = canvas(size, size);
  g.fillStyle = "#000"; g.fillRect(0, 0, size, size);
  g.filter = "blur(3px)";
  g.fillStyle = "#fff"; g.textAlign = "center"; g.textBaseline = "middle";
  g.font = `150px ${font}`;
  g.fillText("JM", size / 2, size / 2 + 6);
  const from = g.getImageData(0, 0, size, size), to = g.createImageData(size, size);
  const at = (x: number, y: number) => from.data[(Math.min(size - 1, Math.max(0, y)) * size + Math.min(size - 1, Math.max(0, x))) * 4]! / 255;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * 5, dy = (at(x, y + 1) - at(x, y - 1)) * 5, n = Math.hypot(dx, dy, 1), i = (y * size + x) * 4;
    to.data[i] = (dx / n * 0.5 + 0.5) * 255; to.data[i + 1] = (dy / n * 0.5 + 0.5) * 255; to.data[i + 2] = (1 / n * 0.5 + 0.5) * 255; to.data[i + 3] = 255;
  }
  g.filter = "none";
  g.putImageData(to, 0, 0);
  const texture = new CanvasTexture(c);
  texture.anisotropy = 8;
  return texture;
}
