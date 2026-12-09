import { expect, it } from 'vitest';
import { History, parseDoc, type Doc } from '@bs/shared';
import { readFileSync } from 'node:fs';

const base = (): Doc => parseDoc(JSON.parse(readFileSync(new URL('../fixtures/playroom-default.json', import.meta.url), 'utf8')));

it('undo/redo walk the stack and skip unchanged commits', () => {
  const doc = base(), h = new History();
  h.reset(doc);
  expect(h.canUndo).toBe(false);
  expect(h.commit(doc)).toBe(false);
  doc.site.title = 'A'; expect(h.commit(doc)).toBe(true);
  doc.site.title = 'B'; h.commit(doc);
  expect(h.undo()?.site.title).toBe('A');
  expect(h.undo()?.site.title).toBe('Mỗi dự án là');
  expect(h.undo()).toBeNull();
  expect(h.redo()?.site.title).toBe('A');
  doc.site.title = 'C'; h.commit(doc); // new branch drops redo
  expect(h.canRedo).toBe(false);
});

it('snapshots exclude assets and the stack is capped at 80', () => {
  const doc = base(), h = new History();
  doc.assets = { a: 'data:x' }; h.reset(doc);
  for (let i = 0; i < 100; i++) { doc.site.title = String(i); h.commit(doc); }
  expect(h.stack.length).toBe(80);
  const snap = h.undo();
  expect(snap?.site.title).toBe('98');
  expect(snap && 'assets' in snap).toBe(false);
});
