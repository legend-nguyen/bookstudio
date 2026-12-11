import { PX, PY } from '@bs/shared';
import { describe, expect, it } from 'vitest';
import { freeSpot } from '../apps/web/src/core/templates';

describe('freeSpot (Đưa vào sách)', () => {
  const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h });
  it('takes the top-left margin on an empty page', () => expect(freeSpot([], 400, 100)).toEqual([24, 24]));
  it('never overlaps existing elements when there is room', () => {
    const els = [box(0, 0, PX, 300), box(0, 300, 500, 200)];
    const [x, y] = freeSpot(els, 400, 100), hit = els.some(e => x < e.x + e.w && e.x < x + 400 && y < e.y + e.h && e.y < y + 100);
    expect(hit).toBe(false);
    expect(x + 400).toBeLessThanOrEqual(PX); expect(y + 100).toBeLessThanOrEqual(PY);
  });
  it('stacks when the page is full', () => expect(freeSpot([box(0, 0, PX, PY), box(0, 0, 1, 1)], 400, 100)).toEqual([72, 72]));
});
