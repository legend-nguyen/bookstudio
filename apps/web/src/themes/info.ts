// The eager part of each lazily loaded theme: pickers and the music library need it before (or without) the theme's
// 3D room and page art, which load with loadTheme (./index). Each theme's index.ts spreads its entry.
import { music as love } from './love/music';
import { L } from './love/palette';
import { music as nature } from './nature/music';
import { music as sea } from './sea/music';
import { music as tet } from './tet/music';
import { TT } from './tet/palette';
import type { ThemeInfo } from './types';
import { music as wedding } from './wedding/music';
import { music as winter } from './winter/music';
import { WN } from './winter/palette';

export const INFO = {
  sea: { key: 'sea', name: 'Du lịch biển', tagline: 'Bãi cát, sóng vỗ, vỏ sò, phao bơi', preview: ['#f3dcae', '#29b6d8', '#ff7a59', '#ffffff'], music: sea },
  nature: { key: 'nature', name: 'Thiên nhiên', tagline: 'Rừng, sông, núi — gỗ rêu và nắng sớm', preview: ['#3f6b3a', '#8fbf6a', '#5aa6c8', '#d9c48f'], music: nature },
  wedding: { key: 'wedding', name: 'Lễ cưới', tagline: 'Lễ đường hoa, nến lung linh, rèm pha lê', preview: ['#FBF7F1', '#F2C4CE', '#C9A45C', '#8FA58A'], music: wedding },
  love: { key: 'love', name: 'Tình yêu', tagline: 'Góc nhà chung của hai người', preview: [L.oat, L.terracotta, L.sage, L.oak], music: love },
  winter: { key: 'winter', name: 'Giáng sinh & Mùa đông', tagline: 'Đêm tuyết bên lò sưởi', preview: [WN.pine, WN.berry, WN.gold, WN.cream], music: winter },
  tet: { key: 'tet', name: 'Tết', tagline: 'Xuân về trên hiên nhà', preview: [TT.red, TT.gold, TT.mai, TT.leaf], music: tet },
} satisfies Record<string, ThemeInfo>;
