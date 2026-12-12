// Building blocks of the generated music (plain Web Audio): seeded randomness, a look-ahead scheduler, a voice cap,
// noise buffers + a reverb impulse shared per AudioContext, tiny instruments, and the page-turn sounds.

import type { ThemeMusic, ThemeTrack } from '../../themes/types';

export type Rnd = () => number;
/** mulberry32 */
export const rng = (seed: number): Rnd => () => {
  seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
export const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);
export const pick = <T>(r: Rnd, a: readonly T[]): T => a[Math.floor(r() * a.length)]!;

/** Every `step` seconds that fall in the next 100 ms (checked every 25 ms) → onStep(time, n). Nothing while the context isn't running. */
export class Scheduler {
  private timer: ReturnType<typeof setInterval> | undefined; private next = 0; private n = 0;
  constructor(private ctx: Pick<BaseAudioContext, 'state' | 'currentTime'>, private step: number, private onStep: (t: number, n: number) => void) {}
  start(at: number) { this.next = at; this.timer ??= setInterval(() => this.tick(), 25); }
  tick() {
    const { ctx } = this; if (ctx.state !== 'running') return;
    if (this.next < ctx.currentTime) this.next = ctx.currentTime + .02; // throttled timer: skip what was missed, no burst of late notes
    while (this.next < ctx.currentTime + .1) { this.onStep(this.next, this.n++); this.next += this.step; }
  }
  stop() { clearInterval(this.timer); this.timer = undefined; }
}

/** At most 8 sounding notes per track: the 9th is skipped. */
export class Voices {
  private ends: number[] = [];
  take(t: number, dur: number) { this.ends = this.ends.filter(e => e > t); if (this.ends.length >= 8) return false; this.ends.push(t + dur); return true; }
}

export interface Kit { white: AudioBuffer; brown: AudioBuffer; impulse: AudioBuffer; waves: Map<string, PeriodicWave> }
const kits = new WeakMap<BaseAudioContext, Kit>();
/** Precomputed once per context, shared by every track. */
export function kit(ctx: BaseAudioContext): Kit {
  let k = kits.get(ctx); if (k) return k;
  const sr = ctx.sampleRate, r = rng(7);
  const buf = (sec: number, ch: number, fill: (d: Float32Array) => void) => { const b = ctx.createBuffer(ch, Math.floor(sr * sec), sr); for (let c = 0; c < ch; c++) fill(b.getChannelData(c)); return b; };
  k = {
    white: buf(2, 1, d => { for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; }),
    brown: buf(4, 1, d => {
      let v = 0; for (let i = 0; i < d.length; i++) { v = (v + .02 * (r() * 2 - 1)) / 1.02; d[i] = v * 3.5; }
      const drift = d[d.length - 1]! - d[0]!; for (let i = 0; i < d.length; i++) d[i]! -= drift * i / d.length; // ends meet: loops without a click
    }),
    impulse: buf(2.2, 2, d => { for (let i = 0; i < d.length; i++) d[i] = (r() * 2 - 1) * (1 - i / d.length) ** 3; }),
    waves: new Map(),
  };
  kits.set(ctx, k); return k;
}
/** Harmonic timbre (amplitudes of partials 1, 2, 3…), cached per context. */
export function wave(ctx: BaseAudioContext, amps: number[]): PeriodicWave {
  const m = kit(ctx).waves, key = amps.join();
  let w = m.get(key); if (!w) { const im = new Float32Array([0, ...amps]); m.set(key, w = ctx.createPeriodicWave(new Float32Array(im.length), im)); }
  return w;
}

export interface NoteOpts { t: number; f: number; dur: number; gain: number; wave?: OscillatorType | PeriodicWave; attack?: number; detune?: number; lp?: number; pad?: boolean }
/** One oscillator note: pluck = fast attack + exponential decay; pad = slow attack, hold, linear release. */
export function note(ctx: BaseAudioContext, out: AudioNode, o: NoteOpts) {
  const osc = ctx.createOscillator(), g = ctx.createGain(), a = o.attack ?? .005, end = o.t + o.dur;
  if (typeof o.wave === 'object') osc.setPeriodicWave(o.wave); else osc.type = o.wave ?? 'sine';
  osc.frequency.value = o.f; if (o.detune) osc.detune.value = o.detune;
  g.gain.setValueAtTime(0, o.t); g.gain.linearRampToValueAtTime(o.gain, o.t + a);
  if (o.pad) { g.gain.setValueAtTime(o.gain, Math.max(o.t + a, end - o.dur * .4)); g.gain.linearRampToValueAtTime(0, end); }
  else g.gain.exponentialRampToValueAtTime(1e-4, end);
  let last: AudioNode = g;
  if (o.lp) { const f = ctx.createBiquadFilter(); f.frequency.value = o.lp; g.connect(f); last = f; }
  osc.connect(g); last.connect(out); osc.start(o.t); osc.stop(end + .02);
  osc.onended = () => { g.disconnect(); last.disconnect(); };
}
/** Short filtered noise hit (brush, crackle, chirp breath). */
export function burst(ctx: BaseAudioContext, out: AudioNode, buf: AudioBuffer, t: number, dur: number, gain: number, type: BiquadFilterType, freq: number, q = 1) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = buf; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
  s.connect(f).connect(g).connect(out); s.start(t, Math.random() * (buf.duration - dur - .01), dur + .01);
  s.onended = () => g.disconnect();
}
/** Endless filtered noise (surf, stream, hiss); `lfo` [Hz, depth] slowly swells the level. Returns its (idempotent) stop. */
export function bed(ctx: BaseAudioContext, out: AudioNode, buf: AudioBuffer, type: BiquadFilterType, freq: number, gain: number, lfo?: [number, number], q = .7) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  s.buffer = buf; s.loop = true; f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain;
  s.connect(f).connect(g).connect(out); s.start(ctx.currentTime, Math.random() * buf.duration);
  let o: OscillatorNode | null = null;
  if (lfo) { o = ctx.createOscillator(); const d = ctx.createGain(); o.frequency.value = lfo[0]; d.gain.value = lfo[1]; o.connect(d).connect(g.gain); o.start(); }
  let done = false;
  return (at: number) => { if (done) return; done = true; s.stop(at); o?.stop(at); };
}

