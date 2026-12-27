import type { Sounds } from "./world";

/** Plastic on plastic, made from noise and two short tones. Nothing to download. */
export class Clicks implements Sounds {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private ears = { x: 0, wide: 60 };
  private recent: number[] = [];
  on = true;

  /** Browsers only let a page make sound after the visitor has touched it. */
  wake() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      const squash = this.ctx.createDynamicsCompressor();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.55;
      // One click is quiet and seven hundred bricks landing are not, so the loud end is held down and then turned down.
      squash.threshold.value = -20; squash.ratio.value = 12; squash.attack.value = 0.001;
      const loudness = this.ctx.createGain();
      loudness.gain.value = 0.55;
      this.out.connect(squash).connect(loudness).connect(this.ctx.destination);
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate * 0.1, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  listenAt(x: number, wide: number) { this.ears = { x, wide }; }

  private tick(pitch: number, loud: number, length: number, x: number, delay = 0, body = 0.35) {
    const { ctx, out, noise } = this;
    if (!this.on || !ctx || !out || !noise || ctx.state !== "running") return;
    const now = ctx.currentTime;
    this.recent = this.recent.filter((t) => now - t < 0.08);
    if (this.recent.length > 14) return;
    this.recent.push(now);
    const at = now + delay;
    const pan = ctx.createStereoPanner();
    pan.pan.value = Math.max(-0.8, Math.min(0.8, (x - this.ears.x) / this.ears.wide));
    pan.connect(out);

    const hiss = ctx.createBufferSource(), band = ctx.createBiquadFilter(), hissGain = ctx.createGain();
    hiss.buffer = noise;
    band.type = "bandpass"; band.frequency.value = pitch * 2.6; band.Q.value = 1.4;
    hissGain.gain.setValueAtTime(loud, at); hissGain.gain.exponentialRampToValueAtTime(0.001, at + length);
    hiss.connect(band).connect(hissGain).connect(pan);
    hiss.start(at, Math.random() * 0.04, length + 0.02);

    const tone = ctx.createOscillator(), toneGain = ctx.createGain();
    tone.type = "triangle";
    tone.frequency.setValueAtTime(pitch, at); tone.frequency.exponentialRampToValueAtTime(pitch * 0.7, at + length);
    toneGain.gain.setValueAtTime(loud * body, at); toneGain.gain.exponentialRampToValueAtTime(0.001, at + length * 1.3);
    tone.connect(toneGain).connect(pan);
    tone.start(at); tone.stop(at + length * 1.4);
  }

  private pitch = (size: number) => (1900 / (1 + Math.cbrt(size) * 0.32)) * (0.94 + Math.random() * 0.12);

  /** Two clicks close together: the studs going in, then the walls meeting. */
  snap(studs: number, x: number) {
    const pitch = this.pitch(studs);
    this.tick(pitch * 1.5, 0.35, 0.014, x);
    this.tick(pitch, 0.8, 0.034, x, 0.017, 0.6);
  }

  pop(studs: number, x: number) {
    const pitch = this.pitch(studs);
    this.tick(pitch * 0.8, 0.6, 0.03, x, 0, 0.8);
    this.tick(pitch * 1.7, 0.25, 0.012, x, 0.012);
  }

  knock(force: number, size: number, x: number) { this.tick(this.pitch(size) * 0.9, Math.min(0.75, 0.05 + force * 0.02), 0.028, x, 0, 0.5); }

  /** A plastic foot on a plastic floor. */
  step(x: number) { this.tick(620 + Math.random() * 160, 0.1, 0.022, x, 0, 0.7); }
  land(hard: number, x: number) { this.tick(330, Math.min(0.5, hard * 0.012), 0.05, x, 0, 1); }
  jump(x: number) { this.tick(520, 0.16, 0.03, x, 0, 0.9); }
  ink(x: number) { this.tick(1500 + Math.random() * 700, 0.16, 0.014, x, 0, 0.6); }

