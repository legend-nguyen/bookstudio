// Music + page-turn sounds (phase 14a), plain Web Audio, owned by the Engine. Nothing is created or downloaded before a
// user gesture calls unlock(); file tracks stream through <audio> (never decoded whole), generated ones are scheduled live.
// Graph: deck gain (A/B, for crossfades) → music bus → duck → master → destination; deck → send → shared reverb → music bus; sfx bus → master;
// voice note (phase 20a, decoded whole: clips are ≤ 2 MB) → voice gain → sfx bus, while it plays the duck gain holds the music at 20 %.
import { clamp, isUpload, nextIndex, resolveTrack, type MusicSettings, type Page, type TrackRef, type TrackSource, type VoiceElement } from '@bs/shared';
import { kit, paperBuffer, type GenTrack } from './synth';
import { learnTrack, trackInfo } from './tracks';

export interface AudioState { playing: boolean; ref: TrackRef | null; title: string; artist: string; generated: boolean; muted: boolean; volume: number }
export interface AudioHost { music(): MusicSettings; pages(): [Page | undefined, Page | undefined]; viewing(): boolean; trackSource(ref: TrackRef): Promise<TrackSource | null>; saveGain(ref: TrackRef, db: number): void }
interface Deck { gain: GainNode; send: GainNode; el: HTMLAudioElement | null; src: MediaElementAudioSourceNode | null; gen: GenTrack | null; ref: TrackRef | null; live: boolean; tok: number; db: number; need: boolean; release?: () => void }

const PREFS = 'bs:audio', FADE = .8, XFADE = 1.2;
const dbToGain = (db: number) => 10 ** (db / 20);
export const DUCK = .2, DUCK_S = .3;
/** Music under a voice note: a straight 300 ms ramp from wherever the gain is now. */
export function duckTo(p: Pick<AudioParam, 'value' | 'cancelScheduledValues' | 'setValueAtTime' | 'linearRampToValueAtTime'>, to: number, now: number) {
  p.cancelScheduledValues(now); p.setValueAtTime(p.value, now); p.linearRampToValueAtTime(to, now + DUCK_S);
}
interface Voice { id: string; src: string; buf: AudioBuffer | null; node: AudioBufferSourceNode | null; from: number; len: number; t0: number; at: number; tok: number }

export class AudioManager {
  private ctx: AudioContext | null = null; private master!: GainNode; private bus!: GainNode; private sfx!: GainNode;
  private decks: Deck[] = []; private cur = 0;
  /** Someone asked for music (▶, or the cover opened with startOnOpen). */
  private want = false; private opened = false; private dead = false;
  /** Editor's "Nghe thử": plays even in edit mode. */
  private preview: TrackRef | null = null;
  private idx = 0; private fails = 0; private emitT: ReturnType<typeof setTimeout> | undefined;
  private duck!: GainNode; private voiceOut!: GainNode; private voice: Voice | null = null; private voiceBufs = new Map<string, Promise<AudioBuffer | null>>(); private voiceTok = 0;
  private paper = new Map<string, AudioBuffer>(); private sample: Promise<AudioBuffer | null> | undefined; private measured = new Map<string, number>();
  /** Visitor's own settings, per device, never in the doc. */
  readonly prefs = { muted: false, volume: 1 };

  constructor(private host: AudioHost, private onState: (s: AudioState) => void) {
    try {
      const p: unknown = JSON.parse(localStorage.getItem(PREFS) ?? '{}');
      if (p && typeof p === 'object') { const o = p as Record<string, unknown>; this.prefs.muted = o.muted === true; if (typeof o.volume === 'number') this.prefs.volume = clamp(o.volume, 0, 1); }
    } catch { /* storage off or garbage: defaults */ }
  }

