// THEME "Du lịch biển" — sand, shallow turquoise water, gulls, beach toys.
import type { Theme } from '../types';
import arts from './arts';
import backgrounds from './backgrounds';
import { defaultDoc } from './defaultDoc';
import { buildEnvironment } from './environment';
import { P, SWATCHES } from './palette';
import stickers from './stickers';
import { music } from './music';
import toys, { defaultToys, randomSpot } from './toys';

const sea: Theme = {
  key: 'sea', name: 'Du lịch biển', tagline: 'Bãi cát, sóng vỗ, vỏ sò, phao bơi',
  preview: ['#f3dcae', '#29b6d8', '#ff7a59', '#ffffff'],
  palette: P, swatches: SWATCHES,
  ui: { accent: '#ff7a59', accentInk: '#ffffff', glass: 'rgba(255,250,240,.92)', ink: '#12384a', bg: '#0f6f8f',
    mailbox: { paper: 'sand', cardBg: '#fffdf6', cardBorder: '#d9c9a3', accent: '#ff7a59', nameFont: 'serif', bodyFont: 'hand', decoration: 'stamp' } },
  camera: { overviewEl: 56, openEl: 70 },
  music, buildEnvironment, toys, defaultToys, randomSpot, backgrounds, arts, stickers, defaultDoc,
  // the shared page templates and element defaults name playroom assets
  alias: {
    bg: { notebook: 'postcard', sky: 'horizon', 'sunny-hills': 'sand', night: 'sunset', meadow: 'sand', confetti: 'route' },
    art: { meadow: 'palm', coffee: 'sunset', orbit: 'lighthouse', kiln: 'crab', tide: 'waves', glyph: 'boat', sky: 'boat' },
    sticker: { star: 'starfish', heart: 'shell', sparkle: 'compass', cloud: 'gull', balloon: 'anchor', kite: 'ticket', pinwheel: 'compass', rainbow: 'wave', flower: 'starfish', squiggle: 'wave', arrow: 'fish' },
  },
};
export default sea;
