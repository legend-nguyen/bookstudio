// THEME "Giáng sinh & Mùa đông" — log-cabin living room on a snowy night: big window onto falling snow, stone fireplace,
// knitted rug. Variants (doc.scene.variant): 'christmas' (tree, gifts, stockings, garland) and 'winter' (armchair, books, candles).
import type { Theme } from '../types';
import arts from './arts';
import backgrounds from './backgrounds';
import { defaultDoc } from './defaultDoc';
import { buildEnvironment, VARIANTS } from './environment';
import { music } from './music';
import { P, SWATCHES, WN } from './palette';
import stickers from './stickers';
import templates from './templates';
import toys, { defaultToys, randomSpot } from './toys';

const winter: Theme = {
  key: 'winter', name: 'Giáng sinh & Mùa đông', tagline: 'Đêm tuyết bên lò sưởi',
  preview: [WN.pine, WN.berry, WN.gold, WN.cream],
  palette: P, swatches: SWATCHES,
  ui: { accent: WN.berry, accentInk: WN.white, glass: 'rgba(247,247,242,.92)', ink: WN.ink, bg: '#3A2E2A',
    mailbox: { paper: 'paper', cardBg: WN.cream, cardBorder: WN.berry, accent: WN.berry, nameFont: 'script', bodyFont: 'hand', decoration: 'holly' } },
  camera: { overviewEl: 52, openEl: 70 },
  variants: VARIANTS,
  music, buildEnvironment, toys, defaultToys, randomSpot, backgrounds, arts, stickers, defaultDoc, templates,
  // the shared page templates and element defaults name playroom assets
  alias: {
    bg: { notebook: 'kraftWrap', sky: 'snowNight', 'sunny-hills': 'paper', night: 'starryWinter', meadow: 'endpaper', confetti: 'paper' },
    art: { meadow: 'snowWindow', coffee: 'fireplace', orbit: 'snowGlobe', kiln: 'giftUnwrap', tide: 'aurora', glyph: 'treeLights', sky: 'sledMoon' },
    sticker: { star: 'star', sparkle: 'snowflake', sun: 'ornament', cloud: 'snowflake', balloon: 'ornament', kite: 'gift', pinwheel: 'snowflake',
      rainbow: 'candyCane', flower: 'holly', squiggle: 'pineSprig', arrow: 'pineSprig', heart: 'mitten' },
  },
};
export default winter;
