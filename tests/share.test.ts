import { readFileSync } from 'node:fs';
import { parseDoc, publishedDoc, type Element } from '@bs/shared';
import { expect, it } from 'vitest';

const doc = parseDoc(JSON.parse(readFileSync(new URL('../fixtures/playroom-default.json', import.meta.url), 'utf8')));
const hrefs = (els: Element[]) => els.flatMap(e => ('href' in e && e.href ? [e.href] : []));

it('drops hidden pages; links to them become #next, index links become id links', () => {
  expect(publishedDoc(doc)).toBe(doc); // nothing hidden: same object
  const d = structuredClone(doc), [toc, intro, p2] = d.pages;
  toc!.shareHidden = true;
  intro!.elements.push({ ...intro!.elements.find(e => e.type === 'button')!, id: 'b2', href: '#page:2' } as Element);
  const out = publishedDoc(d);
  expect(out.pages.map(p => p.id)).toEqual(d.pages.slice(1).map(p => p.id));
  expect(hrefs(out.pages[0]!.elements)).toEqual(['#next', '#page:' + p2!.id]);
  expect(d.pages).toHaveLength(doc.pages.length); // input untouched
});
