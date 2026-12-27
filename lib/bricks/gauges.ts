import { BufferAttribute, BufferGeometry, LineBasicMaterial, LineSegments, type WebGLRenderer } from "three";
import type { World } from "./world";

/**
 * How long the graphics card took over a frame, in milliseconds. It answers a few frames late, and some cards don't
 * answer at all, in which case it says nothing.
 */
export class GpuClock {
  private readonly gl: WebGL2RenderingContext;
  private readonly ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private readonly waiting: WebGLQuery[] = [];
  private open: WebGLQuery | null = null;
  /** The last few, so one odd frame doesn't make the number jump about. */
  private readonly took: number[] = [];

  constructor(renderer: WebGLRenderer) {
    this.gl = renderer.getContext() as WebGL2RenderingContext;
    this.ext = this.gl.getExtension("EXT_disjoint_timer_query_webgl2");
  }

  get works() { return this.ext !== null; }
  get ms(): number | null { return this.took.length ? this.took.reduce((a, b) => a + b, 0) / this.took.length : null; }

  start() {
    const { gl, ext } = this;
    if (!ext || this.open || this.waiting.length > 4) return;
    this.open = gl.createQuery();
    if (this.open) gl.beginQuery(ext.TIME_ELAPSED_EXT, this.open);
  }

  stop() {
    const { gl, ext } = this;
    if (!ext || !this.open) return;
    gl.endQuery(ext.TIME_ELAPSED_EXT);
    this.waiting.push(this.open);
    this.open = null;
    // A frame where the card was interrupted can't be trusted.
    const lost = gl.getParameter(ext.GPU_DISJOINT_EXT) as boolean;
    while (this.waiting.length && gl.getQueryParameter(this.waiting[0]!, gl.QUERY_RESULT_AVAILABLE)) {
      const done = this.waiting.shift()!;
      if (!lost) { this.took.push((gl.getQueryParameter(done, gl.QUERY_RESULT) as number) / 1e6); if (this.took.length > 20) this.took.shift(); }
      gl.deleteQuery(done);
    }
  }

  dispose() { for (const q of this.waiting) this.gl.deleteQuery(q); this.waiting.length = 0; }
}

/** The outline of everything the physics can touch, drawn over the bricks. Slow, so it is only for looking at. */
export class Outlines {
  readonly lines = new LineSegments(new BufferGeometry(), new LineBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, toneMapped: false }));

  constructor(private readonly world: World) {
    this.lines.frustumCulled = false;
    this.lines.renderOrder = 999;
  }

  update() {
    // These arrays belong to the physics engine and change under its feet, so they are copied.
    const { vertices, colors } = this.world.physics.debugRender(), g = this.lines.geometry;
    g.setAttribute("position", new BufferAttribute(vertices.slice(), 3));
    g.setAttribute("color", new BufferAttribute(colors.slice(), 4));
  }

  dispose() { this.lines.geometry.dispose(); this.lines.material.dispose(); }
}
