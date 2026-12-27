import { BoxGeometry, CylinderGeometry, Group, InstancedBufferAttribute, InstancedBufferGeometry, type IUniform, type Material, Mesh, MeshBasicMaterial, Vector3 } from "three";
import { dice } from "./parts";

/** What the sky is doing. */
export type Kind = "clear" | "snow" | "rain" | "storm" | "fog";
export const KINDS: readonly Kind[] = ["clear", "snow", "rain", "storm", "fog"];
export type Season = "winter" | "spring" | "summer" | "autumn";

/** The season in London, where the island is. */
export function season(now = new Date()): Season {
  const month = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", month: "numeric" }).format(now));
  return month === 12 || month <= 2 ? "winter" : month <= 5 ? "spring" : month <= 8 ? "summer" : "autumn";
}
/** How likely each kind of weather is, season by season. It is England, so it rains in all but one. */
export const MIX: Readonly<Record<Season, readonly (readonly [Kind, number])[]>> = {
  winter: [["snow", 0.65], ["fog", 0.2], ["clear", 0.15]],
  spring: [["clear", 0.5], ["rain", 0.4], ["storm", 0.1]],
  summer: [["clear", 0.7], ["rain", 0.15], ["storm", 0.15]],
  autumn: [["rain", 0.35], ["fog", 0.3], ["clear", 0.25], ["storm", 0.1]],
};
/** Some weather for the season, from a number between 0 and 1. */
export function pick(of: Season, roll: number): Kind {
  let left = roll;
  for (const [kind, chance] of MIX[of]) if ((left -= chance) < 0) return kind;
  return MIX[of][0]![0];
}
/** The weather `?weather=` in the address asks for, if it asks for one there is. */
export function asked(search: string): Kind | null { const kind = new URLSearchParams(search).get("weather"); return KINDS.find((k) => k === kind) ?? null; }

/** How grey the light goes and how thick the fog is, for each kind. */
const LOOKS: Record<Kind, { overcast: number; fog: number }> = { clear: { overcast: 0, fog: 0 }, snow: { overcast: 0.3, fog: 0.12 }, rain: { overcast: 0.55, fog: 0.1 }, storm: { overcast: 0.85, fog: 0.18 }, fog: { overcast: 0.35, fog: 1 } };
/** How hard the wind blows across, in studs a second, for each kind. */
const WINDS: Record<Kind, number> = { clear: 1, snow: 1.4, rain: 2.6, storm: 7, fog: 0.5 };
/** How deep the snow is when you arrive in winter, and how many seconds it takes to finish the job while you watch. */
const ALREADY = 0.82, SETTLES = 150;
/** How long one kind of weather lasts before the next, in seconds. */
const LASTS = [150, 260] as const;
const MOST = 3200;
/**
 * How big the box of falling things is, times its usual size. Every flake is somewhere in the world, so the box can't grow or
 * shrink as the camera moves without dragging all of them along with it. It changes in steps instead, while they are faded out.
 */
const SPANS = [1, 2.4, 4.6] as const;
/** How far the camera can be from what it looks at before the next box up, and how close before the next one down. */
const WIDER = [125, 260], NARROWER = [100, 215];

/**
 * Things coming down: round white plates for snow, or thin streaks that lean into the wind for rain. The graphics card works
 * out where each one is, so a thousand cost no more than ten.
 */
class Fall {
  readonly mesh: Mesh<InstancedBufferGeometry, MeshBasicMaterial>;
  readonly time = { value: 0 };
  /** How far they have come down and been blown across since the start, added up a little every frame, so a change of speed or wind moves nothing that is already in the air. */
  readonly fall = { value: 0 };
  readonly drift = { value: 0 };
  readonly wind = { value: 0 };
  readonly centre = { value: new Vector3() };
  readonly span = { value: 1 };
  readonly size = { value: 0 };
  /** How far it has started coming down, from 0 to 1, whether or not it can be seen just now. */
  grown = 0;

