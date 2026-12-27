import { fitText } from "../fit-text";
import { type Art, paint } from "./signpost";

/**
 * The stickers that aren't pictures, drawn here, each with the white margin a die-cut sticker has: things he is into (One
 * Piece's straw hat, a number 10 shirt for Messi, a Vice sunset for GTA, a comic POW for the Spider-Verse, a London bus,
 * a game pad), what he does (AI agents, web apps, games), and a few shapes. All drawn for this, none of them copied.
 */
/** The stickers' lettering: a face for each kind of sticker, none of them plain. */
export type Fun = { comic: string; fat: string; marker: string; round: string; sign: string; heavy: string };
const FUN: Record<keyof Fun, string> = { comic: "--font-comic", fat: "--font-fat", marker: "--font-marker", round: "--font-round", sign: "--font-sign", heavy: "--font-heavy" };

/**
 * Fetches the stickers' faces, which a canvas can only draw with once they are here. One that doesn't arrive in good time
 * is done without: its stickers are lettered in the page's own face rather than holding everything up.
 */
export async function funFonts(): Promise<Fun> {
  const style = getComputedStyle(document.body), plain = style.getPropertyValue("--font-text").trim() || "sans-serif";
  const late = new Promise<null>((r) => setTimeout(() => r(null), 2500));
  const got = await Promise.all((Object.keys(FUN) as (keyof Fun)[]).map(async (kind) => {
    const family = style.getPropertyValue(FUN[kind]).trim();
    const here = family ? await Promise.race([document.fonts.load(`400 60px ${family}`).then((faces) => faces.length > 0, () => false), late]) : false;
    return [kind, here ? family : plain] as const;
  }));
  return Object.fromEntries(got) as Fun;
}

