import { afterEach, expect, it, vi } from 'vitest';
import { hasFont, loadFonts, usedFonts } from '../apps/web/src/core/render';
import type { Theme } from '../apps/web/src/themes/types';

afterEach(() => vi.unstubAllGlobals());

it('usedFonts: element fonts anywhere in the doc, and hand for voice cassettes', () => {
  const doc = { cover: { elements: [{ type: 'text', font: 'brush' }] }, pages: [{ elements: [{ type: 'toc', font: 'display' }, { type: 'voice', style: 'cassette' }] }] };
  expect([...usedFonts(doc)].sort()).toEqual(['brush', 'display', 'hand']);
});

it('loadFonts fetches lazy doc + theme mailbox fonts once, retries on error, and skips eager fonts', async () => {
  const links: { href?: string; onload?: () => void; onerror?: () => void }[] = [], loaded: string[] = [];
  let failNext = true;
  vi.stubGlobal('document', {
    createElement: () => ({}),
    head: { append: (el: (typeof links)[number]) => { links.push(el); queueMicrotask(() => (failNext ? ((failNext = false), el.onerror?.()) : el.onload?.())); } },
    fonts: { load: (f: string) => { loaded.push(f); return Promise.resolve([]); } },
  });
  const tetUi = { ui: { accent: '', accentInk: '', glass: '', ink: '', bg: '', mailbox: { paper: '', cardBg: '', cardBorder: '', accent: '', nameFont: 'brush', bodyFont: 'hand', decoration: 'lixi' } } } as unknown as Pick<Theme, 'ui'>;

  expect(hasFont('display')).toBe(true);
  expect(hasFont('brush')).toBe(false);
  await loadFonts({ cover: { elements: [{ type: 'text', font: 'display' }] } }, tetUi); // first brush link fails, hand succeeds
  expect(hasFont('brush')).toBe(false);
  expect(hasFont('hand')).toBe(true);

  await loadFonts({}, tetUi); // retries brush, reuses hand without another <link>
  expect(hasFont('brush')).toBe(true);
  expect(links.filter(l => l.href?.includes('Patrick+Hand'))).toHaveLength(1);
  expect(links.filter(l => l.href?.includes('Water+Brush'))).toHaveLength(2);
  expect(loaded).toEqual(['400 30px "Patrick Hand"', '400 30px "Water Brush"']);
});