  constructor(readonly rain: boolean) {
    const shape = rain ? new BoxGeometry(0.07, 2.1, 0.07) : new CylinderGeometry(0.3, 0.3, 0.26, 9), g = new InstancedBufferGeometry(), roll = dice(rain ? 77 : 1225);
    g.setAttribute("position", shape.getAttribute("position")); g.setAttribute("normal", shape.getAttribute("normal")); g.setIndex(shape.index);
    g.setAttribute("seed", new InstancedBufferAttribute(Float32Array.from({ length: MOST * 4 }, roll), 4));
    const material = new MeshBasicMaterial({ transparent: true, depthWrite: false, opacity: rain ? 0.5 : 1 });
    if (rain) material.defines = { RAIN: "" };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { time: this.time, fall: this.fall, drift: this.drift, wind: this.wind, centre: this.centre, span: this.span, size: this.size });
      shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 seed;\nuniform float time, fall, drift, wind, span, size;\nuniform vec3 centre;\nvarying float lit;").replace("#include <begin_vertex>", `#include <begin_vertex>
        vec3 air = vec3(128.0, 62.0, 128.0) * span, at = seed.xyz * air;
        #ifdef RAIN
          float down = 30.0 + seed.w * 14.0;
          at.y -= fall * down * span; at.x += drift * span;
        #else
          at.y -= fall * (4.2 + seed.w * 3.6) * span;
          at.x += (drift + sin(time * 0.7 + seed.w * 40.0) * 2.2) * span; at.z += cos(time * 0.55 + seed.x * 60.0) * 1.9 * span;
        #endif
        at = mod(at - centre + air * 0.5, air) - air * 0.5 + centre;
        // The ones right in front of the lens stay out of your face.
        float near = smoothstep(12.0, 34.0, distance(at, cameraPosition) / span);
        #ifdef RAIN
          // Along the way it is going.
          float a = atan(wind, down); mat2 lean = mat2(cos(a), sin(a), -sin(a), cos(a));
          transformed.xy = lean * transformed.xy; lit = 1.0;
          transformed = transformed * vec3(1.0, 0.7 + seed.y * 0.6, 1.0) * pow(span, 0.62) * size * near + at;
        #else
          // They rock on the way down.
          float turn = sin(time * (0.6 + seed.w) + seed.z * 6.3) * 0.9, tilt = 0.5 + cos(time * 0.8 + seed.x * 6.3) * 0.6;
          mat2 roll = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)), tip = mat2(cos(tilt), sin(tilt), -sin(tilt), cos(tilt));
          vec3 faces = normal; faces.xy = roll * faces.xy; faces.yz = tip * faces.yz; lit = 0.5 + 0.5 * faces.y;
          transformed.xy = roll * transformed.xy; transformed.yz = tip * transformed.yz;
          // Seen from the map they are further apart, but not as much bigger.
          transformed = transformed * (0.55 + seed.y * 0.55) * pow(span, 0.62) * size * near + at;
        #endif`);
      shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying float lit;").replace("#include <color_fragment>",
        rain ? "diffuseColor.rgb = vec3(0.82, 0.89, 1.0);" : "diffuseColor.rgb = mix(vec3(0.52, 0.66, 0.86), vec3(0.94, 0.97, 1.0), smoothstep(0.3, 0.9, lit));");
    };
    this.mesh = new Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  set count(n: number) { this.mesh.geometry.instanceCount = Math.max(0, Math.min(MOST, Math.round(n))); }

  update(seconds: number, speed: number, wind: number) {
    this.time.value += seconds; this.fall.value += seconds * speed; this.drift.value += seconds * wind; this.wind.value = wind;
    this.mesh.visible = this.size.value > 0.01 && this.mesh.geometry.instanceCount > 0;
  }

  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** What the weather does to the light, for whoever draws the picture. */
export type WeatherLook = { overcast: number; fog: number; flash: number };

/**
 * The sky over the island. It picks something to suit the season, and every few minutes something else. Snow settles and
 * stays all winter, rain soaks the ground and it dries again, fog rolls in, and a storm has lightning in it.
 */
