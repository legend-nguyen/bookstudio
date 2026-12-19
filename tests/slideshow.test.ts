import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { parseDoc, spreadSeconds, SLIDESHOW_DEFAULTS, zoomableImages, zoomTarget, type Doc, type ImageElement, type Page, type SlideshowSettings } from '@bs/shared';
import { COVER_MS, MANUAL_MS, Slideshow, cameraMotion, drift } from '../apps/web/src/core/slideshow';

const fixture = () => parseDoc(JSON.parse(readFileSync(new URL('../fixtures/playroom-default.json', import.meta.url), 'utf8')));

/** A book of `max` open spreads, each waiting `secs[s]` seconds. */
function show(max: number, secs: Record<number, number> = {}, settings: Partial<SlideshowSettings> = {}) {
  const h = { spread: 0, turns: [] as number[] };
  const s = new Slideshow({
    spread: () => h.spread, maxSpread: () => max, goTo: n => { h.spread = n; h.turns.push(n); },
    dwell: n => secs[n] ?? 6, settings: () => ({ ...SLIDESHOW_DEFAULTS, ...settings }),
  }, () => {});
  return { h, s };
}
beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

it('fixtures still parse; the new fields are optional and survive a round trip', () => {
  const d = fixture();
  expect(d.slideshow).toBeUndefined();
  const p = d.pages[0]!, img: ImageElement = { id: 'i', type: 'image', x: 0, y: 0, w: 10, h: 10, rot: 0, opacity: 1, anim: 'none', src: 'asset:a', fit: 'cover', radius: 0, borderW: 0, borderC: '#fff', caption: 'Biển', zoomable: false };
  const d2 = parseDoc(JSON.parse(JSON.stringify({ ...d, slideshow: { seconds: 9 }, pages: [{ ...p, slideSeconds: 12, elements: [img] }] })));
  expect(d2.slideshow).toEqual({ ...SLIDESHOW_DEFAULTS, seconds: 9 });
  expect(d2.pages[0]!.slideSeconds).toBe(12);
  expect(d2.pages[0]!.elements[0]).toMatchObject({ caption: 'Biển', zoomable: false });
});

it('spread time = longest of the pages’ own times and the book’s, clamped', () => {
  const d = { slideshow: { ...SLIDESHOW_DEFAULTS, seconds: 6 } } as Doc, pg = (n?: number) => ({ slideSeconds: n }) as Page;
  expect(spreadSeconds(d, [pg(), pg()])).toBe(6);
  expect(spreadSeconds(d, [pg(3), pg(10)])).toBe(10); // a shorter page never cuts the book's time
  expect(spreadSeconds(d, [pg(500), undefined])).toBe(60);
  expect(spreadSeconds({ slideshow: { ...SLIDESHOW_DEFAULTS, seconds: 1 } } as Doc, [])).toBe(2);
  expect(spreadSeconds({} as Doc, [])).toBe(6); // older docs: defaults
});

it('opens the closed book at once → every spread → closes, honouring per-spread times', () => {
  const { h, s } = show(3, { 2: 10 });
  s.start(); expect(h.spread).toBe(1); // from the closed cover it opens at once
  vi.advanceTimersByTime(5999); expect(h.spread).toBe(1);
  vi.advanceTimersByTime(1); expect(h.spread).toBe(2);
  vi.advanceTimersByTime(9999); expect(h.spread).toBe(2); // this spread asked for 10 s
  vi.advanceTimersByTime(1); expect(h.spread).toBe(3);
  vi.advanceTimersByTime(6000); expect(h.spread).toBe(0);
  expect(s.state).toMatchObject({ on: true, playing: false, ended: true });
  vi.advanceTimersByTime(60_000); expect(h.turns).toEqual([1, 2, 3, 0]);
});

it('starts by closing an open book; loop opens it again', () => {
  const { h, s } = show(2, {}, { loop: true });
  h.spread = 2; s.start(); expect(h.spread).toBe(0);
  vi.advanceTimersByTime(COVER_MS + 2 * 130); expect(h.spread).toBe(1);
  vi.advanceTimersByTime(12_000); expect(h.spread).toBe(0);
  vi.advanceTimersByTime(COVER_MS + 2 * 130); expect(h.spread).toBe(1);
  expect(s.state.ended).toBe(false);
});

