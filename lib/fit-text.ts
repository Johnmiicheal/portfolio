/**
 * Writes `text` at (x, y), no wider than `max`: squeezed sideways if it has to be, the way the text is aligned. Canvas can
 * do this itself (fillText's fourth argument), but Safari then draws nothing at all once the text needs squeezing.
 */
export function fitText(g: CanvasRenderingContext2D, text: string, x: number, y: number, max: number) {
  const wide = g.measureText(text).width;
  if (wide <= max) { g.fillText(text, x, y); return; }
  g.save();
  g.translate(x, y);
  g.scale(max / wide, 1);
  g.fillText(text, 0, 0);
  g.restore();
}
