import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { IndexedDbDocStore } from '../apps/web/src/store/IndexedDbDocStore';

const fx = (n: string): unknown => JSON.parse(readFileSync(new URL(`../fixtures/${n}`, import.meta.url), 'utf8'));

it('export inlines assets, import validates and merges them (legacy JSON round-trips)', async () => {
  const s = new IndexedDbDocStore(), legacy = fx('playroom-assets.json');
  const doc = await s.importDoc(legacy);
  doc.assets = {}; // assets live in the store, not the doc
  await s.importDoc({ ...(legacy as object), assets: { a1: 'data:image/png;base64,AA' } });
  expect(s.assetUrl('asset:a1')).toBe('data:image/png;base64,AA');
  const out = await s.exportDoc(doc);
  expect(out.assets.a1).toBe('data:image/png;base64,AA');
  expect(await s.importDoc(JSON.parse(JSON.stringify(out)))).toEqual(out);
  await expect(s.importDoc({ nope: 1 })).rejects.toThrow();
});

it('removeAsset drops an image from the list and from exports', async () => {
  const s = new IndexedDbDocStore(), doc = await s.importDoc({ ...(fx('playroom-assets.json') as object), assets: { a1: 'data:image/png;base64,AA' } });
  s.removeAsset('asset:a1');
  expect(s.listAssets()).not.toContain('asset:a1');
  expect((await s.exportDoc(doc)).assets.a1).toBeUndefined(); // even though doc.assets still has it
});
