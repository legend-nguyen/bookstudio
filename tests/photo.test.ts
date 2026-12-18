// Phase 19: crop maths, filters, the filtered-bitmap cache, JSON round-trip and undo of crop / filter.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { History, parseDoc, type ImageElement } from '@bs/shared';
import { clampCrop, cropOf, imageVariant, panCrop, placement, toLocal, zoomCrop } from '../apps/web/src/core/images/crop';
import { filterPixels, LOOKS, toneLut } from '../apps/web/src/core/images/filters';
import { Lru } from '../apps/web/src/core/images/photo';

const fixture = () => parseDoc(JSON.parse(readFileSync(new URL('../fixtures/playroom-default.json', import.meta.url), 'utf8')));
const firstImage = (d: ReturnType<typeof fixture>) => d.pages.flatMap(p => p.elements).find((e): e is ImageElement => e.type === 'image')!;
/** Image point (px) shown at frame position (fx, fy). */
const under = (p: ReturnType<typeof placement>, fx: number, fy: number, w: number, h: number) => [p.sx + fx * p.sw / w, p.sy + fy * p.sh / h];

describe('placement', () => {
  it('cover without crop keeps the legacy centred / posX framing', () => {
    expect(placement(1000, 500, 200, 200)).toEqual({ sx: 250, sy: 0, sw: 500, sh: 500, dx: 0, dy: 0, dw: 200, dh: 200 });
    expect(placement(1000, 500, 200, 200, 'cover', undefined, 0).sx).toBe(0);
  });
  it('zoom shrinks the source around cx/cy and clamps at the edges', () => {
    expect(placement(1000, 500, 200, 200, 'cover', { zoom: 2, cx: .5, cy: .5 })).toMatchObject({ sx: 375, sy: 125, sw: 250, sh: 250 });
    expect(placement(1000, 500, 200, 200, 'cover', { zoom: 2, cx: 0, cy: 0 })).toMatchObject({ sx: 0, sy: 0 });
    expect(placement(1000, 500, 200, 200, 'cover', { zoom: 2, cx: 1, cy: 1 })).toMatchObject({ sx: 750, sy: 250 });
    expect(placement(1000, 500, 200, 200, 'cover', { zoom: 99, cx: .5, cy: .5 }).sw).toBe(100); // zoom capped at 5
  });
  it('extreme aspect ratios never leave the frame empty', () => {
    for (const [iw, ih, w, h] of [[1, 1000, 300, 100], [1000, 1, 100, 300], [4000, 3000, 1, 900]] as const)
      for (const cx of [-1, 0, .5, 1, 2]) {
        const p = placement(iw, ih, w, h, 'cover', { zoom: 5, cx, cy: cx });
        expect(p.sw).toBeGreaterThan(0); expect(p.sh).toBeGreaterThan(0);
        expect(p.sx).toBeGreaterThanOrEqual(0); expect(p.sy).toBeGreaterThanOrEqual(0);
        expect(p.sx + p.sw).toBeLessThanOrEqual(iw + 1e-9); expect(p.sy + p.sh).toBeLessThanOrEqual(ih + 1e-9);
      }
  });
  it('contain ignores crop', () => {
    expect(placement(1000, 500, 200, 200, 'contain', { zoom: 3, cx: 0, cy: 0 })).toEqual({ sx: 0, sy: 0, sw: 1000, sh: 500, dx: 0, dy: 50, dw: 200, dh: 100 });
  });
  it('cropOf reproduces the current framing', () => {
    const p = placement(1000, 500, 200, 200, 'cover', undefined, .2);
    expect(placement(1000, 500, 200, 200, 'cover', cropOf(p, 1000, 500, 1))).toEqual(p);
  });
});

describe('crop gestures', () => {
  it('toLocal undoes the element rotation', () => {
    const a = toLocal(10, 0, 90), b = toLocal(0, 10, 90);
    expect(a.x).toBeCloseTo(0); expect(a.y).toBeCloseTo(-10); expect(b.x).toBeCloseTo(10); expect(b.y).toBeCloseTo(0);
    expect(toLocal(3, 4, 0)).toEqual({ x: 3, y: 4 });
  });
  it('pan moves the picture with the pointer', () => {
    const c = { zoom: 2, cx: .5, cy: .5 }, p0 = placement(1000, 500, 200, 200, 'cover', c);
    const p1 = placement(1000, 500, 200, 200, 'cover', panCrop(c, 40, 0, 1000, 500, 200, 200));
    expect(p1.sx).toBeCloseTo(p0.sx - 40 * p0.sw / 200, 0); expect(p1.sy).toBeCloseTo(p0.sy);
  });
  it('zoom keeps the point under the pointer', () => {
    const c = { zoom: 1.5, cx: .4, cy: .5 }, w = 300, h = 200, p0 = placement(2000, 1500, w, h, 'cover', c);
    const z = zoomCrop(c, 3, 60, 70, 2000, 1500, w, h), p1 = placement(2000, 1500, w, h, 'cover', z);
    expect(z.zoom).toBe(3);
    const [u0, v0] = under(p0, 60, 70, w, h), [u1, v1] = under(p1, 60, 70, w, h);
    expect(Math.abs(u1! - u0!)).toBeLessThan(1); expect(Math.abs(v1! - v0!)).toBeLessThan(1); // within the 4-decimal rounding
  });
  it('snaps to the middle within 2 % and clamps', () => {
    expect(clampCrop({ zoom: 2, cx: .51, cy: .485 }, 1000, 1000, 100, 100)).toEqual({ zoom: 2, cx: .5, cy: .5 });
    expect(clampCrop({ zoom: 2, cx: .53, cy: 0 }, 1000, 1000, 100, 100)).toEqual({ zoom: 2, cx: .53, cy: .25 });
    expect(clampCrop({ zoom: 0, cx: .9, cy: .5 }, 1000, 1000, 100, 100)).toEqual({ zoom: 1, cx: .5, cy: .5 });
  });
  it('thumb only while the zoomed frame stays ≤ 320 px', () => {
    expect(imageVariant(200, 150, 1)).toBe('thumb');
    expect(imageVariant(200, 150, 1, 2)).toBe('full');
    expect(imageVariant(200, 150, 2)).toBe('full');
    expect(imageVariant(80, 60, 1, 4)).toBe('thumb');
  });
});

