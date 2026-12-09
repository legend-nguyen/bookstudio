import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parseDoc, type TocElement } from '@bs/shared';
import { drawToc, tocLayout, wrapLines } from '../apps/web/src/core/render';
import { getTheme } from '../apps/web/src/themes';
import { stubCtx } from './stubCtx';

it('wrapLines breaks on width and on \\n, never splits a word', () => {
  const c = stubCtx(); // 10px per char
  expect(wrapLines(c, 'aaa bbb ccc', 75)).toEqual(['aaa bbb', 'ccc']);
  expect(wrapLines(c, 'aaa\nbbb ccc', 1000)).toEqual(['aaa', 'bbb ccc']);
  expect(wrapLines(c, 'toolongword x', 30)).toEqual(['toolongword', 'x']);
  expect(wrapLines(c, '', 100)).toEqual(['']);
  expect(wrapLines(c, null, 100)).toEqual(['']);
});

it('tocLayout lists every inToc page except its own, clipped by the box height', () => {
  const doc = parseDoc(JSON.parse(readFileSync(new URL('../fixtures/playroom-default.json', import.meta.url), 'utf8')));
  const theme = getTheme('playroom'), tocPage = doc.pages[0]!;
  const toc = tocPage.elements.find((e): e is TocElement => e.type === 'toc')!;
  drawToc(stubCtx(), toc, { doc, theme, surfId: tocPage.id });
  const rows = tocLayout.get(toc.id)!;
  expect(rows.map(r => r.pageIndex)).toEqual([1, 2, 3, 4, 5, 6]);
  drawToc(stubCtx(), { ...toc, h: toc.size * 2.05 * 2 }, { doc, theme, surfId: tocPage.id });
  expect(tocLayout.get(toc.id)!.length).toBe(2);
});
