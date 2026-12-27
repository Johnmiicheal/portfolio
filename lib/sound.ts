/**
 * The site's sounds, all plastic: bricks tapped, picked up, pressed together. Nothing is a recording. Each sound is made as
 * it plays, from three parts, the way a brick sounds: a click, a burst of noise through a narrow band for the hard edge
 * meeting; a body, a short tone that drops in pitch as it dies, for the hollow plastic; and the ring of the struck plastic,
 * a few overtones that are not in tune with each other, gone almost at once. Each sound is a job, not a volume: a harder
 * press is a different stack of these, not the same one louder. No two plays are quite alike.
 */
export type Sound = "tap" | "select" | "press" | "toggle-on" | "toggle-off" | "typing" | "success" | "gong";

/**
 * The one sound that is not plastic: a big Chinese gong, struck once and left to sound, for a moment worth one. A soft
 * thump of the beater; a deep note; and over it overtones out of tune with each other, each a pair a hair apart so they
 * shimmer, the higher ones swelling a moment after the strike the way a gong blooms, then all fading over seconds, the
 * low ones last. Its pitch, then each overtone as how many times the pitch, how loud, and how long it lasts.
 */
const GONG = {
  pitch: 92,
  overtones: [[1, 1, 5.6], [1.49, 0.6, 4.6], [2.03, 0.5, 4], [2.44, 0.42, 3.5], [2.98, 0.36, 3], [3.52, 0.3, 2.6], [4.16, 0.24, 2.2], [4.97, 0.18, 1.8], [5.71, 0.14, 1.5], [6.93, 0.1, 1.2]] as const,
  loud: 0.34,
};

/** One click: the body's pitch, how long it rings, how loud, where the edge's noise sits, and how much the plastic rings. */
type Click = { pitch: number; ring: number; loud: number; edge: number; struck?: number };
/** Each sound as clicks, with when each comes after the first, in seconds. */
const SOUNDS: Record<Exclude<Sound, "gong">, [number, Click][]> = {
  // A fingertip on a brick.
  tap: [[0, { pitch: 1700, ring: 0.035, loud: 0.5, edge: 4200, struck: 0.18 }]],
  // Lighter, higher: a brick picked out of the pile.
  select: [[0, { pitch: 2300, ring: 0.028, loud: 0.32, edge: 5200, struck: 0.12 }]],
  // Pressing hard, the way Enter is: a low thud under the click, and the click a touch later, as a brick goes fully home.
  press: [[0, { pitch: 620, ring: 0.06, loud: 0.42, edge: 1800 }], [0.012, { pitch: 1500, ring: 0.04, loud: 0.5, edge: 3800, struck: 0.24 }]],
  // Two bricks pressed together: the press, then the seat, lower and fuller.
  "toggle-on": [[0, { pitch: 2000, ring: 0.026, loud: 0.38, edge: 5000 }], [0.042, { pitch: 1150, ring: 0.05, loud: 0.55, edge: 3200, struck: 0.2 }]],
  // Pulled apart: the catch letting go, then the brick coming free, higher.
  "toggle-off": [[0, { pitch: 1150, ring: 0.03, loud: 0.42, edge: 3000 }], [0.038, { pitch: 2100, ring: 0.026, loud: 0.32, edge: 5200, struck: 0.1 }]],
  // A key: tiny.
  typing: [[0, { pitch: 2500, ring: 0.018, loud: 0.16, edge: 6000 }]],
  // Something worked: two bricks clicked on, the second higher, the way a stack goes up.
  success: [[0, { pitch: 1400, ring: 0.04, loud: 0.4, edge: 3600, struck: 0.3 }], [0.085, { pitch: 2100, ring: 0.05, loud: 0.42, edge: 4800, struck: 0.36 }]],
};
/** The overtones of struck plastic, as multiples of the body's pitch: not whole numbers, which is what makes it plastic and not a bell. */
const STRUCK = [2.76, 5.4, 8.93];
/** How loud everything is, all together. */
const VOLUME = 0.22;
/** The same sound twice within this long, in seconds, plays once. */
const APART = 0.025;
const KEY = "sound";

let context: AudioContext | null = null, out: GainNode | null = null, noise: AudioBuffer | null = null;
const last = new Map<Sound, number>();

/** Whether sound is on. On unless it has been turned off, which is remembered. */
export function soundOn() {
  try { return localStorage.getItem(KEY) !== "off"; } catch { return true; }
}
export function setSound(on: boolean) {
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* A private window: it lasts until the page goes. */ }
  dispatchEvent(new Event("sound:change"));
}

/** Whether there has been a tap or a key yet. Before that a browser won't let audio start, and asking only gets a warning. */
const allowed = () => navigator.userActivation?.hasBeenActive ?? true;