it('pause keeps the remaining time; speed scales it', () => {
  const { h, s } = show(3);
  h.spread = 1; s.start(); // startFromCover closes first
  vi.advanceTimersByTime(COVER_MS + 130); expect(h.spread).toBe(1);
  vi.advanceTimersByTime(2000); s.pause();
  vi.advanceTimersByTime(60_000); expect(h.spread).toBe(1);
  s.resume(); vi.advanceTimersByTime(3999); expect(h.spread).toBe(1);
  vi.advanceTimersByTime(1); expect(h.spread).toBe(2);
  s.setSpeed(2); vi.advanceTimersByTime(3000); expect(h.spread).toBe(3);
});

it('manual turns hold the show 10 s, then it plays on; a paused show stays paused', () => {
  const { h, s } = show(4);
  s.start(); vi.advanceTimersByTime(COVER_MS);
  s.nudge(1); expect(h.spread).toBe(2);
  vi.advanceTimersByTime(MANUAL_MS - 1); expect(h.spread).toBe(2);
  vi.advanceTimersByTime(1); expect(h.spread).toBe(3);
  s.pause(); s.nudge(-1); expect(h.spread).toBe(2);
  vi.advanceTimersByTime(60_000); expect(h.spread).toBe(2);
  s.stop(); expect(s.state.on).toBe(false); s.nudge(1); expect(h.spread).toBe(2);
});

it('reduced motion turns the camera drift off; the drift only zooms out', () => {
  expect(cameraMotion(SLIDESHOW_DEFAULTS, true)).toBe('none');
  expect(cameraMotion(SLIDESHOW_DEFAULTS, false)).toBe('gentle');
  expect(cameraMotion({ ...SLIDESHOW_DEFAULTS, cameraMotion: 'none' }, false)).toBe('none');
  for (let t = 0; t < 120; t += .37) { const m = drift(t); expect(m.k).toBeGreaterThanOrEqual(1.015); expect(Math.abs(m.dx)).toBeLessThanOrEqual((m.k - 1) * 1.6); }
});

const img = (id: string, x: number, y: number, o: Partial<ImageElement> = {}): ImageElement =>
  ({ id, type: 'image', x, y, w: 200, h: 150, rot: 0, opacity: 1, anim: 'none', src: 'asset:' + id, fit: 'cover', radius: 0, borderW: 0, borderC: '#fff', ...o });

it('lightbox: zoomable photos in reading order across cover and pages; art, empty and opted-out frames skipped', () => {
  const d = fixture();
  d.cover.elements = [img('c', 10, 10)];
  d.pages = d.pages.slice(0, 3).map(p => ({ ...p, elements: [] }));
  d.pages[0]!.elements = [img('b', 600, 300), img('a', 100, 310), img('top', 500, 20)]; // z-order is not reading order
  d.pages[1]!.elements = [img('art', 0, 0, { src: 'art:sun' }), img('empty', 0, 0, { src: '' }), img('off', 0, 0, { zoomable: false }), img('hid', 0, 0, { hidden: true })];
  d.pages[2]!.elements = [img('z', 0, 0)];
  expect(zoomableImages(d).map(x => x.el.id)).toEqual(['c', 'top', 'a', 'b', 'z']);
});

it('lightbox: a click on a zoomable photo opens it; anywhere else (link, art, text over it, empty paper) turns the page', () => {
  const surf = { id: 'p', title: '', bg: { type: 'color' as const, color: '#fff' }, elements: [
    img('photo', 0, 0), img('linked', 300, 0, { href: '#next' }), img('art', 600, 0, { src: 'art:sun' }),
    img('under', 0, 300), { id: 't', type: 'text' as const, x: 0, y: 300, w: 100, h: 50, rot: 0, opacity: 1, anim: 'none' as const, text: 'x', font: 'body' as const, size: 20, weight: 400, color: '#000', align: 'left' as const, italic: false, lh: 1.2 },
  ] };
  expect(zoomTarget(surf, 50, 50)?.id).toBe('photo');
  expect(zoomTarget(surf, 350, 50)).toBeNull();
  expect(zoomTarget(surf, 650, 50)).toBeNull();
  expect(zoomTarget(surf, 50, 320)).toBeNull(); // text on top
  expect(zoomTarget(surf, 150, 420)?.id).toBe('under');
  expect(zoomTarget(surf, 900, 600)).toBeNull();
});
