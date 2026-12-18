// "Tết" palette, porch layout and the variant state shared by environment, toys and arts (index.ts would be a circular import).
import type { Palette } from '../types';

export { merge, placed, tex } from '../wedding/palette';
export { HAND } from '../love/palette';
export const TT = {
  red: '#C62828', gold: '#E0A526', mai: '#F4C430', dao: '#F2A1B5', leaf: '#3E7D3A', terracotta: '#B5563A', cream: '#FFF4E0',
  ink: '#3B1F1A', inkSoft: '#6B3F36', white: '#FFFFFF', redDeep: '#8E1C1C', /** gold deep enough for small text on cream */ goldDeep: '#8A5A10',
  wood: '#6B4226', jade: '#2E6B5E', plum: '#7B3F61', daoDeep: '#C9567A', maiDeep: '#D08A00',
} as const;
export const P: Palette = {
  ink: TT.ink, inkSoft: TT.inkSoft, cream: TT.cream, wood: TT.terracotta, red: TT.red, blue: TT.jade, yellow: TT.mai,
  green: TT.leaf, purple: TT.plum, dots: [TT.red, TT.gold, TT.leaf, TT.cream],
};
export const SWATCHES = [TT.white, TT.cream, '#F6E3C0', TT.mai, TT.gold, TT.goldDeep, TT.red, TT.redDeep, TT.dao, TT.daoDeep, TT.leaf, '#2C5A29',
  TT.terracotta, TT.jade, TT.inkSoft, TT.ink];
/** Brush font for couplets and lucky words ("Water Brush" has a Vietnamese subset), then the script font. */
export const BRUSH = '"Water Brush", "Dancing Script", cursive';

export const VARIANTS = [{ key: 'mai', label: 'Hoa mai · miền Nam' }, { key: 'dao', label: 'Hoa đào · miền Bắc' }];
export type Bloom = 'mai' | 'dao';
/** Written by the environment's setVariant; toys (blossom tree on "theo phiên bản") and arts read it. */
export const tet = { variant: 'mai' as Bloom };
export const BLOOM = {
  mai: { petal: TT.mai, deep: TT.maiDeep, heart: '#C2410C', branch: '#5B3A24' },
  dao: { petal: TT.dao, deep: TT.daoDeep, heart: '#9E2A4E', branch: '#4A2C22' },
} as const;
export const bloom = (k: Bloom = tet.variant) => BLOOM[k];

/** Porch layout (camera at +z looking toward −z; the book sits around the origin). y = top heights. */
export const ROOM = {
  backZ: -3.2, wallH: 3.1, pillarX: 1.05, eave: { y: 3.0, z: -1.7, colX: 4.6 },
  tea: { x: -2.45, z: -2.45, y: .36, w: 1.3, d: .7 }, altar: { x: 2.45, z: -2.78, y: .82, w: 1.4, d: .52 },
  tree: { x: -3.75, z: -1.05 }, mat: { x0: -2.5, x1: 2.5, z0: -1.65, z1: 1.75 },
};