export class Weather {
  readonly root = new Group();
  /** How deep the snow lies, and how wet the ground is, from 0 to 1, for everything they land on. */
  readonly depth = { value: 0 };
  readonly wet = { value: 0 };
  /** What it is doing now, and whether that was chosen for it. The rest is for the developer: wind and speed as multiples, how much falls, and whether snow keeps settling. */
  readonly tuning = { kind: "clear" as Kind, fixed: false, wind: 1, speed: 1, amount: 1, settling: true };
  readonly look: WeatherLook = { overcast: 0, fog: 0, flash: 0 };
  /** Thunder, this many seconds after the flash, and this loud from 0 to 1. */
  onThunder: ((delay: number, loud: number) => void) | null = null;
  /** How long until the weather changes, and until the next flash. */
  until: number;
  private bolt = 4;
  private readonly flakes = new Fall(false);
  private readonly drops = new Fall(true);
  /** As many as this machine can take. */
  private most = 0;
  /** Which box they are in, which one they are going to, and how far faded in they are. */
  private step = 0;
  private next = 0;
  private shown = 1;

  constructor(private readonly still: boolean, readonly season: Season, fixed: Kind | null, private readonly roll: () => number = Math.random) {
    const kind = fixed ?? pick(season, roll());
    Object.assign(this.tuning, { kind, fixed: fixed !== null });
    this.until = LASTS[0] + roll() * (LASTS[1] - LASTS[0]);
    // In winter it has snowed already, whatever it is doing now. Anything wet has been wet for a while.
    this.depth.value = season === "winter" || kind === "snow" ? ALREADY : 0;
    this.wet.value = kind === "rain" || kind === "storm" ? 1 : 0;
    Object.assign(this.look, LOOKS[kind]);
    this.root.add(this.flakes.mesh, this.drops.mesh);
  }

  /** How many things can be in the air at once on this machine. */
  set count(n: number) { this.most = n; }
  get count() { return this.most; }
  /** How hard it is raining, from 0 to 1, for the sound of it. */
  get raining() { return this.drops.size.value * (this.tuning.kind === "storm" ? 1 : 0.6); }

  /** `at` is the middle of the picture and `reach` how far the camera is from it. Nothing falls until `ready`. */
  update(seconds: number, at: Vector3, reach: number, ready: boolean) {
    const { tuning, look } = this;
    if (!tuning.fixed && (this.until -= seconds) < 0) { tuning.kind = pick(this.season, this.roll()); this.until = LASTS[0] + this.roll() * (LASTS[1] - LASTS[0]); }
    const { kind } = tuning, toward = 1 - Math.exp(-0.35 * seconds), wind = WINDS[kind] * tuning.wind, wet = kind === "rain" || kind === "storm";
    look.overcast += (LOOKS[kind].overcast - look.overcast) * toward;
    look.fog += (LOOKS[kind].fog - look.fog) * toward;

    // Snow stays all winter. Out of season, or in the rain, it goes.
    if (kind === "snow") { if (tuning.settling) this.depth.value = Math.min(1, this.depth.value + (seconds * (1 - ALREADY)) / SETTLES); }
    else if (wet || this.season !== "winter") this.depth.value = Math.max(0, this.depth.value - seconds / (wet ? 90 : 150));
    this.wet.value = Math.max(0, Math.min(1, this.wet.value + seconds * (wet ? 1 / 20 : -1 / 80)));

    // Lightning, now and then, and the thunder after it: the further off, the later and the quieter.
    look.flash *= Math.exp(-9 * seconds);
    if (kind === "storm" && ready && (this.bolt -= seconds) < 0) {
      const far = this.roll();
      look.flash = 1; this.bolt = 5 + this.roll() * 12;
      setTimeout(() => { this.look.flash = Math.max(this.look.flash, 0.7); }, 110);
      this.onThunder?.(0.3 + far * 2.4, 1 - far * 0.6);
    }

    // Out, change boxes while nobody can see, and back in.
    if (this.next === this.step) this.next = this.step + 1 < SPANS.length && reach > WIDER[this.step]! ? this.step + 1 : this.step > 0 && reach < NARROWER[this.step - 1]! ? this.step - 1 : this.step;
    this.shown = Math.max(0, Math.min(1, this.shown + seconds * (this.next === this.step ? 3 : -5)));
    if (this.next !== this.step && !this.shown) this.step = this.next;
    // Down, and blown along, a little more every frame.
    const fading = 1 - Math.exp(-0.9 * seconds), span = SPANS[this.step]!;
    for (const [fall, falling, many] of [[this.flakes, kind === "snow", 1], [this.drops, wet, kind === "storm" ? 1.5 : 1.1]] as const) {
      fall.grown += ((ready && falling && !this.still ? 1 : 0) - fall.grown) * fading;
      fall.size.value = fall.grown * this.shown;
      fall.count = this.most * many * tuning.amount;
      fall.span.value = span; fall.centre.value.set(at.x, 27 * span, at.z);
      fall.update(seconds, tuning.speed, wind);
    }
  }