  /** Create the context — only ever from a user gesture (autoplay rules). */
  unlock(): AudioContext | null {
    if (this.dead) return null;
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) void this.ctx.resume(); return this.ctx; }
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!C) return null;
    try { (navigator as unknown as { audioSession: { type: string } }).audioSession.type = 'playback'; } catch { /* not Safari 17+: iOS mute switch may silence us */ }
    const ctx = this.ctx = new C({ latencyHint: 'playback' });
    this.master = ctx.createGain(); this.master.connect(ctx.destination);
    this.duck = ctx.createGain(); this.duck.connect(this.master); this.sfx = ctx.createGain(); this.sfx.connect(this.master);
    this.bus = ctx.createGain(); this.bus.connect(this.duck); this.voiceOut = ctx.createGain(); this.voiceOut.connect(this.sfx);
    const verb = ctx.createConvolver(); verb.buffer = kit(ctx).impulse; verb.connect(this.bus);
    this.decks = [0, 1].map(() => {
      const gain = ctx.createGain(), send = ctx.createGain(); gain.gain.value = 0; send.gain.value = 0;
      gain.connect(this.bus); gain.connect(send).connect(verb);
      return { gain, send, el: null, src: null, gen: null, ref: null, live: false, tok: 0, db: 0, need: false };
    });
    ctx.onstatechange = () => this.emitSoon(); void this.loadSample(ctx); // usually ready before the first turn
    document.addEventListener('visibilitychange', this.onVis);
    return ctx;
  }

  get isPlaying() { return !!this.decks[this.cur]?.live && this.ctx?.state === 'running'; }

  /** What should sound now: preview > page's own music > playlist item; null = silence. */
  private target(): TrackRef | null {
    if (this.preview) return this.preview;
    const m = this.host.music();
    return this.want && m.enabled && !this.prefs.muted && this.host.viewing() ? this.upcoming() : null;
  }
  private upcoming() {
    const m = this.host.music(), n = m.playlist.length, [l, r] = this.host.pages();
    return resolveTrack(l, r, n ? m.playlist[this.idx % n] : undefined);
  }

  /** Re-evaluate after anything changed (spread, doc, mode, prefs). Same track → it just keeps playing. */
  sync() {
    const ctx = this.ctx; if (!ctx) return this.emitSoon();
    const m = this.host.music();
    this.bus.gain.setTargetAtTime(clamp(m.volume, 0, 1) * this.prefs.volume, ctx.currentTime, .05);
    const t = this.target(), a = this.decks[this.cur]!;
    if (!(a.live && a.ref === t)) {
      const dur = a.live && t ? XFADE : FADE;
      if (a.live) this.release(a, dur);
      if (t) {
        // a paused file deck of the same track resumes where it was; otherwise the other deck takes the new track
        let i = this.decks.findIndex(d => !d.live && d.ref === t && d.el); if (i < 0) i = a.live || a.ref ? 1 - this.cur : this.cur;
        this.cur = i; this.load(this.decks[i]!, t, dur);
      }
    }
    this.emitSoon();
  }

  private load(d: Deck, ref: TrackRef, dur: number) {
    const ctx = this.ctx!, info = trackInfo(ref); d.tok++;
    if (!info) return; // unknown ref: stay silent
    if (d.ref !== ref || (!d.el && !d.gen)) {
      this.clear(d); d.ref = ref;
      if (info.kind === 'gen') { d.gen = info.make(); d.gen.start(ctx, d.gain, Math.floor(Math.random() * 2 ** 31)); d.send.gain.value = d.gen.reverb; d.db = 0; d.need = false; }
      else if (info.kind === 'file') { const el = d.el ?? this.element(d); el.src = info.file.src; d.send.gain.value = 0; d.need = info.file.gainDb === undefined; d.db = info.file.gainDb ?? this.measured.get(ref) ?? 0; }
      else { const el = d.el ?? this.element(d); d.send.gain.value = 0; d.need = false; d.db = info.user?.gainDb ?? this.measured.get(ref) ?? 0; void this.fetch(d, el, ref); }
    }
    if (d.need && !this.measured.has(ref)) this.measure(d, ref); // (re)starts after a pause
    if (d.el) d.el.play().catch(() => { /* aborted by a quick pause / interrupted: the next sync retries */ });
    d.live = true; this.fade(d.gain.gain, dbToGain(d.db), dur);
  }
  /** An upload's URL comes from the store (presigned GET / object URL), after load() has already started the fade. */
  private async fetch(d: Deck, el: HTMLAudioElement, ref: TrackRef) {
    const s = await this.host.trackSource(ref).catch(() => null);
    if (d.ref !== ref || this.dead || el.getAttribute('src')) { s?.release?.(); return; } // moved on meanwhile
    if (!s) { this.failed(d); return; } // deleted, not shared, or offline
    learnTrack(ref, s); d.release = s.release; el.src = s.url; d.need = s.gainDb === null;
    if (s.gainDb !== null && s.gainDb !== d.db) { d.db = s.gainDb; if (d.live) this.fade(d.gain.gain, dbToGain(d.db), .3); }
    if (d.live) { if (d.need && !this.measured.has(ref)) this.measure(d, ref); el.play().catch(() => {}); }
    this.emitSoon();
  }
  private failed(d: Deck) {
    const cur = d === this.decks[this.cur] && d.live; d.live = false; d.ref = null;
    if (cur) { if (++this.fails < 3) this.skip(1); else this.emitSoon(); }
  }
  private element(d: Deck) {
    const el = d.el = new Audio(); el.preload = 'none'; el.crossOrigin = 'anonymous';
    el.onended = () => { if (d === this.decks[this.cur] && d.live) this.ended(el); };
    el.onplaying = () => { this.fails = 0; this.emitSoon(); };
    el.onerror = () => { if (d === this.decks[this.cur] && d.live) this.failed(d); };
    d.src = this.ctx!.createMediaElementSource(el); d.src.connect(d.gain);
    return el;
  }
  private clear(d: Deck) {
    d.gen?.dispose(); d.gen = null; d.ref = null;
    if (d.el) { d.el.pause(); d.el.removeAttribute('src'); d.el.load(); }
    d.release?.(); d.release = undefined;
  }
  /** Fade out, then stop for real (unless the deck was reused meanwhile). Files keep their position for a resume. */
  private release(d: Deck, dur: number) {
    d.live = false; const tok = ++d.tok; this.fade(d.gain.gain, 0, dur);
    setTimeout(() => { if (d.tok !== tok || this.dead) return; if (d.gen) this.clear(d); else d.el?.pause(); }, dur * 1000 + 60);
  }
  /** Equal-power when one end is silent (no dip in a crossfade, no bump in a fade), linear otherwise. */
  private fade(p: AudioParam, to: number, dur: number) {
    const t = this.ctx!.currentTime, v0 = p.value; p.cancelScheduledValues(t); p.setValueAtTime(v0, t);
    if (v0 && to) { p.linearRampToValueAtTime(to, t + dur); return; }
    for (let i = 1; i <= 8; i++) { const x = i / 8; p.linearRampToValueAtTime(v0 * Math.cos(x * Math.PI / 2) + to * Math.sin(x * Math.PI / 2), t + dur * x); }
  }
  /** Loudness of a file without a stored gain: RMS over its first 20 s → gain toward ≈ −16 LUFS (±9 dB), kept in memory
   *  (and, for an upload, saved with the track once). */
  private measure(d: Deck, ref: TrackRef) {
    const a = this.ctx!.createAnalyser(), buf = new Float32Array(a.fftSize), tok = d.tok; let sum = 0, k = 0;
    d.src!.connect(a);
    const iv = setInterval(() => {
      const gone = d.tok !== tok || this.dead; // paused / reused before 20 s: load() measures again on resume
      if (!gone && (d.el?.paused ?? true)) return;
      if (!gone) { a.getFloatTimeDomainData(buf); let s = 0; for (const x of buf) s += x * x; sum += s / buf.length; if (++k < 80) return; }
      clearInterval(iv); d.src?.disconnect(a); if (gone) return;
      const db = clamp(-19 - 10 * Math.log10(sum / k + 1e-12), -9, 9); this.measured.set(ref, db); d.db = db;
      if (isUpload(ref)) this.host.saveGain(ref, db);
      if (d.live) d.gain.gain.setTargetAtTime(dbToGain(db), this.ctx!.currentTime, .5);
    }, 250);
  }

  private ended(el: HTMLAudioElement) {
    const m = this.host.music(), n = m.playlist.length, before = this.target();
    if (m.mode !== 'one' && !this.preview && n) this.idx = nextIndex(m.mode, this.idx % n, n);
    if (this.target() === before) { el.currentTime = 0; el.play().catch(() => {}); } else this.sync();
  }

  /* ---------- controls (call from user gestures) ---------- */
  setPlaying(on: boolean) {
    this.want = on;
    if (on) { if (this.prefs.muted) { this.prefs.muted = false; this.savePrefs(); } this.unlock(); }
    this.sync();
  }
  skip(step: 1 | -1) {
    const m = this.host.music(), n = m.playlist.length; if (!n) return;
    this.idx = nextIndex(m.mode === 'shuffle' ? 'shuffle' : 'loop', this.idx % n, n, step); this.setPlaying(true);
  }
  setMuted(v: boolean) { this.prefs.muted = v; this.savePrefs(); if (!v) this.unlock(); this.sync(); }
  setVolume(v: number) { this.prefs.volume = clamp(v, 0, 1); this.savePrefs(); this.sync(); }
  setPreview(ref: TrackRef | null) { this.preview = ref; if (ref) this.unlock(); this.sync(); }
  get previewing() { return this.preview; }
  /** The cover opened in view mode: the one auto-start of the visit. */
  openCover() {
    if (this.opened) return; this.opened = true;
    const m = this.host.music(); if (!m.enabled || !m.startOnOpen || this.prefs.muted) return;
    this.want = true; this.unlock(); this.sync();
  }
  /** `n` leaves turned (staggered like Book.goTo); the cover board sounds thick. `force` = editor's "Nghe thử". */
  turn(n: number, cover = false, force = false) {
    const p = this.host.music().pageTurn; if (!n || (!force && (!p.enabled || this.prefs.muted))) return;
    const ctx = this.unlock(); if (!ctx) return;
    // the first turn waits for the recorded sample instead of playing the synth meanwhile
    void this.loadSample(ctx).then(file => {
      const style = cover ? 'thick' : p.style, buf = file ?? this.paper.get(style) ?? paperBuffer(ctx, style); if (!file) this.paper.set(style, buf);
      for (let k = 0; k < Math.min(n, 6); k++) {
        const s = ctx.createBufferSource(), g = ctx.createGain();
        s.buffer = buf; s.playbackRate.value = (file && style === 'thick' ? .82 : 1) * (.95 + Math.random() * .1); // thick = cover board: deeper
        g.gain.value = clamp(p.volume, 0, 1) * (.85 + Math.random() * .3);
        s.connect(g).connect(this.sfx); s.start(ctx.currentTime + .02 + k * .13); s.onended = () => g.disconnect();
      }
    });
  }
  /** public/sfx/page-turn.mp3, fetched once per context; null (→ synth) if it's missing or won't decode. */
  private loadSample(ctx: AudioContext) {
    return this.sample ??= fetch('/sfx/page-turn.mp3').then(r => r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))).then(a => ctx.decodeAudioData(a)).catch(() => null);
  }

  /* ---------- voice notes (phase 20a) ---------- */
  /** Click on a voice element: play it from the start (stopping another), or pause / resume the same one. */
  toggleVoice(el: VoiceElement) {
    const v = this.voice;
    if (v?.id === el.id && v.src === el.src) { if (v.node) this.pauseVoice(); else if (v.buf) void this.startVoice(v); return; } // still loading: ignore
    this.stopVoice();
    const from = (el.startMs ?? 0) / 1000, to = el.endMs ? el.endMs / 1000 : Infinity;
    void this.startVoice(this.voice = { id: el.id, src: el.src, buf: null, node: null, from, len: to - from, t0: 0, at: 0, tok: ++this.voiceTok });
  }
  /** A clip playing with sound (the video lightbox) holds the music down like a voice note. */
  duckFor(on: boolean) { if (on) this.stopVoice(); if (this.ctx) duckTo(this.duck.gain, on ? DUCK : 1, this.ctx.currentTime); }
  stopVoice() { const v = this.voice; if (!v) return; this.voice = null; v.tok = -1; this.halt(v); this.unduck(); }
  /** The note playing (or loading) and how far it is, 0–1; null when none. Polled by the Engine's frame loop. */
  voiceProgress(): { id: string; p: number; playing: boolean } | null {
    const v = this.voice; if (!v) return null;
    const at = v.node && this.ctx ? this.ctx.currentTime - v.t0 : v.at;
    return { id: v.id, p: v.buf && v.len > 0 ? clamp(at / v.len, 0, 1) : 0, playing: !!v.node || !v.buf };
  }
  /** A note is playing or about to (the slideshow waits for it). */
  get voiceBusy() { return !!this.voice && (!!this.voice.node || !this.voice.buf); }
  private async startVoice(v: Voice) {
    const ctx = this.unlock(); if (!ctx) { this.voice = null; return; }
    if (!v.buf) {
      const buf = await this.decodeVoice(ctx, v.src);
      if (v.tok !== this.voiceTok || this.dead) return; // another note / stopped meanwhile
      if (!buf) { this.voice = null; return; }
      v.buf = buf; v.len = Math.min(v.len, buf.duration - v.from);
    }
    if (v.at >= v.len - .05) v.at = 0; // ended: play again from the start
    const n = v.node = ctx.createBufferSource(); n.buffer = v.buf; n.connect(this.voiceOut);
    this.voiceOut.gain.value = this.prefs.volume; v.t0 = ctx.currentTime - v.at;
    n.onended = () => { if (v.node === n) { v.node = null; v.at = v.len; if (this.voice === v) { this.voice = null; this.unduck(); } } };
    n.start(0, v.from + v.at, v.len - v.at);
    duckTo(this.duck.gain, DUCK, ctx.currentTime);
  }
  private pauseVoice() { const v = this.voice!; v.at = this.ctx!.currentTime - v.t0; this.halt(v); this.unduck(); }
  private halt(v: Voice) { const n = v.node; v.node = null; if (n) { n.onended = null; try { n.stop(); } catch { /* not started yet */ } n.disconnect(); } }
  private unduck() { if (this.ctx) duckTo(this.duck.gain, 1, this.ctx.currentTime); }
  // shortcut: a clip the browser cannot decode (e.g. webm/opus on an old iPhone) just stays silent; transcode on upload if that shows up
  private decodeVoice(ctx: AudioContext, ref: string) {
    let p = this.voiceBufs.get(ref);
    if (!p) {
      p = this.host.trackSource(ref as TrackRef).then(async s => {
        if (!s) return null;
        try { return await ctx.decodeAudioData(await (await fetch(s.url)).arrayBuffer()); } finally { s.release?.(); }
      }).catch(() => null);
      this.voiceBufs.set(ref, p); void p.then(b => { if (!b) this.voiceBufs.delete(ref); }); // a failed fetch may work next click
    }
    return p;
  }

  private savePrefs() { try { localStorage.setItem(PREFS, JSON.stringify(this.prefs)); } catch { /* storage off: this visit only */ } }
  private onVis = () => {
    const c = this.ctx; if (!c || c.state === 'closed') return;
    if (document.hidden) { void c.suspend(); this.decks.forEach(d => d.el?.pause()); }
    else { void c.resume(); this.decks.forEach(d => { if (d.live) d.el?.play().catch(() => {}); }); }
  };
  state(): AudioState {
    const d = this.decks[this.cur], ref = d?.live ? d.ref : this.upcoming(), info = ref ? trackInfo(ref) : null;
    return { playing: this.isPlaying, ref, title: info?.title ?? '', artist: info?.artist ?? '', generated: info?.kind === 'gen', muted: this.prefs.muted, volume: this.prefs.volume };
  }
  private emitSoon() {
    if (this.emitT !== undefined || this.dead) return;
    this.emitT = setTimeout(() => { this.emitT = undefined; if (!this.dead) this.onState(this.state()); }, 100);
  }

  dispose() {
    if (this.dead) return; this.dead = true;
    clearTimeout(this.emitT); document.removeEventListener('visibilitychange', this.onVis);
    this.stopVoice(); this.decks.forEach(d => this.clear(d)); void this.ctx?.close(); this.ctx = null;
  }
}
