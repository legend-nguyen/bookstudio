// THEME "Lễ cưới" — dusk garden ceremony: white stage and aisle, roses, candles, crystal curtain, script font.
import type { Theme } from '../types';
import arts from './arts';
import backgrounds from './backgrounds';
import { defaultDoc } from './defaultDoc';
import { buildEnvironment } from './environment';
import { P, SWATCHES, W } from './palette';
import stickers from './stickers';
import templates from './templates';
import { music } from './music';
import toys, { defaultToys, randomSpot } from './toys';

const wedding: Theme = {
  key: 'wedding', name: 'Lễ cưới', tagline: 'Lễ đường hoa, nến lung linh, rèm pha lê',
  preview: ['#FBF7F1', '#F2C4CE', '#C9A45C', '#8FA58A'],
  palette: P, swatches: SWATCHES,
  ui: { accent: '#C9A45C', accentInk: '#3A2E33', glass: 'rgba(251,247,241,.92)', ink: '#3A2E33', bg: '#5B4650',
    mailbox: { paper: 'linen', cardBg: '#fffcf6', cardBorder: '#C9A45C', accent: W.gold, nameFont: 'script', bodyFont: 'serif', decoration: 'goldBorder' } },
  camera: { overviewEl: 52, openEl: 70 },
  music, buildEnvironment, toys, defaultToys, randomSpot, backgrounds, arts, stickers, defaultDoc, templates,
  // the shared page templates and element defaults name playroom assets
  alias: {
    bg: { notebook: 'linen', sky: 'blush', 'sunny-hills': 'marble', night: 'gardenNight', meadow: 'petals', confetti: 'petals' },
    art: { meadow: 'floralCloud', coffee: 'champagne', orbit: 'rings', kiln: 'candleAisle', tide: 'petalsFall', glyph: 'spiralRibbons', sky: 'gardenDusk' },
    sticker: { star: 'sparkle', sun: 'rose', cloud: 'babysBreath', balloon: 'heart', kite: 'envelope', pinwheel: 'hydrangea', rainbow: 'laurel', flower: 'rose', squiggle: 'bow', arrow: 'dove' },
  },
};
export default wedding;