  dispose() { this.flakes.dispose(); this.drops.dispose(); }
}

type Shader = { uniforms: Record<string, IUniform>; vertexShader: string; fragmentShader: string };
type Frosted = Material & { defines?: Record<string, unknown> };
/**
 * Lets the weather lie on a material. Snow goes on whatever faces up, a stud at a time, in drifts, and `cover` is how much of
 * it ends up white. `lawn` leaves out sand, and with `cleared` also whatever has nothing in its corner of the stamp, which is
 * every road and path. Rain gets everything that faces up a little darker and a lot shinier, roads included.
 */
export function frost(material: Frosted, { depth, wet }: Pick<Weather, "depth" | "wet">, { cover, lawn = false, cleared = false }: { cover: number; lawn?: boolean; cleared?: boolean }) {
  const before = material.onBeforeCompile;
  material.defines = { ...material.defines, COVER: cover.toFixed(3), ...(lawn && { LAWN: "" }), ...(cleared && { CLEARED: "" }) };
  material.onBeforeCompile = (shader: Shader, renderer) => {
    before.call(material, shader as Parameters<typeof before>[0], renderer);
    shader.uniforms.fallen = depth;
    shader.uniforms.soaked = wet;
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 lands;\nvarying float open, up;").replace("#include <begin_vertex>", `#include <begin_vertex>
      vec4 lies = vec4(transformed, 1.0); vec3 faces = objectNormal;
      #ifdef USE_BATCHING
        lies = batchingMatrix * lies; faces = mat3(batchingMatrix) * faces;
        // A brick that is knocked or picked up leaves the grid, and the snow falls off it.
        vec2 off = abs(fract(batchingMatrix[3].xz * 2.0 + 0.5) - 0.5);
        float put = step(off.x + off.y, 0.02) * step(0.999, batchingMatrix[1].y);
      #else
        float put = 1.0;
      #endif
      #ifdef USE_INSTANCING
        lies = instanceMatrix * lies; faces = mat3(instanceMatrix) * faces;
      #endif
      lands = (modelMatrix * lies).xyz;
      up = smoothstep(0.4, 0.75, normalize(mat3(modelMatrix) * faces).y);
      open = put * up;
      #ifdef CLEARED
        open *= step(0.5, uv.x);
      #elif defined(LAWN)
        // A stud in a drift is white all the way round.
        open = 1.0;
      #endif`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", `#include <common>
      varying vec3 lands; varying float open, up; uniform float fallen, soaked;
      float chance(vec2 p) { p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 19.19); return fract((p.x + p.y) * p.x); }
      float drift(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(chance(i), chance(i + vec2(1.0, 0.0)), f.x), mix(chance(i + vec2(0.0, 1.0)), chance(i + vec2(1.0, 1.0)), f.x), f.y); }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
      {
        // Studs too far away to tell apart share one shade, or they would flicker.
        vec2 stud = floor(lands.xz) + 0.5; float blur = smoothstep(0.35, 1.1, length(fwidth(lands.xz)));
        // Big drifts first, then a ragged edge, and only a little of it left to chance.
        #ifdef LAWN
          const float far = 0.06;
        #else
          const float far = 0.16;
        #endif
        float need = drift(stud * far) * 0.58 + drift(stud * far * 2.8 + 11.0) * 0.34 + mix(chance(stud), 0.5, blur) * 0.08, soft = mix(0.012, 0.1, blur);
        float white = open * smoothstep(-soft, soft, fallen * COVER - need);
        #ifdef LAWN
          // Not on sand, and not on the sea, which is at the bottom of everything.
          white *= (1.0 - step(0.7, vColor.r) * step(vColor.b, 0.45)) * step(0.35, lands.y);
        #endif
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.87, 0.96), white);
        diffuseColor.rgb *= 1.0 - 0.2 * soaked * up * (1.0 - white);
      }`)
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.08, soaked * up);");
  };
  material.customProgramCacheKey = () => `frost ${lawn} ${cleared} ${before.toString().length}`;
}
