// Sea 'waves': brown-noise surf swelling every ~11 s, foam hiss, and a slow plucked arpeggio over a low drone.
import { bed, genTrack, mtof, note, themeMusic } from '../../core/audio/synth';
import { MUSIC_MANIFEST } from '../music.manifest';

const CH = [[62, 66, 69, 73], [59, 62, 66, 69], [55, 59, 62, 66], [57, 61, 64, 67]]; // Dmaj7 Bm7 Gmaj7 A7
const PAT = [0, 1, 2, 3, 2, 1, 2, 3];

const waves = () => genTrack({ reverb: .5, step: .4,
  beds: ({ ctx, out, k }) => [bed(ctx, out, k.brown, 'lowpass', 500, .22, [.09, .16]), bed(ctx, out, k.white, 'bandpass', 2200, .025, [.09, .02], .4)],
  play({ ctx, out, r, v }, t, n) {
    const ch = CH[Math.floor(n / 16) % 4]!, s = n % 8;
    if (n % 16 === 0 && v.take(t, 6.4)) note(ctx, out, { t, f: mtof(ch[0]! - 24), dur: 6.4, gain: .05, attack: 1.5, pad: true });
    if (r() < .78 && v.take(t, 2.4)) note(ctx, out, { t: t + r() * .03, f: mtof(ch[PAT[s]!]! + (n % 32 >= 16 && s > 4 ? 12 : 0)), dur: 2.4, gain: .07, wave: 'triangle', lp: 1800 });
  } });

export const music = themeMusic('sea', { waves }, MUSIC_MANIFEST.sea);
