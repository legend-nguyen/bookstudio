import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parseDoc, type TocElement } from '@bs/shared';
import { drawToc, fitImage, tocLayout, wrapLines } from '../apps/web/src/core/render';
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

it('fitImage: cover posX/posY slide the overflow (0 = top/left, 1 = bottom/right), contain stays centred', () => {
  const calls: number[][] = [], c = stubCtx(); (c as unknown as { drawImage: (...a: unknown[]) => void }).drawImage = (_im, ...a) => calls.push(a as number[]);
  const tall = { naturalWidth: 100, naturalHeight: 400 } as HTMLImageElement; // in a 200×200 box: scaled ×2 → 200×800, 600px overflow
  fitImage(c, tall, 0, 0, 200, 200, 'cover');
  fitImage(c, tall, 0, 0, 200, 200, 'cover', .5, 0);
  fitImage(c, tall, 0, 0, 200, 200, 'cover', .5, 1);
  fitImage(c, tall, 0, 0, 200, 200, 'contain', 0, 1);
  // drawn as source rect → frame (a 100×100 window of the 100×400 image), the same pixels as before
  expect(calls).toEqual([[0, 150, 100, 100, 0, 0, 200, 200], [0, 0, 100, 100, 0, 0, 200, 200], [0, 300, 100, 100, 0, 0, 200, 200], [0, 0, 100, 400, 75, 0, 50, 200]]);
});
