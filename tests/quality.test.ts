import { expect, it } from 'vitest';
import { QUALITY_LEVELS, judgeQuality, parseQuality } from '@bs/shared';

it('parseQuality keeps valid levels and falls back to auto', () => {
  expect(parseQuality('0')).toBe(0); expect(parseQuality('3')).toBe(3);
  for (const bad of [null, '', 'auto', '4', '-1', '1.5', ' 1', 'x']) expect(parseQuality(bad)).toBe('auto');
});

it('judgeQuality keeps a step down only when it made frames faster', () => {
  // 30 fps on a 125 % laptop screen: skips the no-op cap 1.5 straight to 'Mượt' (index 2) and starts a probe; DPR 1 skips to index 3
  const s = judgeQuality(0, 1 / 30, null, 1.25); expect(s).toEqual({ q: 2, probe: { from: 0, med: 1 / 30 } });
  expect(judgeQuality(0, 1 / 30, null, 1).q).toBe(3);
  expect(judgeQuality(2, 1 / 30, s.probe, 1)).toEqual({ q: 0, probe: null, stop: true }); // still 30 fps (Energy Saver cap): back to sharp
  expect(judgeQuality(2, 1 / 50, s.probe, 1)).toEqual({ q: 2, probe: null }); // faster: keep it
  expect(judgeQuality(0, 1 / 60, null, 2)).toEqual({ q: 0, probe: null }); // fast enough: stay
  expect(judgeQuality(3, 1 / 20, null, 2)).toEqual({ q: 3, probe: null }); // already lowest
});

it('lower tiers never get bigger shadow maps or floor textures', () => {
  expect(QUALITY_LEVELS[0].shadow).toBe(4096); expect(QUALITY_LEVELS.at(-1)!.shadow).toBe(1024);
  QUALITY_LEVELS.slice(1).forEach((l, i) => { const up = QUALITY_LEVELS[i]!; expect(l.shadow).toBeLessThanOrEqual(up.shadow); expect(l.tex).toBeLessThanOrEqual(1024); expect(l.fx).toBeLessThanOrEqual(up.fx); });
});
