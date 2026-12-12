// Love 'lofi': warm detuned maj7/m7 chords at 72 bpm with swing, soft kick and brush, sparse keys, vinyl hiss and crackle.
import { bed, burst, genTrack, mtof, note, pick, sweep, themeMusic, wave } from '../../core/audio/synth';
import { MUSIC_MANIFEST } from '../music.manifest';

const CH = [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]]; // Fmaj7 Em7 Dm7 Cmaj7

const lofi = () => genTrack({ reverb: .25, step: 60 / 72 / 2,
  beds: ({ ctx, out, k }) => [bed(ctx, out, k.white, 'highpass', 4000, .006)],
  play({ ctx, out, k, r, v }, t, n) {
    const s = n % 8, ch = CH[Math.floor(n / 8) % 4]!, tt = t + (s % 2 ? .06 : 0); // swung off-beats
    if (s === 0) [ch[0]!, ch[1]!, ch[3]!].forEach((m, i) => { if (v.take(t, 3.2)) note(ctx, out, { t: t + i * .02, f: mtof(m), dur: 3.2, gain: .05, wave: 'triangle', detune: (i - 1) * 6, attack: .04, lp: 1100 }); });
    if ((s === 0 || (s === 5 && r() < .6)) && v.take(tt, .35)) sweep(ctx, out, tt, .35, .32, [110, 42]);
    if ((s === 2 || s === 6) && v.take(tt, .16)) burst(ctx, out, k.white, tt, .16, .05, 'bandpass', 2500, .8);
    if ((s === 3 || s === 7) && r() < .35 && v.take(tt, 1.6)) note(ctx, out, { t: tt, f: mtof(pick(r, ch) + 12), dur: 1.6, gain: .045, wave: wave(ctx, [1, .2, .1]) });
    if (r() < .5) burst(ctx, out, k.white, t + r() * .4, .004, .04 + r() * .06, 'highpass', 2000); // crackle: too short to count as a voice
  } });

export const music = themeMusic('love', { lofi }, MUSIC_MANIFEST.love, 'thick');