/* ---------- generated tracks ---------- */
export interface GenTrack {
  /** Send level into the shared reverb (0..1). */
  readonly reverb: number;
  start(ctx: BaseAudioContext, out: AudioNode, seed: number): void;
  stop(at: number): void;
  dispose(): void;
}
export interface Gen { ctx: BaseAudioContext; out: AudioNode; k: Kit; r: Rnd; v: Voices }
/** A track = optional endless beds + a step function called on the scheduler grid. */
export function genTrack(spec: { reverb: number; step: number; beds?(g: Gen): ((at: number) => void)[]; play(g: Gen, t: number, n: number): void }): GenTrack {
  let sched: Scheduler | null = null, stops: ((at: number) => void)[] = [], bus: GainNode | null = null;
  return {
    reverb: spec.reverb,
    start(ctx, out, seed) {
      bus = ctx.createGain(); bus.connect(out);
      const g: Gen = { ctx, out: bus, k: kit(ctx), r: rng(seed), v: new Voices() };
      stops = spec.beds?.(g) ?? [];
      sched = new Scheduler(ctx, spec.step, (t, n) => spec.play(g, t, n)); sched.start(ctx.currentTime + .05);
    },
    stop(at) { sched?.stop(); stops.forEach(s => s(at)); },
    dispose() { sched?.stop(); if (bus) { const t = bus.context.currentTime; stops.forEach(s => s(t)); bus.disconnect(); } bus = null; stops = []; },
  };
}

/* ---------- page turn ---------- */
/** A page turn rendered once: band-passed noise under a swish envelope with paper crinkle; 'thick' adds a low thump and a landing flap. */
export function paperBuffer(ctx: BaseAudioContext, style: 'thin' | 'thick'): AudioBuffer {
  const sr = ctx.sampleRate, thick = style === 'thick', len = Math.floor(sr * (thick ? .55 : .45)), b = ctx.createBuffer(1, len, sr), d = b.getChannelData(0), r = rng(thick ? 11 : 5);
  // band kept under ~3 kHz with a slow attack and light crinkle: a soft paper "fwip", not a hiss
  const [lo, hi] = thick ? [150, 2000] : [350, 3200], al = 1 - Math.exp(-2 * Math.PI * lo / sr), ah = 1 - Math.exp(-2 * Math.PI * hi / sr);
  let l = 0, h = 0, crinkle = 1;
  for (let i = 0; i < len; i++) {
    const x = i / len, n = r() * 2 - 1;
    l += al * (n - l); h += ah * ((n - l) - h); // high-pass at lo, then low-pass at hi
    if (i % Math.floor(sr * .012) === 0) crinkle = .8 + r() * .2;
    const swish = Math.sin(Math.PI * Math.min(1, x / .35) / 2) ** 2 * (1 - x) ** 2, flap = thick ? Math.exp(-(((x - .78) / .04) ** 2)) * .8 : 0;
    d[i] = h * 2.2 * (swish * crinkle + flap) + (thick ? Math.sin(2 * Math.PI * 85 * i / sr) * Math.exp(-i / (sr * .05)) * .35 : 0);
  }
  return b;
}

/** Sine whose pitch glides (exponentially) through `freqs` over `dur`: bird chirps, kick drums. */
export function sweep(ctx: BaseAudioContext, out: AudioNode, t: number, dur: number, gain: number, freqs: number[]) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(freqs[0]!, t); freqs.slice(1).forEach((f, i) => o.frequency.exponentialRampToValueAtTime(f, t + dur * (i + 1) / (freqs.length - 1)));
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .006); g.gain.exponentialRampToValueAtTime(1e-4, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + .01); o.onended = () => g.disconnect();
}

/** Theme.music from its generators and its CC0 files (music.manifest.ts): default playlist = files first, then the generated tracks. */
export const themeMusic = (key: string, gen: Record<string, () => GenTrack>, tracks: ThemeTrack[] = [], pageTurnStyle?: 'thin' | 'thick'): ThemeMusic =>
  ({ gen, tracks, pageTurnStyle, defaultPlaylist: [...tracks.map(t => `theme:${key}/${t.id}` as const), ...Object.keys(gen).map(g => `gen:${g}` as const)] });
