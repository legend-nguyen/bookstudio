// Wedding 'piano': slow rolled I–V–vi–IV chords in F with a sparse melody, piano-like partials and gentle reverb.
import { genTrack, mtof, note, pick, themeMusic, wave } from '../../core/audio/synth';
import { MUSIC_MANIFEST } from '../music.manifest';

const CH = [[53, 57, 60], [48, 52, 55], [50, 53, 57], [46, 50, 53]]; // F C Dm Bb
const PIANO = [1, .5, .28, .16, .09, .05];

const piano = () => genTrack({ reverb: .5, step: .5, play({ ctx, out, r, v }, t, n) {
  const ch = CH[Math.floor(n / 8) % 4]!, s = n % 8, pw = wave(ctx, PIANO);
  if (s === 0) {
    if (v.take(t, 4)) note(ctx, out, { t, f: mtof(ch[0]! - 12), dur: 4, gain: .07, wave: pw, lp: 1400 });
    ch.forEach((m, i) => { if (v.take(t, 3.5)) note(ctx, out, { t: t + i * .045, f: mtof(m + 12), dur: 3.5, gain: .04, wave: pw, lp: 2200 }); });
  } else if ((s === 3 || s === 4 || s === 6) && r() < .55 && v.take(t, 2.5)) note(ctx, out, { t, f: mtof(pick(r, ch) + 24 + (r() < .3 ? 2 : 0)), dur: 2.5, gain: .06, wave: pw, lp: 3000 });
} });

export const music = themeMusic('wedding', { piano }, MUSIC_MANIFEST.wedding, 'thick');
