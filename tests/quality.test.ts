import { expect, it } from 'vitest';
import { parseQuality } from '@bs/shared';

it('parseQuality keeps valid levels and falls back to auto', () => {
  expect(parseQuality('0')).toBe(0); expect(parseQuality('3')).toBe(3);
  for (const bad of [null, '', 'auto', '4', '-1', '1.5', ' 1', 'x']) expect(parseQuality(bad)).toBe('auto');
});
