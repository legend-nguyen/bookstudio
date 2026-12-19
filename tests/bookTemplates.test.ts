// Phase 24 book templates: every template × every empty/filled combination of its fields.
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { parseDoc, type Surface } from '@bs/shared';
import { BOOK_TEMPLATES, PLACEHOLDER, fill, randomTemplate } from '../apps/web/src/core/bookTemplates';
import { renderPage } from '../apps/web/src/core/render';
import { getTheme, loadAllThemes } from '../apps/web/src/themes';
import { stubCtx } from './stubCtx';

beforeAll(() => vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => stubCtx(), toDataURL: () => '' }) }));

await loadAllThemes(); // getTheme only returns themes already loaded

const FILLED = { name1: 'Hà "Mi"', name2: 'Khoa', date: '2027-03-08', title: 'Sách thử', place: 'Hội An' } as const;

describe.each(BOOK_TEMPLATES.map(t => [t.key, t] as const))('book template %s', (_key, t) => {
  const th = getTheme(t.themeKey);
  it('belongs to a real theme (and variant)', () => {
    expect(th.key).toBe(t.themeKey);
    if (t.variant) expect(th.variants?.map(v => v.key)).toContain(t.variant);
  });

  it('builds for every empty/filled combination: parses, no placeholders left, own assets only, renders', () => {
    for (let mask = 0; mask < 1 << t.fields.length; mask++) {
      const values = Object.fromEntries(t.fields.filter((_, i) => mask & (1 << i)).map(f => [f, FILLED[f]]));
      const doc = parseDoc(JSON.parse(JSON.stringify(t.build(th, values))));
      const json = JSON.stringify(doc);
      expect(json.match(PLACEHOLDER), JSON.stringify(values)).toBeNull();
      expect(doc.theme).toBe(t.themeKey);
      for (const f of t.fields) if (values[f] && f !== 'date') expect(json).toContain(JSON.stringify(values[f]).slice(1, -1));
      if (t.fields.includes('date')) expect(json).toContain(values.date ? '08.03.2027' : t.defaults.date.split('-').reverse().join('.'));
      const surfaces: Surface[] = [doc.cover, ...doc.pages];
      for (const s of surfaces) {
        if (s.bg.type === 'preset') expect(th.backgrounds, s.bg.name).toHaveProperty([s.bg.name]);
        for (const e of s.elements) {
          if (e.type === 'sticker') expect(th.stickers, e.shape).toHaveProperty([e.shape]);
          if (e.type === 'image') expect(e.src === '' || (e.src.startsWith('art:') && e.src.slice(4) in th.arts), e.src).toBe(true);
        }
        expect(() => renderPage(stubCtx(), s, { theme: th, doc, assetUrl: r => r, t: 1.4, surfId: s.id })).not.toThrow();
      }
    }
  });
});

it('fill: dates become dd.MM.yyyy and live day tokens, values are JSON-safe and not re-expanded', () => {
  const v = { name1: '{date}', name2: 'a\\b', date: '2027-03-08', title: 't', place: 'p' };
  expect(fill({ s: '{name1} {name2} {date} {ngày:{date}}' }, v)).toEqual({ s: '{date} a\\b 08.03.2027 {ngày:2027-03-08}' });
});

it('an impossible date falls back to the default', () => {
  const t = BOOK_TEMPLATES.find(x => x.key === 'letterToFuture')!;
  expect(JSON.stringify(t.build(getTheme(t.themeKey), { date: '2027-02-30' }))).toContain(`{ngày:${t.defaults.date}}`);
});

it('randomTemplate: every theme with templates can come up, and the template belongs to it', () => {
  const keys = [...new Set(BOOK_TEMPLATES.map(t => t.themeKey))], seen = new Set<string>();
  for (let i = 0; i < 200; i++) { const t = randomTemplate(); expect(BOOK_TEMPLATES).toContain(t); seen.add(t.themeKey); }
  expect([...seen].sort()).toEqual([...keys].sort());
  expect(randomTemplate(undefined, () => 0.999).themeKey).toBe(keys.at(-1));
  for (const k of keys) expect(randomTemplate(k).themeKey).toBe(k);
});
