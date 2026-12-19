// Phase 17: the link preview picture is a 1200×630 JPEG, re-encoded smaller when over 300 KB; the hash follows the cover only.
import { readFileSync } from 'node:fs';
import { beforeEach, expect, it, vi } from 'vitest';
import { parseDoc } from '@bs/shared';
import { TT } from '../apps/web/src/themes/tet/palette';
import { coverHash, OG_H, OG_MAX, OG_W, ogImage } from '../apps/web/src/ui/ogImage';
import { stubCtx } from './stubCtx';

const doc = () => parseDoc(JSON.parse(readFileSync(new URL('../fixtures/playroom-default.json', import.meta.url), 'utf8')));
let encoded: { w: number; h: number; type: string; q: number }[] = [], sizes: number[] = [], fills: string[] = [];
beforeEach(() => {
  encoded = []; sizes = []; fills = [];
  vi.stubGlobal('document', {
    fonts: { load: () => Promise.resolve([]) },
    createElement: () => {
      const cv = {
        width: 0, height: 0,
        getContext: () => {
          const c = stubCtx(cv.width, cv.height);
          return new Proxy(c, { set: (t, k, v) => { if (k === 'fillStyle' && typeof v === 'string') fills.push(v); return Reflect.set(t, k, v); } });
        },
        toBlob: (cb: (b: Blob) => void, type: string, q: number) => { encoded.push({ w: cv.width, h: cv.height, type, q }); cb(new Blob([new Uint8Array(sizes.shift() ?? 1000)], { type })); },
      };
      return cv;
    },
  });
});

it('draws 1200×630 JPEG at .85', async () => {
  const b = await ogImage(doc(), r => r);
  expect([OG_W, OG_H]).toEqual([1200, 630]);
  expect(encoded).toEqual([{ w: 1200, h: 630, type: 'image/jpeg', q: .85 }]);
  expect([b.type, b.size]).toEqual(['image/jpeg', 1000]);
});

it('loads a lazy theme before painting its preview (sharing another book from the shelf)', async () => {
  await ogImage({ ...doc(), theme: 'tet' }, r => r);
  expect(fills).toContain(TT.red); // Tết button colour, not playroom's #E2452C fallback
});

it('re-encodes at .75 when over 300 KB', async () => {
  sizes = [OG_MAX + 1, 200_000];
  const b = await ogImage(doc(), r => r);
  expect(encoded.map(e => e.q)).toEqual([.85, .75]);
  expect(b.size).toBe(200_000);
});

it('the hash changes with the cover, not with inner pages', async () => {
  const a = doc(), h = await coverHash(a);
  expect(h).toMatch(/^[0-9a-f]{64}$/);
  a.pages.pop();
  expect(await coverHash(a)).toBe(h);
  a.cover.title += '!';
  expect(await coverHash(a)).not.toBe(h);
});
