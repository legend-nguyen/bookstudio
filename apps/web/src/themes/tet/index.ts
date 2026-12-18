// THEME "Tết" — the porch of a house on the first morning of the year: gạch tàu tiles, chiếu cói mat, tea table, five-fruit
// tray, bánh chưng, red couplets on the pillars, lanterns high at the sides. Variants (doc.scene.variant): 'mai' (yellow
// apricot blossom, the South) and 'dao' (pink peach blossom, the North) recolour the big tree, petals and petalsFall art.
import type { Theme } from '../types';
import arts from './arts';
import backgrounds from './backgrounds';
import { defaultDoc } from './defaultDoc';
import { buildEnvironment } from './environment';
import { music } from './music';
import { P, SWATCHES, TT, VARIANTS } from './palette';
import stickers from './stickers';
import templates from './templates';
import toys, { defaultToys, randomSpot } from './toys';

const tet: Theme = {
  key: 'tet', name: 'Tết', tagline: 'Xuân về trên hiên nhà',
  preview: [TT.red, TT.gold, TT.mai, TT.leaf],
  palette: P, swatches: SWATCHES,
  ui: { accent: TT.red, accentInk: TT.white, glass: 'rgba(255,244,224,.92)', ink: TT.ink, bg: '#3B1F1A', // white on #C62828 ≈ 8.3:1
    mailbox: { paper: 'paper', cardBg: TT.red, cardBorder: TT.gold, accent: TT.gold, nameFont: 'brush', bodyFont: 'hand', decoration: 'lixi' } },
  camera: { overviewEl: 52, openEl: 70 },
  variants: VARIANTS,
  music, buildEnvironment, toys, defaultToys, randomSpot, backgrounds, arts, stickers, defaultDoc, templates,
  // the shared page templates and element defaults name playroom assets
  alias: {
    bg: { notebook: 'paper', sky: 'springSky', 'sunny-hills': 'courtyard', night: 'redGold', meadow: 'endpaper', confetti: 'redPaper' },
    art: { meadow: 'courtyardMorning', coffee: 'banhChungPot', orbit: 'lanternsSway', kiln: 'luckyMoney', tide: 'petalsFall', glyph: 'paperFireworks', sky: 'petalsFall' },
    sticker: { star: 'wordPhuc', sparkle: 'maiFlower', sun: 'lantern', cloud: 'daoFlower', balloon: 'lantern', kite: 'lixi', pinwheel: 'maiFlower',
      rainbow: 'paperFirecracker', flower: 'maiFlower', squiggle: 'paperFirecracker', arrow: 'kumquat', heart: 'wordAn' },
  },
};
export default tet;
