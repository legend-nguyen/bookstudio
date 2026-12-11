// "Tình yêu" palette (Japandi, film-photo warm) + helpers reused from the wedding theme.
import type { Palette } from '../types';

export { merge, placed, satin, tex } from '../wedding/palette';
export const L = {
  oat: '#EDE6DA', linen: '#F7F3EC', terracotta: '#C98B6B', sage: '#A3B18A', oak: '#C8A27A', warmGrey: '#8C8279',
  ink: '#2E2A27', inkSoft: '#5E5650', night: '#2B3040', lamp: '#FFD9A0', white: '#FFFFFF', cloth: '#D8CBB8',
  /** oak deep enough for small text on linen */ oakDeep: '#8A6A48',
} as const;
export const P: Palette = {
  ink: L.ink, inkSoft: L.inkSoft, cream: L.linen, wood: L.oakDeep, red: L.terracotta, blue: L.night, yellow: L.oak,
  green: L.sage, purple: L.warmGrey, dots: [L.terracotta, L.sage, L.oak, L.warmGrey],
};
export const SWATCHES = [L.white, L.linen, L.oat, L.cloth, L.oak, L.oakDeep, L.terracotta, '#E7C3AE', '#9E6A50', L.sage, '#D5DCC6', '#6F7D5C',
  L.warmGrey, L.night, L.inkSoft, L.ink];
/** Hand-written note face (Google Fonts, Vietnamese subset). */
export const HAND = '"Patrick Hand", "Itim", cursive';