describe('filters', () => {
  const img = (w = 16, h = 12) => { const a = new Uint8ClampedArray(w * h * 4); for (let i = 0; i < a.length; i++) a[i] = (i * 37 + (i >> 2) * 11) & 255; return a; };
  it('is deterministic for a fixed seed', () => {
    for (const preset of Object.keys(LOOKS) as (keyof typeof LOOKS)[]) {
      const a = filterPixels(img(), 16, 12, { preset, intensity: .8 }, 7), b = filterPixels(img(), 16, 12, { preset, intensity: .8 }, 7);
      expect([...a]).toEqual([...b]);
    }
  });
  it('none and intensity 0 leave pixels untouched; bw is grey', () => {
    expect([...filterPixels(img(), 16, 12, { preset: 'none', intensity: 1 })]).toEqual([...img()]);
    expect([...filterPixels(img(), 16, 12, { preset: 'film', intensity: 0 })]).toEqual([...img()]);
    const g = filterPixels(img(), 16, 12, { preset: 'bw', intensity: 1 });
    for (let i = 0; i < g.length; i += 4) { expect(g[i]).toBe(g[i + 1]); expect(g[i + 1]).toBe(g[i + 2]); }
    expect([...filterPixels(img(), 16, 12, { preset: 'vivid', intensity: 1 })]).not.toEqual([...img()]);
  });
  it('tone curves are monotonic', () => {
    for (const l of Object.values(LOOKS)) for (const f of l.fade) { const t = toneLut(l.curve, f); for (let i = 1; i < 256; i++) expect(t[i]!).toBeGreaterThanOrEqual(t[i - 1]!); }
  });
});

describe('filtered bitmap cache', () => {
  it('evicts least recently used past the byte cap and closes it', () => {
    const closed: string[] = [], v = (n: string) => ({ close: () => closed.push(n) }), c = new Lru<{ close(): void }>(100);
    c.set('a', v('a'), 40); c.set('b', v('b'), 40); c.get('a'); c.set('c', v('c'), 40);
    expect(closed).toEqual(['b']); expect(c.has('a') && c.has('c')).toBe(true); expect(c.bytes).toBe(80);
    c.set('big', v('big'), 500); // never evicts what was just stored
    expect(c.has('big')).toBe(true); expect(c.size).toBe(1); expect(closed).toEqual(['b', 'a', 'c']);
  });
});

describe('document', () => {
  it('crop and filter survive JSON; bad values fall back to defaults', () => {
    const d = fixture(), el = firstImage(d);
    el.crop = { zoom: 2.5, cx: .3, cy: .7 }; el.filter = { preset: 'vintage', intensity: .6 };
    const back = firstImage(parseDoc(JSON.parse(JSON.stringify(d))));
    expect(back.crop).toEqual(el.crop); expect(back.filter).toEqual(el.filter);
    const raw = JSON.parse(JSON.stringify(d)) as { pages: { elements: Record<string, unknown>[] }[] };
    const r = raw.pages.flatMap(p => p.elements).find(e => e.type === 'image')!; r.filter = { preset: 'sepia-nope' }; r.crop = {};
    const bad = firstImage(parseDoc(raw));
    expect(bad.filter).toEqual({ preset: 'none', intensity: 1 }); expect(bad.crop).toEqual({ zoom: 1, cx: .5, cy: .5 });
    expect(firstImage(fixture()).crop).toBeUndefined(); // old exports stay as they were
  });
  it('undo / redo of crop and filter', () => {
    const d = fixture(), h = new History(), el = firstImage(d), id = el.id;
    const find = (s: { pages: { elements: { id: string }[] }[] }) => s.pages.flatMap(p => p.elements).find(e => e.id === id) as ImageElement;
    h.reset(d);
    el.crop = { zoom: 2, cx: .4, cy: .5 }; expect(h.commit(d)).toBe(true);
    el.filter = { preset: 'bw', intensity: 1 }; expect(h.commit(d)).toBe(true);
    expect(h.commit(d)).toBe(false);
    const u1 = find(h.undo()!); expect(u1.filter).toBeUndefined(); expect(u1.crop).toEqual({ zoom: 2, cx: .4, cy: .5 });
    expect(find(h.undo()!).crop).toBeUndefined();
    expect(find(h.redo()!).crop).toEqual({ zoom: 2, cx: .4, cy: .5 });
  });
});