/** The audio, made on first use. A browser only lets it start after a tap or a key, so before that, nothing plays. */
function ready(): AudioContext | null {
  if (typeof window === "undefined" || !("AudioContext" in window) || !allowed()) return null;
  if (!context) {
    context = new AudioContext();
    out = context.createGain(); out.gain.value = VOLUME;
    const squeeze = context.createDynamicsCompressor();
    out.connect(squeeze).connect(context.destination);
    noise = context.createBuffer(1, Math.round(context.sampleRate * 0.05), context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (context.state === "suspended") void context.resume();
  return context;
}

function click(ctx: AudioContext, at: number, { pitch, ring, loud, edge, struck = 0 }: Click) {
  // The plastic ringing: each overtone quieter and shorter than the last.
  if (struck) STRUCK.forEach((times, i) => {
    const tone = ctx.createOscillator(), gain = ctx.createGain(), last = 0.012 + ring * (0.5 / (i + 1));
    tone.type = "sine"; tone.frequency.setValueAtTime(pitch * times, at);
    gain.gain.setValueAtTime(0.0001, at); gain.gain.linearRampToValueAtTime(loud * struck / (i + 1), at + 0.001); gain.gain.exponentialRampToValueAtTime(0.0001, at + last);
    tone.connect(gain).connect(out!); tone.start(at); tone.stop(at + last + 0.02);
  });
  const body = ctx.createOscillator(), bodyGain = ctx.createGain();
  body.type = "triangle";
  body.frequency.setValueAtTime(pitch, at); body.frequency.exponentialRampToValueAtTime(pitch * 0.55, at + ring);
  bodyGain.gain.setValueAtTime(0.0001, at); bodyGain.gain.linearRampToValueAtTime(loud, at + 0.002); bodyGain.gain.exponentialRampToValueAtTime(0.0001, at + ring);
  body.connect(bodyGain).connect(out!); body.start(at); body.stop(at + ring + 0.02);
  const hit = ctx.createBufferSource(), band = ctx.createBiquadFilter(), hitGain = ctx.createGain();
  hit.buffer = noise; band.type = "bandpass"; band.frequency.value = edge; band.Q.value = 1.4;
  hitGain.gain.setValueAtTime(loud * 0.9, at); hitGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.012);
  hit.connect(band).connect(hitGain).connect(out!); hit.start(at); hit.stop(at + 0.03);
}

function gong(ctx: AudioContext, at: number) {
  const pitch = GONG.pitch * (0.97 + Math.random() * 0.06);
  // The beater: a soft, low thump.
  const thump = ctx.createOscillator(), thumpGain = ctx.createGain();
  thump.type = "sine"; thump.frequency.setValueAtTime(pitch * 0.7, at); thump.frequency.exponentialRampToValueAtTime(pitch * 0.45, at + 0.18);
  thumpGain.gain.setValueAtTime(0.0001, at); thumpGain.gain.linearRampToValueAtTime(GONG.loud * 0.9, at + 0.006); thumpGain.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
  thump.connect(thumpGain).connect(out!); thump.start(at); thump.stop(at + 0.25);
  // The metal: each overtone a pair a hair apart, so it shimmers; the higher ones bloom a moment after the strike. The
  // whole note sags a touch as it dies, the way a big gong's does.
  GONG.overtones.forEach(([times, loud, last], i) => {
    const bloom = 0.04 + i * 0.07;
    for (const apart of [0.9975, 1.0025]) {
      const tone = ctx.createOscillator(), gain = ctx.createGain(), hz = pitch * times * apart;
      tone.type = "sine"; tone.frequency.setValueAtTime(hz, at); tone.frequency.exponentialRampToValueAtTime(hz * 0.985, at + last);
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.linearRampToValueAtTime(GONG.loud * loud * 0.35, at + 0.008);
      gain.gain.linearRampToValueAtTime(GONG.loud * loud * 0.5, at + bloom);
      // It rings on: over its time it falls to a twentieth of itself, still heard, and only then lets go.
      gain.gain.exponentialRampToValueAtTime(GONG.loud * loud * 0.025, at + last);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + last + 0.7);
      tone.connect(gain).connect(out!); tone.start(at); tone.stop(at + last + 0.8);
    }
  });
  // The wash: a hiss high up, swelling and fading with the bloom.
  const wash = ctx.createBufferSource(), band = ctx.createBiquadFilter(), washGain = ctx.createGain();
  wash.buffer = noise; wash.loop = true; band.type = "bandpass"; band.frequency.value = 3200; band.Q.value = 0.8;
  washGain.gain.setValueAtTime(0.0001, at); washGain.gain.linearRampToValueAtTime(GONG.loud * 0.05, at + 0.5); washGain.gain.exponentialRampToValueAtTime(0.0001, at + 2.8);
  wash.connect(band).connect(washGain).connect(out!); wash.start(at); wash.stop(at + 3);
}

/** Plays a sound, if sound is on and the audio may start. */
export function play(sound: Sound) {
  if (!soundOn()) return;
  const ctx = ready();
  if (!ctx) return;
  // Woken by this very tap, it is still starting up: the sound waits for it rather than being lost.
  if (ctx.state !== "running") { void ctx.resume().then(() => { if (ctx.state === "running") sounded(ctx, sound); }); return; }
  sounded(ctx, sound);
}

function sounded(ctx: AudioContext, sound: Sound) {
  const now = ctx.currentTime;
  if (now - (last.get(sound) ?? -1) < APART) return;
  last.set(sound, now);
  if (sound === "gong") { gong(ctx, now); return; }
  // Never quite the same twice: pitch within a few percent, loudness within ten, keys a little more.
  const by = (range: number) => 1 - range + Math.random() * range * 2, keys = sound === "typing" ? 2 : 1;
  for (const [after, c] of SOUNDS[sound]) click(ctx, now + after, { ...c, pitch: c.pitch * by(0.04 * keys), edge: c.edge * by(0.06 * keys), loud: c.loud * by(0.1) });
}

/** Lets the audio start, on the first tap or key. Call from a listener for one of those. */
export function wake() { if (soundOn()) ready(); }
