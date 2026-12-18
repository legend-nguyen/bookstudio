// "Giáng sinh & Mùa đông" palette + helpers reused from the wedding/love themes (index.ts would be a circular import).
import type { Palette } from '../types';

export { merge, placed, tex } from '../wedding/palette';
export { SCRIPT } from '../wedding/palette';
export { HAND } from '../love/palette';
export const WN = {
  pine: '#2F5D50', berry: '#B23A3A', snow: '#F7F7F2', gold: '#D4A64A', wood: '#7A4E2D', cream: '#F3E9DC',
  ink: '#2A2522', inkSoft: '#5A4E47', night: '#1E2A3A', fire: '#FFB25A', white: '#FFFFFF', plum: '#6E5A73',
  /** gold deep enough for small text on cream */ goldDeep: '#8A6420',
} as const;
export const P: Palette = {
  ink: WN.ink, inkSoft: WN.inkSoft, cream: WN.cream, wood: WN.wood, red: WN.berry, blue: WN.night, yellow: WN.gold,
  green: WN.pine, purple: WN.plum, dots: [WN.berry, WN.pine, WN.gold, WN.cream],
};
export const SWATCHES = [WN.white, WN.snow, WN.cream, '#E6D3B8', WN.gold, WN.goldDeep, WN.berry, '#7E2626', '#E7A8A0', WN.pine, '#1F3F36', '#8FB0A3',
  WN.wood, WN.night, WN.inkSoft, WN.ink];
