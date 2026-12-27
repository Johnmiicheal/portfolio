/**
 * A heading, put together out of tiny bricks. It starts as a wall of bricks in every colour over each line, then the wall
 * rearranges itself: the bricks the letters need hop over to where they go and turn the colour of the words, and the rest
 * fall away. Once every brick is down, the real words take over, so what is left is ordinary text.
 */

/** The bright colours from the box. */
const BRIGHT = ["#e3000b", "#f2701d", "#fbcb1c", "#a9cf2b", "#2f9e44", "#45b4e0", "#1460c4", "#d92b86", "#6b3fb0", "#ffffff"];
/** Room round the heading for bricks to fly about in, and below it for the spare ones to fall into, in CSS pixels. */
const ROOM = { side: 24, top: 24, below: 220 };
/** When each part happens, in milliseconds from the start. */
const WHEN = { wall: 260, shuffle: 380, across: 520, move: 440, fall: 380 };

type Rgb = readonly [number, number, number];
type Brick = {
  /** Where it starts and where it ends up, in canvas pixels, and how many cells long it is at each end. */
  from: { x: number; y: number; len: number }; to: { x: number; y: number; len: number } | null;
  start: Rgb; end: Rgb; appear: number; go: number;
  /** For the ones that fall. */
  vx: number; vy: number; spin: number; arc: number;
};

const rgb = (hex: string): Rgb => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const parse = (css: string): Rgb => { const m = css.match(/\d+(\.\d+)?/g)?.map(Number) ?? [20, 20, 20]; return [m[0]!, m[1]!, m[2]!]; };
const mix = (a: Rgb, b: Rgb, t: number) => `rgb(${a[0] + (b[0] - a[0]) * t | 0},${a[1] + (b[1] - a[1]) * t | 0},${a[2] + (b[2] - a[2]) * t | 0})`;
const clamp = (t: number) => Math.min(1, Math.max(0, t));
const inOut = (t: number) => t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
const pop = (t: number) => { const c = 2.2; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };

/** Draws the heading's own letters and icons into a picture, where each one really is on the page. */
function trace(root: HTMLElement, width: number, height: number, origin: DOMRect) {
  const sheet = document.createElement("canvas");
  sheet.width = width; sheet.height = height;
  const g = sheet.getContext("2d", { willReadFrequently: true })!, range = document.createRange(), lines = new Map<number, { left: number; right: number; top: number; bottom: number }>();
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walk.nextNode() as Text | null; node; node = walk.nextNode() as Text | null) {
    const style = getComputedStyle(node.parentElement!), text = node.data;
    g.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    g.fillStyle = style.color;
    g.textBaseline = "alphabetic";
    for (let i = 0; i < text.length; i++) {
      if (!text[i]!.trim()) continue;
      range.setStart(node, i); range.setEnd(node, i + 1);
      const r = range.getClientRects()[0];
      if (!r) continue;
      const x = r.left - origin.left + ROOM.side, top = r.top - origin.top + ROOM.top, ascent = g.measureText(text[i]!).fontBoundingBoxAscent;
      g.fillText(text[i]!, x, top + ascent);
      // Which line it is on, by where its top is.
      const key = Math.round(top / 4), line = lines.get(key);
      if (line) { line.left = Math.min(line.left, x); line.right = Math.max(line.right, x + r.width); line.bottom = Math.max(line.bottom, top + r.height); }
      else lines.set(key, { left: x, right: x + r.width, top, bottom: top + r.height });
    }
  }
  // The little bricks in the heading are bricks here too: a body and a stud, in their own colour.
  for (const icon of root.querySelectorAll("svg")) {
    const r = icon.getBoundingClientRect(), x = r.left - origin.left + ROOM.side, y = r.top - origin.top + ROOM.top;
    g.fillStyle = icon.querySelector("rect")?.getAttribute("fill") ?? "#141414";
    g.fillRect(x + r.width * 0.23, y, r.width * 0.54, r.height * 0.36);
    g.fillRect(x, y + r.height * 0.28, r.width, r.height * 0.72);
  }
  return { pixels: g.getImageData(0, 0, width, height), lines: [...lines.values()] };
}

