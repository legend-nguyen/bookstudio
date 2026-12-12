// THEME "Thiên nhiên" — mossy clearing, a river with stones, pines, dappled morning light, camping toys.
import type { Theme } from '../types';
import arts from './arts';
import backgrounds from './backgrounds';
import { defaultDoc } from './defaultDoc';
import { buildEnvironment } from './environment';
import { P, SWATCHES } from './palette';
import stickers from './stickers';
import { music } from './music';
import toys, { defaultToys, randomSpot } from './toys';

const nature: Theme = {
  key: 'nature', name: 'Thiên nhiên', tagline: 'Rừng, sông, núi — gỗ rêu và nắng sớm',
  preview: ['#3f6b3a', '#8fbf6a', '#5aa6c8', '#d9c48f'],
  palette: P, swatches: SWATCHES,
  ui: { accent: '#8fbf6a', accentInk: '#1f2a1c', glass: 'rgba(248,246,236,.92)', ink: '#1f2a1c', bg: '#3f6b3a',
    mailbox: { paper: 'paper', cardBg: 'linear-gradient(160deg,#dcc296,#c9a874)', cardBorder: '#a98a58', accent: '#3f6b3a', nameFont: 'serif', bodyFont: 'body', decoration: 'leaf' } },
  // a little lower than playroom so the river and the far bank show at the top of the overview
  camera: { overviewEl: 52, openEl: 70 },
  music, buildEnvironment, toys, defaultToys, randomSpot, backgrounds, arts, stickers, defaultDoc,
  // the shared page templates and element defaults name playroom assets
  alias: {
    bg: { notebook: 'topo', sky: 'river', 'sunny-hills': 'ridge', night: 'night', meadow: 'forest', confetti: 'endpaper' },
    art: { meadow: 'pines', coffee: 'campfire', orbit: 'sunrise', kiln: 'leaves', tide: 'river', glyph: 'leaves', sky: 'birds' },
    sticker: { star: 'leaf', heart: 'acorn', sparkle: 'compass', balloon: 'pine', kite: 'feather', pinwheel: 'compass', rainbow: 'mountain', flower: 'mushroom', squiggle: 'footprint', arrow: 'footprint' },
  },
};
export default nature;
