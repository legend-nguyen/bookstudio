// THEME "Tình yêu" — Japandi living room at golden hour, rainy glass door to a dusk balcony, oak console, jute rug, a curled tabby.
// No hearts or roses on purpose: the only heart in the app is the like button.
import type { Theme } from '../types';
import arts from './arts';
import backgrounds from './backgrounds';
import { defaultDoc } from './defaultDoc';
import { buildEnvironment } from './environment';
import { L, P, SWATCHES } from './palette';
import stickers from './stickers';
import templates from './templates';
import { music } from './music';
import toys, { defaultToys, randomSpot } from './toys';

const love: Theme = {
  key: 'love', name: 'Tình yêu', tagline: 'Góc nhà chung của hai người',
  preview: [L.oat, L.terracotta, L.sage, L.oak],
  palette: P, swatches: SWATCHES,
  ui: { accent: L.terracotta, accentInk: L.ink, glass: 'rgba(247,243,236,.92)', ink: L.ink, bg: '#5E5650',
    mailbox: { paper: 'linen', cardBg: 'repeating-linear-gradient(#fffdf8 0 25px,#e7dccb 25px 26px)', cardBorder: '#e7dccb', accent: L.terracotta, nameFont: 'hand', bodyFont: 'hand', decoration: 'washi' } },
  camera: { overviewEl: 52, openEl: 70 },
  music, buildEnvironment, toys, defaultToys, randomSpot, backgrounds, arts, stickers, defaultDoc, templates,
  // the shared page templates and element defaults name playroom assets
  alias: {
    bg: { notebook: 'grid', sky: 'dusk', 'sunny-hills': 'linen', night: 'nightWindow', meadow: 'endpaper', confetti: 'paper' },
    art: { meadow: 'curtainBreeze', coffee: 'coffeeSteam', orbit: 'vinyl', kiln: 'filmRoll', tide: 'rainWindow', glyph: 'handsLine', sky: 'songCover' },
    sticker: { star: 'doodleStar', sparkle: 'doodleStar', sun: 'coffeeCup', cloud: 'paperPlane', balloon: 'musicNote', kite: 'paperPlane', pinwheel: 'smallPlant',
      rainbow: 'washiTape', flower: 'smallPlant', squiggle: 'handArrow', arrow: 'handArrow', heart: 'musicNote' },
  },
};
export default love;
