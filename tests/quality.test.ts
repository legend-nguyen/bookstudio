import { expect, it } from 'vitest';
import { QUALITY_LEVELS, judgeQuality, parseQuality } from '@bs/shared';

it('parseQuality keeps valid levels and falls back to auto', () => {
  expect(parseQuality('0')).toBe(0); expect(parseQuality('3')).toBe(3);
  for (const bad of [null, '', 'auto', '4', '-1', '1.5', ' 1', 'x']) expect(parseQuality(bad)).toBe('auto');
});

it('judgeQuality keeps a step down only when it made frames faster', () => {
  // 30 fps on a 3× phone (shadow cap 2048): 'Nét nhất' (2) → 'Cân bằng' (1.5) with a probe, never on to 'Mượt' (1): page text would blur
  const s = judgeQuality(0, 1 / 30, null, 3, 2048); expect(s).toEqual({ q: 1, probe: { from: 0, med: 1 / 30 } });
  expect(judgeQuality(1, 1 / 30, null, 3, 2048)).toEqual({ q: 1, probe: null });
  // 1× / 125 % / 150 % laptops (integrated GPUs, 4096 cap): steps 0 → 1 (4096² → 2048² shadows at full native pixels), then stops so text stays sharp
  for (const dpr of [1, 1.25, 1.5]) {
    expect(judgeQuality(0, 1 / 30, null, dpr)).toEqual({ q: 1, probe: { from: 0, med: 1 / 30 } });
    expect(judgeQuality(1, 1 / 30, null, dpr)).toEqual({ q: 1, probe: null });
  }
  expect(judgeQuality(0, 1 / 30, null, 1.5, 2048)).toEqual({ q: 0, probe: null }); // coarse-pointer 1.5× tablet already caps shadows at 2048
  expect(judgeQuality(1, 1 / 30, s.probe, 3, 2048)).toEqual({ q: 0, probe: null, stop: true }); // still 30 fps (Energy Saver cap): back to sharp
  expect(judgeQuality(1, 1 / 50, s.probe, 3, 2048)).toEqual({ q: 1, probe: null }); // faster: keep it
  expect(judgeQuality(0, 1 / 60, null, 2)).toEqual({ q: 0, probe: null }); // fast enough: stay
  expect(judgeQuality(3, 1 / 20, null, 2)).toEqual({ q: 3, probe: null }); // already lowest
});

it('lower tiers never get bigger shadow maps or floor textures', () => {
  expect(QUALITY_LEVELS[0].shadow).toBe(4096); expect(QUALITY_LEVELS.at(-1)!.shadow).toBe(1024);
  QUALITY_LEVELS.slice(1).forEach((l, i) => { const up = QUALITY_LEVELS[i]!; expect(l.shadow).toBeLessThanOrEqual(up.shadow); expect(l.tex).toBeLessThanOrEqual(1024); expect(l.fx).toBeLessThanOrEqual(up.fx); });
});
