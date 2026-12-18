// Winter 'winterbells': slow celesta-like FM bells over warm pads (I–vi–IV–V in D), soft and loopable at 66 bpm.
import { bed, genTrack, mtof, note, pick, themeMusic } from '../../core/audio/synth';
import { MUSIC_MANIFEST } from '../music.manifest';

const CH = [[62, 66, 69], [59, 62, 66], [55, 59, 62], [57, 61, 64]]; // D Bm G A
const SCALE = [74, 76, 78, 81, 83, 86]; // D major pentatonic, upper octave

/** Two-operator FM bell: a sine modulated at 3.5× (inharmonic shimmer) whose index decays faster than the tone. */
function bell(ctx: BaseAudioContext, out: AudioNode, t: number, f: number, dur: number, gain: number) {
  const car = ctx.createOscillator(), mod = ctx.createOscillator(), idx = ctx.createGain(), g = ctx.createGain(), end = t + dur;
  car.frequency.value = f; mod.frequency.value = f * 3.5;
  idx.gain.setValueAtTime(f * 1.6, t); idx.gain.exponentialRampToValueAtTime(f * .02, t + dur * .5);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + .004); g.gain.exponentialRampToValueAtTime(1e-4, end);
  mod.connect(idx).connect(car.frequency); car.connect(g).connect(out);
  car.start(t); mod.start(t); car.stop(end + .02); mod.stop(end + .02);
  car.onended = () => { g.disconnect(); idx.disconnect(); };
}

const winterbells = () => genTrack({ reverb: .6, step: 60 / 66 / 2,
  beds: ({ ctx, out, k }) => [bed(ctx, out, k.brown, 'lowpass', 500, .01, [.07, .004])], // faint fire-room warmth
  play({ ctx, out, r, v }, t, n) {
    const s = n % 8, ch = CH[Math.floor(n / 8) % 4]!;
    if (s === 0) ch.forEach((m, i) => { if (v.take(t, 4.4)) note(ctx, out, { t, f: mtof(m - 12), dur: 4.4, gain: .028, wave: 'triangle', detune: (i - 1) * 5, attack: .9, lp: 900, pad: true }); });
    if (s === 0 && v.take(t, 4.4)) note(ctx, out, { t, f: mtof(ch[0]! - 24), dur: 4.4, gain: .05, attack: .3, lp: 400, pad: true });
    if ((s === 0 || s === 3 || s === 5 || (s === 6 && r() < .4)) && r() < .8 && v.take(t, 2.8)) bell(ctx, out, t, mtof(s === 0 ? ch[0]! + 12 : pick(r, SCALE)), 2.8, .05);
    if (s === 7 && r() < .3 && v.take(t, 2)) bell(ctx, out, t + .12, mtof(pick(r, SCALE) + 12), 2, .022); // a high sparkle now and then
  } });

export const music = themeMusic('winter', { winterbells }, MUSIC_MANIFEST.winter, 'thick'); // no CC0 winter files yet: gen only