/**
 * Puts the heading together. The bricks land from left to right, and as they do `reveal` is told how far across, in the
 * heading's own pixels, the real words can show, so each letter turns into itself the moment its bricks are down. `done`
 * is called once it all has. The returned function stops it early.
 */
export function buildMosaic(root: HTMLElement, canvas: HTMLCanvasElement, { cell, reveal, done }: { cell: number; reveal(px: number): void; done(): void }): () => void {
  const origin = root.getBoundingClientRect(), width = Math.ceil(origin.width + ROOM.side * 2), height = Math.ceil(origin.height + ROOM.top + ROOM.below);
  const scale = Math.min(2, devicePixelRatio);
  Object.assign(canvas.style, { left: `${-ROOM.side}px`, top: `${-ROOM.top}px`, width: `${width}px`, height: `${height}px` });
  canvas.width = width * scale; canvas.height = height * scale;
  const g = canvas.getContext("2d")!;
  g.scale(scale, scale);

  const { pixels, lines } = trace(root, width, height, origin), cols = Math.floor(width / cell), rows = Math.floor(height / cell);
  // Which cells the letters cover, and in what colour.
  const ink: (Rgb | null)[] = new Array(cols * rows).fill(null);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let covered = 0, best = 0, color: Rgb = [20, 20, 20];
    for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) {
      const i = ((r * cell + y) * width + c * cell + x) * 4, a = pixels.data[i + 3]!;
      if (a > 110) covered++;
      if (a > best) { best = a; color = [pixels.data[i]!, pixels.data[i + 1]!, pixels.data[i + 2]!]; }
    }
    if (covered >= cell * cell * 0.42) ink[r * cols + c] = color;
  }
  // The letters, in bricks one to three long.
  const targets: { c: number; r: number; len: number; color: Rgb }[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols;) {
      if (!ink[r * cols + c]) { c++; continue; }
      let run = 0;
      while (c + run < cols && ink[r * cols + c + run]) run++;
      for (let left = run; left > 0;) { const len = Math.min(left, left === 4 ? 2 : 1 + Math.floor(Math.random() * 3)); targets.push({ c, r, len, color: ink[r * cols + c]! }); c += len; left -= len; }
    }
  }
  // The wall over every line, in running bond like a real one, one bright brick after another.
  const bricks: Brick[] = [], free: Brick[][] = lines.map(() => []);
  lines.forEach((line, n) => {
    const c0 = Math.floor(line.left / cell), c1 = Math.ceil(line.right / cell), r0 = Math.floor(line.top / cell), r1 = Math.ceil(line.bottom / cell);
    for (let r = r0; r < r1; r++) for (let c = c0 - (r % 2); c < c1; c += 2) {
      const brick: Brick = {
        from: { x: Math.max(c, c0) * cell, y: r * cell, len: Math.min(2, c1 - Math.max(c, c0), c + 2 - c0) }, to: null,
        start: rgb(BRIGHT[Math.floor(Math.random() * BRIGHT.length)]!), end: [0, 0, 0],
        appear: ((c - c0) / Math.max(1, cols)) * WHEN.wall + Math.random() * 70, go: 0,
        vx: (Math.random() - 0.5) * 160, vy: -60 - Math.random() * 220, spin: (Math.random() - 0.5) * 9, arc: 0,
      };
      if (brick.from.len > 0) { bricks.push(brick); free[n]!.push(brick); }
    }
  });
  // Each brick a letter needs is taken from the wall nearby, so the wall visibly shuffles rather than just crumbling.
  for (const t of targets) {
    const n = lines.findIndex((l) => t.r * cell + cell / 2 >= l.top && t.r * cell <= l.bottom), pool = free[n] ?? free.flat();
    if (!pool.length) continue;
    let pick = -1;
    for (let tries = 0; tries < 10 && pick < 0; tries++) { const i = Math.floor(Math.random() * pool.length), b = pool[i]!; if (Math.abs(b.from.x - t.c * cell) < cell * 22) pick = i; }
    if (pick < 0) pick = Math.floor(Math.random() * pool.length);
    const b = pool.splice(pick, 1)[0]!;
    b.to = { x: t.c * cell, y: t.r * cell, len: t.len };
    b.end = t.color;
    b.arc = 6 + Math.random() * 16;
  }
  // Bricks for the letters go from left to right, so the words can show from left to right behind them.
  const JITTER = 90;
  for (const b of bricks) b.go = WHEN.shuffle + ((b.to ? b.to.x : b.from.x) / width) * WHEN.across + Math.random() * JITTER;
  /** How far across, in canvas pixels, every letter brick has landed by time `t`. */
  const downTo = (t: number) => ((t - WHEN.shuffle - JITTER - WHEN.move) / WHEN.across) * width;
  const landed = Math.max(0, ...bricks.filter((b) => b.to).map((b) => b.go + WHEN.move));

  const start = performance.now();
  let frame = 0, handed = false;
  const piece = (x: number, y: number, len: number, color: string) => {
    const w = len * cell - 0.6, h = cell - 0.6;
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
    for (let i = 0; i < len; i++) g.fillRect(x + i * cell + cell * 0.25, y - cell * 0.22, cell * 0.5 - 0.3, cell * 0.22);
    g.fillStyle = "rgba(255,255,255,.32)"; g.fillRect(x, y, w, 0.7);
    g.fillStyle = "rgba(0,0,0,.2)"; g.fillRect(x, y + h - 0.7, w, 0.7);
  };
  function draw(now: number) {
    const t = now - start;
    g.clearRect(0, 0, width, height);
    let busy = false;
    // The words show up to where every brick is down; a letter's bricks fade as the words reach them. The spares carry on falling.
    const edge = downTo(t);
    reveal(edge - ROOM.side);
    for (const b of bricks) {
      if (t < b.appear) { busy = true; continue; }
      const grow = pop(clamp((t - b.appear) / 160));
      if (b.to) {
        const after = clamp((edge - (b.to.x + b.to.len * cell)) / 24);
        if (after >= 1) continue;
        busy = true;
        // Picked up, carried over in an arc, and pressed down, already the colour of the word when it lands.
        const k = clamp((t - b.go) / WHEN.move), e = inOut(k), len = k < 0.5 ? b.from.len : b.to.len;
        const x = b.from.x + (b.to.x - b.from.x) * e, y = b.from.y + (b.to.y - b.from.y) * e - Math.sin(k * Math.PI) * b.arc;
        const tone = clamp((t - b.go - WHEN.move * 0.35) / (WHEN.move * 0.65));
        g.save();
        g.globalAlpha = 1 - after;
        g.translate(x + (len * cell) / 2, y + cell / 2);
        g.scale(grow, grow);
        piece(-(len * cell) / 2, -cell / 2, len, mix(b.start, b.end, tone));
        g.restore();
      } else {
        // Not needed: it jumps off and drops away, turning as it goes.
        const s = Math.max(0, (t - b.go) / 1000);
        const x = b.from.x + b.vx * s, y = b.from.y + b.vy * s + 1300 * s * s, fade = clamp(1 - s / (WHEN.fall / 1000 * 1.6));
        if (fade <= 0) continue;
        busy = true;
        g.save();
        g.globalAlpha = fade;
        g.translate(x + (b.from.len * cell) / 2, y + cell / 2);
        g.rotate(b.spin * s);
        g.scale(grow, grow);
        piece(-(b.from.len * cell) / 2, -cell / 2, b.from.len, mix(b.start, b.start, 0));
        g.restore();
      }
    }
    if (t >= landed && !handed) { handed = true; done(); }
    if (!busy) { g.clearRect(0, 0, width, height); return; }
    frame = requestAnimationFrame(draw);
  }
  frame = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(frame);
}
