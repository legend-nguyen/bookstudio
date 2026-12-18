// Tết 'xuanve': a plucked zither-like voice on a G pentatonic (sol–la–do–re–mi) with the gentle slides of đàn tranh
// (some notes bend up into pitch, some get a vibrato-like nhấn), over a low drone and a soft frame-drum pulse.
// 72 bpm, 8th-note grid, 4-bar phrase; seamless because the scheduler just keeps stepping.
import { burst, genTrack, mtof, note, pick, themeMusic, wave } from '../../core/audio/synth';
import { MUSIC_MANIFEST } from '../music.manifest';

const SCALE = [67, 69, 72, 74, 76, 79, 81, 84]; // G A C D E G A C
const PHRASE = [0, 2, 3, 4, 3, 2, 1, 0, 3, 4, 5, 4, 3, 2, 3, 1]; // a slow pentatonic contour, varied per bar
const DRONE = [43, 50]; // G2 + D3

/** Plucked string: bright periodic wave through a closing lowpass; `bend` slides up into the note, `nhan` wobbles the tail. */
function pluck(ctx: BaseAudioContext, out: AudioNode, t: number, f: number, dur: number, gain: number, bend = 0, nhan = false) {
  const o = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), end = t + dur;
  o.setPeriodicWave(wave(ctx, [1, .55, .35, .22, .14, .09, .05]));
  if (bend) { o.frequency.setValueAtTime(f * 2 ** (-bend / 12), t); o.frequency.exponentialRampToValueAtTime(f, t + .16); } else o.frequency.setValueAtTime(f, t);
  if (nhan) { const lfo = ctx.createOscillator(), d = ctx.createGain(); lfo.frequency.value = 5.2; d.gain.setValueAtTime(0, t); d.gain.linearRampToValueAtTime(f * .012, t + dur * .5);
    lfo.connect(d).connect(o.frequency); lfo.start(t); lfo.stop(end + .02); lfo.onended = () => d.disconnect(); }
  lp.type = 'lowpass'; lp.Q.value = .8; lp.frequency.setValueAtTime(Math.min(9000, f * 9), t); lp.frequency.exponentialRampToValueAtTime(Math.max(300, f * 1.5), t + dur * .7);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .003); g.gain.exponentialRampToValueAtTime(1e-4, end);
  o.connect(lp).connect(g).connect(out); o.start(t); o.stop(end + .02); o.onended = () => { lp.disconnect(); g.disconnect(); };
}
/** Soft frame drum: a falling sine thump + a muffled skin noise. */
function drum(ctx: BaseAudioContext, out: AudioNode, buf: AudioBuffer, t: number, gain: number, low = true) {
  const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(low ? 110 : 180, t); o.frequency.exponentialRampToValueAtTime(low ? 55 : 120, t + .18);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .004); g.gain.exponentialRampToValueAtTime(1e-4, t + .35);
  o.connect(g).connect(out); o.start(t); o.stop(t + .4); o.onended = () => g.disconnect();
  burst(ctx, out, buf, t, .08, gain * .25, 'bandpass', low ? 400 : 900, 1.2);
}

const xuanve = () => genTrack({ reverb: .45, step: 60 / 72 / 2,
  play({ ctx, out, k, r, v }, t, n) {
    const s = n % 8, bar = Math.floor(n / 8) % 4;
    if (n % 32 === 0) DRONE.forEach(m => { if (v.take(t, 13.4)) note(ctx, out, { t, f: mtof(m), dur: 13.4, gain: .022, wave: 'triangle', attack: 2, lp: 500, pad: true }); });
    if (s === 0) drum(ctx, out, k.white, t, .12); else if (s === 4) drum(ctx, out, k.white, t, .06, false); else if (s === 6 && bar === 3) drum(ctx, out, k.white, t, .07);
    const deg = PHRASE[(bar * 4 + (s >> 1)) % PHRASE.length]! + (bar === 2 ? 1 : 0);
    if ((s % 2 === 0 || r() < .3) && v.take(t, 1.6)) { const m = s % 2 ? pick(r, SCALE.slice(2, 7)) : SCALE[Math.min(SCALE.length - 1, deg)]!;
      pluck(ctx, out, t, mtof(m), s === 0 ? 2.2 : 1.4, s % 2 ? .05 : .085, r() < .22 ? 2 : 0, s === 6 && r() < .5); }
    if (s === 0 && bar % 2 === 0 && v.take(t, 1.2)) pluck(ctx, out, t + .01, mtof(SCALE[deg]! - 12), 1.2, .045); // a low octave answer
  } });

export const music = themeMusic('tet', { xuanve }, MUSIC_MANIFEST.tet, 'thin'); // no CC0 Tết files yet: gen only
