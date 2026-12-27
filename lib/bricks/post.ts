import { Color, DepthTexture, HalfFloatType, type PerspectiveCamera, type Scene, UnsignedByteType, UnsignedIntType, type WebGLRenderer, WebGLRenderTarget } from "three";
import { FXAAPass } from "three/examples/jsm/postprocessing/FXAAPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import type { SMAAPass } from "three/examples/jsm/postprocessing/SMAAPass.js";
import type { N8AOPass } from "n8ao";
import type { Quality } from "./quality";

/** Shade and edge smoothing are big, and a slow machine never needs them, so they are only fetched for one that does. */
type Tools = { shade: typeof N8AOPass | null; smooth: typeof SMAAPass | null };
export async function toolsFor({ shade, smooth }: Quality): Promise<Tools> {
  const [a, b] = await Promise.all([shade ? import("n8ao") : null, smooth === "best" ? import("three/examples/jsm/postprocessing/SMAAPass.js") : null]);
  return { shade: a && a.N8AOPass, smooth: b && b.SMAAPass };
}

/**
 * What happens to a picture between drawing it and showing it: shade in the corners, the right colours, soft edges. Each
 * step has a buffer as big as the screen, so there are as few as possible, and none holds more than it has to.
 */
export class Post {
  /** Light as it is, then colours as they are shown. */
  private readonly light: WebGLRenderTarget;
  private readonly shown = new WebGLRenderTarget(1, 1, { depthBuffer: false, type: UnsignedByteType });
  private readonly shade: N8AOPass | null;
  private readonly output = new OutputPass();
  private readonly edges: SMAAPass | FXAAPass;

  constructor(private readonly renderer: WebGLRenderer, private readonly scene: Scene, private readonly camera: PerspectiveCamera, tools: Tools, dark: Color, half: boolean) {
    this.light = new WebGLRenderTarget(1, 1, { type: HalfFloatType, depthBuffer: !tools.shade });
    if (!tools.shade) this.light.depthTexture = new DepthTexture(1, 1, UnsignedIntType);
    this.shade = tools.shade && new tools.shade(scene, camera, 1, 1);
    if (this.shade) {
      // Saying it doesn't care about see-through things saves looking for them, and drawing everything twice more.
      Object.assign(this.shade.configuration, { transparencyAware: false, aoRadius: 2, distanceFalloff: 0.6, intensity: 2.6, halfRes: half, gammaCorrection: false, color: dark });
      this.shade.setQualityMode("Neural-Performance");
      this.shade.renderToScreen = false;
    }
    this.output.renderToScreen = false;
    this.edges = tools.smooth ? new tools.smooth() : new FXAAPass();
    this.edges.renderToScreen = true;
    // Edges fit in bytes. It asks for twice that.
    if (tools.smooth) for (const target of Object.values(this.edges)) if (target instanceof WebGLRenderTarget) target.texture.type = UnsignedByteType;
  }

  /** Where the world is drawn, for getting its materials ready in advance. */
  get target(): WebGLRenderTarget { return this.light; }

  setSize(width: number, height: number) { for (const part of [this.light, this.shown, this.shade, this.edges]) part?.setSize(width, height); }

  render() {
    const { renderer, light, shown } = this;
    if (this.shade) this.shade.render(renderer, light, light, 0, false);
    else { renderer.setRenderTarget(light); renderer.render(this.scene, this.camera); }
    this.output.render(renderer, shown, light, 0, false);
    this.edges.render(renderer, light, shown, 0, false);
    renderer.setRenderTarget(null);
  }

  dispose() { this.light.depthTexture?.dispose(); for (const part of [this.light, this.shown, this.shade, this.output, this.edges]) part?.dispose(); }
}
