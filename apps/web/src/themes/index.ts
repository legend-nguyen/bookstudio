// THEME REGISTRY — every scene ("bối cảnh") plugs in here. Contract: ./types.ts (Theme).
import playroom from './playroom';
import sea from './sea';
import nature from './nature';
import wedding from './wedding';
import love from './love';
import winter from './winter';
import tet from './tet';
import type { ComingSoonTheme, Theme } from './types';

export const THEMES: Record<string, Theme | ComingSoonTheme> = {
  playroom,
  sea,
  nature,
  wedding,
  love,
  winter,
  tet,
};
export const getTheme = (k: string): Theme => { const t = THEMES[k]; return t && !t.comingSoon ? t : playroom; };
