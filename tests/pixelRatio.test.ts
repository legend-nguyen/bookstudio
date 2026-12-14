import { expect, it } from 'vitest';
import { nextPixelRatioCap } from '@bs/shared';

it('steps the pixel ratio down only while frames are slow, never under 1×', () => {
  expect(nextPixelRatioCap(2, 3, 1 / 60)).toBe(2);   // fast: unchanged
  expect(nextPixelRatioCap(2, 3, 1 / 30)).toBe(1.5); // slow: 2 → 1.5
  expect(nextPixelRatioCap(1.5, 3, 1 / 30)).toBe(1);
  expect(nextPixelRatioCap(1, 3, 1 / 20)).toBe(1);   // floor
  expect(nextPixelRatioCap(2, 1, 1 / 20)).toBe(2);   // 1× display: nothing to lower
  expect(nextPixelRatioCap(2, 1.25, 1 / 30)).toBe(1); // fractional DPR steps from the effective ratio
});