export function drawnStickers(fun: Fun): Record<string, Art> {
  const make = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): Art => {
    const front = paint(w, h, (g) => { g.lineJoin = "round"; g.lineCap = "round"; g.textAlign = "center"; g.textBaseline = "middle"; draw(g); });
    return { front, back: front, aspect: w / h };
  };
  // A shape with its white margin, then filled, then, if given, an ink edge.
  const cut = (g: CanvasRenderingContext2D, shape: () => void, fill: string | CanvasGradient, edge?: string) => {
    shape(); g.strokeStyle = "#ffffff"; g.lineWidth = 18; g.stroke();
    shape(); g.fillStyle = fill; g.fill();
    if (edge) { shape(); g.strokeStyle = edge; g.lineWidth = 6; g.stroke(); }
  };
  const pill = (g: CanvasRenderingContext2D, w: number, h: number) => () => { g.beginPath(); g.roundRect(12, 12, w - 24, h - 24, (h - 24) / 2); };
  const label = (text: string, w: number, h: number, fill: string, ink: string, size: number, font: string, edge?: string) => make(w, h, (g) => {
    cut(g, pill(g, w, h), fill, edge);
    g.fillStyle = ink; g.font = `400 ${size}px ${font}`; fitText(g, text, w / 2, h / 2 + 3, w - 64);
  });
  const pixels = (rows: string[], colour: string) => make(rows[0]!.length * 20 + 40, rows.length * 20 + 40, (g) => {
    const shape = () => { g.beginPath(); rows.forEach((row, y) => [...row].forEach((dot, x) => { if (dot === "#") g.rect(20 + x * 20, 20 + y * 20, 20, 20); })); };
    shape(); g.strokeStyle = "#ffffff"; g.lineWidth = 22; g.stroke();
    shape(); g.fillStyle = colour; g.fill();
  });
  const path = (g: CanvasRenderingContext2D, points: number[][]) => { g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x!, y!) : g.moveTo(x!, y!))); g.closePath(); };

  return {
    hi: make(330, 220, (g) => {
      cut(g, () => { g.beginPath(); g.roundRect(18, 18, 294, 140, 44); g.moveTo(70, 150); g.lineTo(58, 204); g.lineTo(118, 154); }, "#ffffff", "#141414");
      g.fillStyle = "#141414"; g.font = `400 84px ${fun.comic}`; fitText(g, "SAY HI!", 165, 92, 240);
    }),
    smiley: make(230, 230, (g) => {
      cut(g, () => { g.beginPath(); g.arc(115, 115, 96, 0, Math.PI * 2); }, "#ffd21f", "#141414");
      g.fillStyle = "#141414";
      for (const x of [82, 148]) { g.beginPath(); g.ellipse(x, 92, 11, 18, 0, 0, Math.PI * 2); g.fill(); }
      g.strokeStyle = "#141414"; g.lineWidth = 11; g.beginPath(); g.arc(115, 118, 54, 0.2 * Math.PI, 0.8 * Math.PI); g.stroke();
    }),
    ldn: label("LDN", 260, 140, "#141414", "#ffffff", 74, fun.sign),
    brick: make(310, 180, (g) => {
      cut(g, () => { g.beginPath(); g.roundRect(18, 18, 274, 144, 16); }, "#d8261b");
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
        const x = 58 + i * 64, y = 58 + j * 64;
        g.fillStyle = "#b51d14"; g.beginPath(); g.arc(x + 3, y + 4, 22, 0, Math.PI * 2); g.fill();
        g.fillStyle = "#ef3a2d"; g.beginPath(); g.arc(x, y, 22, 0, Math.PI * 2); g.fill();
        g.strokeStyle = "rgb(255 255 255 / .45)"; g.lineWidth = 5; g.beginPath(); g.arc(x, y, 15, Math.PI * 1.1, Math.PI * 1.6); g.stroke();
      }
    }),
    site: label("johnmicheal.xyz", 430, 112, "#ffffff", "#1a6dff", 46, fun.marker, "#1a6dff"),
    agents: label("AI AGENTS", 340, 122, "#7c4ddb", "#ffffff", 52, fun.fat),
    apps: label("WEB APPS", 320, 122, "#1a6dff", "#ffffff", 60, fun.round),
    games: label("GAMES", 260, 122, "#2fb84a", "#ffffff", 54, fun.heavy),
    call: label("CALL ME", 300, 130, "#e8352b", "#ffffff", 72, fun.comic),
    engineer: label("DESIGN ENGINEER", 440, 112, "#ffffff", "#141414", 44, fun.fat, "#141414"),
    star: make(240, 240, (g) => {
      cut(g, () => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 46 : 100; g.lineTo(120 + Math.cos(a) * r, 124 + Math.sin(a) * r); } g.closePath(); }, "#ff8a1f");
      g.fillStyle = "#ffffff"; g.font = `400 66px ${fun.round}`; fitText(g, "HI", 120, 128, 84);
    }),
    bolt: make(220, 220, (g) => {
      cut(g, () => { g.beginPath(); g.arc(110, 110, 92, 0, Math.PI * 2); }, "#141414");
      g.fillStyle = "#ffd21f"; path(g, [[124, 34], [70, 120], [104, 120], [92, 188], [150, 96], [114, 96]]); g.fill();
    }),
    heart: pixels([".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."], "#ff3b5c"),
    alien: pixels(["..#...#..", "...#.#...", "..#####..", ".##.#.##.", "#########", "#.#####.#", "#.#...#.#", "...##.##."], "#36d26b"),
    // One Piece: a straw hat, its red band round the crown.
    hat: make(320, 200, (g) => {
      const shape = () => { g.beginPath(); g.ellipse(160, 136, 140, 44, 0, 0, Math.PI * 2); g.moveTo(84, 128); g.bezierCurveTo(86, 40, 234, 40, 236, 128); };
      cut(g, shape, "#f0c96a", "#7a5420");
      g.fillStyle = "#d8261b"; g.beginPath(); g.moveTo(88, 118); g.bezierCurveTo(100, 92, 220, 92, 232, 118); g.lineTo(234, 134); g.bezierCurveTo(200, 146, 120, 146, 86, 134); g.closePath(); g.fill();
      g.strokeStyle = "rgb(122 84 32 / .35)"; g.lineWidth = 3;
      for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(160, 136, 40 + i * 18, 12 + i * 5.5, 0, 0.1, Math.PI - 0.1); g.stroke(); }
    }),
    // Messi: a striped shirt with a 10 on it.
    ten: make(250, 250, (g) => {
      const shape = () => path(g, [[70, 30], [100, 22], [125, 40], [150, 22], [180, 30], [228, 76], [200, 108], [182, 94], [182, 226], [68, 226], [68, 94], [50, 108], [22, 76]]);
      shape(); g.strokeStyle = "#ffffff"; g.lineWidth = 18; g.stroke();
      g.save(); shape(); g.clip();
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, 250, 250); g.fillStyle = "#7cc4f2";
      for (let x = 48; x < 230; x += 44) g.fillRect(x, 0, 22, 250);
      g.restore();
      shape(); g.strokeStyle = "#1d3d66"; g.lineWidth = 6; g.stroke();
      g.fillStyle = "#141414"; g.font = `400 84px ${fun.sign}`; fitText(g, "10", 125, 150, 100);
    }),
    // GTA: a Vice sunset over the sea, two palms.
    vice: make(330, 210, (g) => {
      const sky = g.createLinearGradient(0, 20, 0, 190); sky.addColorStop(0, "#ff4fa3"); sky.addColorStop(0.55, "#ff9a5a"); sky.addColorStop(1, "#ffd36e");
      cut(g, () => { g.beginPath(); g.roundRect(16, 16, 298, 178, 28); }, sky);
      g.save(); g.beginPath(); g.roundRect(16, 16, 298, 178, 28); g.clip();
      g.fillStyle = "#ffe9a8"; g.beginPath(); g.arc(165, 128, 58, Math.PI, 0); g.fill();
      g.fillStyle = "#ff7aa8"; for (let i = 0; i < 4; i++) g.fillRect(100, 92 + i * 12, 130, 4 + i);
      g.fillStyle = "#3b1d5e"; g.fillRect(16, 128, 298, 70);
      for (const [x, lean] of [[78, -1], [262, 1]] as const) {
        g.strokeStyle = "#3b1d5e"; g.lineWidth = 9; g.beginPath(); g.moveTo(x, 132); g.quadraticCurveTo(x + lean * 6, 90, x - lean * 10, 56); g.stroke();
        g.fillStyle = "#3b1d5e";
        for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k - 2) * 0.62; g.beginPath(); g.ellipse(x - lean * 10 + Math.cos(a) * 26, 56 + Math.sin(a) * 18 + 8, 30, 8, a, 0, Math.PI * 2); g.fill(); }
      }
      g.restore();
    }),
    // The Spider-Verse: a comic burst in halftone, POW.
    pow: make(290, 250, (g) => {
      const burst = () => { g.beginPath(); for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2, r = i % 2 ? 72 : 118; g.lineTo(145 + Math.cos(a) * r * 1.08, 125 + Math.sin(a) * r * 0.9); } g.closePath(); };
      cut(g, burst, "#ffe23a", "#e0182d");
      g.save(); burst(); g.clip(); g.fillStyle = "rgb(224 24 45 / .35)";
      for (let y = 10; y < 250; y += 16) for (let x = (y / 16) % 2 ? 18 : 10; x < 290; x += 16) { g.beginPath(); g.arc(x, y, 3.2, 0, Math.PI * 2); g.fill(); }
      g.restore();
      g.fillStyle = "#e0182d"; g.strokeStyle = "#141414"; g.lineWidth = 8; g.font = `400 92px ${fun.comic}`;
      g.save(); g.translate(145, 128); g.rotate(-0.12); g.strokeText("POW!", 0, 0); g.fillText("POW!", 0, 0); g.restore();
    }),
    // London: a red double-decker, side on.
    bus: make(340, 200, (g) => {
      cut(g, () => { g.beginPath(); g.roundRect(20, 20, 300, 140, 24); }, "#e0261c");
      g.fillStyle = "#cfe8f5";
      for (let i = 0; i < 5; i++) { g.beginPath(); g.roundRect(42 + i * 54, 38, 42, 34, 6); g.fill(); g.beginPath(); g.roundRect(42 + i * 54, 92, 42, 30, 6); g.fill(); }
      g.fillStyle = "#ffffff"; g.fillRect(20, 80, 300, 6);
      for (const x of [86, 254]) { g.fillStyle = "#ffffff"; g.beginPath(); g.arc(x, 162, 30, 0, Math.PI * 2); g.fill(); g.fillStyle = "#1b1b1b"; g.beginPath(); g.arc(x, 162, 22, 0, Math.PI * 2); g.fill(); g.fillStyle = "#9a9a9a"; g.beginPath(); g.arc(x, 162, 8, 0, Math.PI * 2); g.fill(); }
    }),
    // A game pad, its cross and its buttons.
    pad: make(320, 200, (g) => {
      cut(g, () => { g.beginPath(); g.moveTo(80, 40); g.lineTo(240, 40); g.bezierCurveTo(300, 40, 312, 170, 262, 172); g.bezierCurveTo(226, 174, 214, 130, 160, 130); g.bezierCurveTo(106, 130, 94, 174, 58, 172); g.bezierCurveTo(8, 170, 20, 40, 80, 40); g.closePath(); }, "#2b2b31");
      g.fillStyle = "#e8e8e8"; g.fillRect(70, 76, 16, 52); g.fillRect(52, 94, 52, 16);
      for (const [x, y, c] of [[236, 84, "#ff4b4b"], [262, 106, "#ffd21f"], [210, 106, "#3a8bff"], [236, 128, "#36d26b"]] as const) { g.fillStyle = c; g.beginPath(); g.arc(x, y, 12, 0, Math.PI * 2); g.fill(); }
    }),
    // AI agents: a little robot head.
    robot: make(240, 250, (g) => {
      cut(g, () => { g.beginPath(); g.roundRect(30, 70, 180, 150, 34); g.moveTo(120, 70); g.lineTo(120, 36); }, "#e9ecef", "#141414");
      g.fillStyle = "#e8352b"; g.beginPath(); g.arc(120, 32, 14, 0, Math.PI * 2); g.fill();
      g.fillStyle = "#141414"; g.beginPath(); g.roundRect(52, 102, 136, 66, 22); g.fill();
      g.fillStyle = "#4ff0ff"; for (const x of [92, 148]) { g.beginPath(); g.arc(x, 135, 13, 0, Math.PI * 2); g.fill(); }
      g.fillStyle = "#141414"; for (let i = 0; i < 4; i++) g.fillRect(84 + i * 20, 186, 10, 16);
    }),
    code: make(270, 150, (g) => {
      cut(g, () => { g.beginPath(); g.roundRect(16, 16, 238, 118, 22); }, "#141414");
      g.fillStyle = "#36d26b"; g.font = `800 72px ui-monospace, Menlo, monospace`; g.fillText("</>", 135, 78);
    }),
  };
}
