import {
  Color, type Camera, DepthTexture, Mesh, MeshNormalMaterial, OrthographicCamera, PlaneGeometry, type Scene, ShaderMaterial, WebGLRenderTarget, type WebGLRenderer,
} from "three";

/**
 * The outlines of a building-instructions drawing, laid over whatever has been drawn: every edge and every outline of every
 * part, in one colour, the width of a pen. They come from where the surface turns or one part stands in front of another,
 * so a round brick gets its sides as well as its rims. Only things on the first layer are outlined.
 */
export class Lines {
  /** How much of the outline shows, from none to all. */
  amount = 0;
  private readonly target = new WebGLRenderTarget(1, 1, { depthTexture: new DepthTexture(1, 1) });
  private readonly normals = new MeshNormalMaterial();
  private readonly ink: ShaderMaterial;
  private readonly sheet: Mesh;
  private readonly flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor(private readonly renderer: WebGLRenderer, color: string) {
    this.ink = new ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false,
      uniforms: { tNormal: { value: this.target.texture }, tDepth: { value: this.target.depthTexture }, texel: { value: [1, 1] }, near: { value: 1 }, far: { value: 100 }, amount: { value: 0 }, ink: { value: new Color(color) } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: `
        uniform sampler2D tNormal; uniform sampler2D tDepth; uniform vec2 texel; uniform float near, far, amount; uniform vec3 ink;
        varying vec2 vUv;
        float away(float d) { float z = d * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
        void main() {
          vec3 n = texture2D(tNormal, vUv).xyz * 2.0 - 1.0;
          float d = away(texture2D(tDepth, vUv).x), edge = 0.0;
          for (int i = 0; i < 4; i++) {
            vec2 o = i == 0 ? vec2(texel.x, 0.0) : i == 1 ? vec2(-texel.x, 0.0) : i == 2 ? vec2(0.0, texel.y) : vec2(0.0, -texel.y);
            vec3 m = texture2D(tNormal, vUv + o).xyz * 2.0 - 1.0;
            float e = away(texture2D(tDepth, vUv + o).x);
            edge = max(edge, smoothstep(0.22, 0.45, 1.0 - dot(n, m)));
            edge = max(edge, smoothstep(0.012, 0.03, abs(e - d) / min(e, d)));
          }
          gl_FragColor = vec4(ink, edge * amount);
        }`,
    });
    this.sheet = new Mesh(new PlaneGeometry(2, 2), this.ink);
    this.sheet.frustumCulled = false;
  }

  setSize(width: number, height: number) {
    const ratio = this.renderer.getPixelRatio(), w = Math.max(1, Math.round(width * ratio)), h = Math.max(1, Math.round(height * ratio));
    this.target.setSize(w, h);
    // A pen about one and a quarter pixels wide, whatever the screen.
    const pen = 1.25 * ratio;
    this.ink.uniforms.texel!.value = [pen / w, pen / h];
  }

  /** Draws the outlines over what is already on the screen. */
  draw(scene: Scene, camera: Camera & { near: number; far: number }) {
    if (this.amount <= 0.001) return;
    const { renderer } = this, mask = camera.layers.mask, before = scene.overrideMaterial, clear = renderer.getClearColor(new Color()), alpha = renderer.getClearAlpha(), auto = renderer.autoClear;
    // The shadows were drawn for the picture already; outlines don't need them again.
    const shadows = renderer.shadowMap.autoUpdate;
    renderer.shadowMap.autoUpdate = false;
    camera.layers.set(0);
    scene.overrideMaterial = this.normals;
    renderer.setRenderTarget(this.target);
    renderer.setClearColor(new Color(0.5, 0.5, 1), 1);
    renderer.clear();
    renderer.render(scene, camera);
    scene.overrideMaterial = before;
    camera.layers.mask = mask;
    renderer.setRenderTarget(null);
    renderer.setClearColor(clear, alpha);
    Object.assign(this.ink.uniforms.near!, { value: camera.near });
    Object.assign(this.ink.uniforms.far!, { value: camera.far });
    this.ink.uniforms.amount!.value = this.amount;
    renderer.autoClear = false;
    renderer.render(this.sheet, this.flat);
    renderer.autoClear = auto;
    renderer.shadowMap.autoUpdate = shadows;
  }

  dispose() { this.target.dispose(); this.target.depthTexture?.dispose(); this.normals.dispose(); this.ink.dispose(); this.sheet.geometry.dispose(); }
}
