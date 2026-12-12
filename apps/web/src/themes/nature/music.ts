// Nature 'forest': a babbling stream (band-passed + brown noise) and sparse birds, each a phrase of quick sine chirps.
import { bed, genTrack, sweep, themeMusic } from '../../core/audio/synth';
import { MUSIC_MANIFEST } from '../music.manifest';

const forest = () => genTrack({ reverb: .3, step: .5,
  beds: ({ ctx, out, k }) => [bed(ctx, out, k.white, 'bandpass', 1400, .035, [.23, .01], .6), bed(ctx, out, k.brown, 'lowpass', 380, .12, [.13, .03])],
  play({ ctx, out, r, v }, t) {
    if (r() > .14) return;
    const f = 2200 + r() * 2200, count = 2 + Math.floor(r() * 5), gap = .07 + r() * .08, dir = r() < .5 ? 1 : -1, len = .05 + r() * .05;
    if (!v.take(t, count * gap + len)) return;
    for (let i = 0; i < count; i++) { const fi = f * (1 + dir * i * .04); sweep(ctx, out, t + i * gap, len, .03, [fi * .8, fi * 1.25, fi * .9]); }
  } });

export const music = themeMusic('nature', { forest }, MUSIC_MANIFEST.nature);