  /** Found one. Higher the more you have. */
  chime(had: number, x: number) {
    const { ctx, out } = this;
    if (!this.on || !ctx || !out || ctx.state !== "running") return;
    const scale = [0, 2, 4, 7, 9], root = 523 * 2 ** ((scale[had % 5]! + 12 * Math.floor(had / 5) * 0.5) / 12);
    [1, 1.5, 2].forEach((up, i) => {
      const at = ctx.currentTime + i * 0.075, tone = ctx.createOscillator(), gain = ctx.createGain(), pan = ctx.createStereoPanner();
      pan.pan.value = Math.max(-0.8, Math.min(0.8, (x - this.ears.x) / this.ears.wide));
      tone.type = "triangle"; tone.frequency.value = root * up;
      gain.gain.setValueAtTime(0.0001, at); gain.gain.exponentialRampToValueAtTime(0.3, at + 0.008); gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.42);
      tone.connect(gain).connect(pan).connect(out);
      tone.start(at); tone.stop(at + 0.45);
    });
  }

  /** One of the red lights, and a higher one when they go out. */
  beep(go: boolean) {
    const { ctx, out } = this;
    if (!this.on || !ctx || !out || ctx.state !== "running") return;
    const at = ctx.currentTime, tone = ctx.createOscillator(), gain = ctx.createGain();
    tone.type = "square"; tone.frequency.value = go ? 880 : 440;
    gain.gain.setValueAtTime(0.09, at); gain.gain.exponentialRampToValueAtTime(0.0001, at + (go ? 0.6 : 0.16));
    tone.connect(gain).connect(out);
    tone.start(at); tone.stop(at + 0.65);
  }

  /** The car's, or a ship's, which is lower and takes longer. */
  horn(ship = false) {
    const { ctx, out } = this;
    if (!this.on || !ctx || !out || ctx.state !== "running") return;
    const long = ship ? 1.1 : 0.2;
    for (const pitch of ship ? [98, 147] : [392, 494]) {
      const at = ctx.currentTime, tone = ctx.createOscillator(), gain = ctx.createGain();
      tone.type = "sawtooth"; tone.frequency.value = pitch;
      gain.gain.setValueAtTime(0.0001, at); gain.gain.exponentialRampToValueAtTime(ship ? 0.1 : 0.06, at + (ship ? 0.12 : 0.01)); gain.gain.setValueAtTime(ship ? 0.1 : 0.06, at + long); gain.gain.exponentialRampToValueAtTime(0.0001, at + long * 1.5);
      tone.connect(gain).connect(out);
      tone.start(at); tone.stop(at + long * 1.6);
    }
  }

  /** The tune before the hour, and then the big one. */
  bell(x: number) {
    const { ctx, out } = this;
    if (!this.on || !ctx || !out || ctx.state !== "running") return;
    [[415.3, 0], [370, 0.62], [329.6, 1.24], [246.9, 1.86], [164.8, 3.3]].forEach(([pitch, wait], i) => {
      // What makes a bell a bell is that its overtones don't quite fit.
      for (const [up, loud, long] of [[0.5, 0.5, 2.4], [1, 1, 1.9], [1.19, 0.5, 1.3], [2, 0.4, 0.9], [2.74, 0.2, 0.5]] as const) {
        const at = ctx.currentTime + wait!, tone = ctx.createOscillator(), gain = ctx.createGain(), pan = ctx.createStereoPanner(), last = long * (i === 4 ? 2 : 1);
        pan.pan.value = Math.max(-0.8, Math.min(0.8, (x - this.ears.x) / this.ears.wide));
        tone.frequency.value = pitch! * up;
        gain.gain.setValueAtTime(0.0001, at); gain.gain.exponentialRampToValueAtTime(loud * (i === 4 ? 0.2 : 0.13), at + 0.008); gain.gain.exponentialRampToValueAtTime(0.0001, at + last);
        tone.connect(gain).connect(pan).connect(out);
        tone.start(at); tone.stop(at + last + 0.05);
      }
    });
  }
  /** Into the water. */
  splash(x: number) { for (const [pitch, loud, wait] of [[260, 0.5, 0], [420, 0.3, 0.05], [700, 0.2, 0.11]] as const) this.tick(pitch, loud, 0.16, x, wait, 0.08); }

  private motor: { low: OscillatorNode; high: OscillatorNode; tone: BiquadFilterNode; gain: GainNode; squeal: GainNode } | null = null;
  /** The engine, for as long as you are in the car. It goes up through its gears, and the tyres complain. */
  engine(running: boolean, speed = 0, gas = 0, slip = 0) {
    const { ctx, out, noise } = this;
    if (!ctx || !out || !noise) return;
    if (!running || !this.on) { if (this.motor) { this.motor.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.08); this.motor.squeal.gain.setTargetAtTime(0, ctx.currentTime, 0.05); } return; }
    if (!this.motor) {
      const low = ctx.createOscillator(), high = ctx.createOscillator(), tone = ctx.createBiquadFilter(), gain = ctx.createGain(), hiss = ctx.createBufferSource(), band = ctx.createBiquadFilter(), squeal = ctx.createGain();
      low.type = high.type = "sawtooth"; tone.type = "lowpass"; tone.Q.value = 3; gain.gain.value = squeal.gain.value = 0;
      low.connect(tone); high.connect(tone); tone.connect(gain).connect(out);
      hiss.buffer = noise; hiss.loop = true; band.type = "bandpass"; band.frequency.value = 1150; band.Q.value = 6;
      hiss.connect(band).connect(squeal).connect(out);
      low.start(); high.start(); hiss.start();
      this.motor = { low, high, tone, gain, squeal };
    }
    const { low, high, tone, gain, squeal } = this.motor, now = ctx.currentTime, gear = Math.min(5, Math.floor(speed / 12)), revs = speed < 1 ? 0.12 + gas * 0.2 : 0.3 + (speed - gear * 12) / 12 * 0.55 + gear * 0.05, pitch = 62 + revs * 150;
    low.frequency.setTargetAtTime(pitch, now, 0.04); high.frequency.setTargetAtTime(pitch * 2.01, now, 0.04);
    tone.frequency.setTargetAtTime(380 + revs * 1500 + Math.max(0, gas) * 500, now, 0.05);
    gain.gain.setTargetAtTime(0.035 + Math.max(0, gas) * 0.03 + revs * 0.02, now, 0.06);
    squeal.gain.setTargetAtTime(Math.min(0.16, Math.max(0, slip - 6) * 0.012), now, 0.05);
  }

  /** Thunder: a crack if it is close, then a long low roll. Made fresh each time, so no two are the same. */
  thunder(delay: number, loud: number) {
    const { ctx, out } = this;
    if (!this.on || !ctx || !out || ctx.state !== "running") return;
    const long = 3.2, rate = ctx.sampleRate, buffer = ctx.createBuffer(1, rate * long, rate), data = buffer.getChannelData(0);
    // Brown noise: every sample a small step from the last, which is all low rumble and no hiss.
    let level = 0;
    for (let i = 0; i < data.length; i++) { level = (level + (Math.random() * 2 - 1) * 0.06) * 0.996; data[i] = level * 3.2 * (1 + 0.6 * Math.sin(i / rate * 9 + Math.sin(i / rate * 2.3) * 3)); }
    const at = ctx.currentTime + delay, roll = ctx.createBufferSource(), low = ctx.createBiquadFilter(), gain = ctx.createGain();
    roll.buffer = buffer; low.type = "lowpass"; low.frequency.setValueAtTime(900 * loud, at); low.frequency.exponentialRampToValueAtTime(110, at + 1.2);
    gain.gain.setValueAtTime(0.0001, at); gain.gain.exponentialRampToValueAtTime(0.9 * loud, at + 0.06); gain.gain.exponentialRampToValueAtTime(0.0001, at + long);
    roll.connect(low).connect(gain).connect(out);
    roll.start(at); roll.stop(at + long);
  }

  private pour: { gain: GainNode } | null = null;
  /** Rain, from 0 for none to 1 for a downpour, for as long as it lasts. */
  rain(hard: number) {
    const { ctx, out, noise } = this;
    if (!ctx || !out || !noise || (!this.pour && hard < 0.01)) return;
    if (!this.pour) {
      const hiss = ctx.createBufferSource(), band = ctx.createBiquadFilter(), soft = ctx.createBiquadFilter(), gain = ctx.createGain();
      hiss.buffer = noise; hiss.loop = true; band.type = "highpass"; band.frequency.value = 900; soft.type = "lowpass"; soft.frequency.value = 5200; gain.gain.value = 0;
      hiss.connect(band).connect(soft).connect(gain).connect(out);
      hiss.start();
      this.pour = { gain };
    }
    this.pour.gain.gain.setTargetAtTime(this.on ? hard * 0.07 : 0, ctx.currentTime, 0.6);
  }

  /** Quiet while nobody is looking at the page. */
  hush(quiet: boolean) { if (quiet) void this.ctx?.suspend(); else void this.ctx?.resume(); }
  close() { void this.ctx?.close(); }
}
