// Phase 15a client side: normalize helpers, the signed-URL map, guest IndexedDB images (fake-indexeddb), import round trips.
// The canvas pipeline itself (EXIF orientation, alpha, GPS stripped) needs a browser: node has no createImageBitmap.
import 'fake-indexeddb/auto';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { parseDoc, type Doc, type NormalizedImage } from '@bs/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fitSize, fmtBytes, HEIC_MSG, sniffImage } from '../apps/web/src/core/images/normalize';
import { AssetUrls } from '../apps/web/src/store/assetUrls';
import { IndexedDbDocStore, tx } from '../apps/web/src/store/IndexedDbDocStore';
import { CloudDocStore } from '../apps/web/src/store/CloudDocStore';
import { getImage, imagesSettled } from '../apps/web/src/core/render';

// normalize in node: any readable "image" becomes a fake WebP; SVG is refused like the real pipeline does
vi.mock('../apps/web/src/core/images/normalize', async orig => {
  const m = await orig<typeof import('../apps/web/src/core/images/normalize')>();
  return { ...m, normalizeImage: async (b: Blob): Promise<NormalizedImage> => {
    if (b.type === 'image/svg+xml') throw new m.ImageError('Chỉ nhận ảnh JPG, PNG, WebP hoặc GIF.');
    const bytes = new Uint8Array(await b.arrayBuffer()), sha = createHash('sha256').update(bytes).digest('hex');
    return { full: new Blob([bytes, 'full'], { type: 'image/webp' }), thumb: new Blob([bytes], { type: 'image/webp' }), width: 10, height: 5, sourceSha256: sha, bytes: bytes.length + 4 };
  } };
});
// node has no FileReader (the export's data URLs)
const FR = class { result = ''; onload = () => {}; onerror = () => {}; readAsDataURL(b: Blob) { void b.arrayBuffer().then(a => { this.result = `data:${b.type};base64,${Buffer.from(a).toString('base64')}`; this.onload(); }); } };
const restub = () => { vi.unstubAllGlobals(); vi.stubGlobal('FileReader', FR); };
restub();
afterEach(() => { vi.useRealTimers(); });

const base = parseDoc(JSON.parse(readFileSync(new URL('../fixtures/playroom-default.json', import.meta.url), 'utf8')));
const PNG = 'data:image/png;base64,' + Buffer.from('png-bytes').toString('base64'), SVG = 'data:image/svg+xml;base64,' + Buffer.from('<svg/>').toString('base64');
const withIcon = (ref: string, assets: Record<string, string> = {}): Doc => ({ ...base, chat: { ...base.chat, icon: 'image', iconImage: ref }, assets });

describe('normalize helpers', () => {
  it('sniffs the container from magic bytes; HEIC is recognised (to refuse it)', () => {
    const b = (...x: (number | string)[]) => new Uint8Array(x.flatMap(v => typeof v === 'string' ? [...v].map(c => c.charCodeAt(0)) : [v]));
    expect(sniffImage(b(0xff, 0xd8, 0xff, 0xe0))).toBe('jpeg');
    expect(sniffImage(b(0x89, 'PNG\r\n\x1a\n'))).toBe('png');
    expect(sniffImage(b('RIFF', 0, 0, 0, 0, 'WEBP'))).toBe('webp');
    expect(sniffImage(b('GIF89a'))).toBe('gif');
    expect(sniffImage(b(0, 0, 0, 0x18, 'ftyp', 'heic'))).toBe('heic');
    expect(sniffImage(b('<svg '))).toBeNull();
    expect(HEIC_MSG).toBe('Ảnh HEIC chưa hỗ trợ, hãy xuất sang JPG');
  });
  it('fitSize keeps the ratio, caps the long edge, never upscales', () => {
    expect(fitSize(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitSize(3000, 4000, 320)).toEqual({ width: 240, height: 320 });
    expect(fitSize(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });
  it('fmtBytes reads like the toast', () => { expect(fmtBytes(4.2 * 1024 * 1024)).toBe('4,2 MB'); expect(fmtBytes(310 * 1024)).toBe('310 KB'); });
});

describe('AssetUrls', () => {
  it('serves the map until 5 min before expiry, then refreshes every id in one call; unknown ids use the fallback', async () => {
    vi.useFakeTimers({ now: 0 });
    const calls: string[][] = [], exp = (ms: number) => new Date(ms).toISOString();
    const u = new AssetUrls((id, z) => `/fb/${id}/${z}`, async ids => { calls.push(ids); return { a: { full: 'A2', thumb: 'a2', expiresAt: exp(7_200_000) } }; });
    u.set({ a: { full: 'A', thumb: 'a', expiresAt: exp(3_600_000) }, b: { full: 'B', thumb: 'b', expiresAt: exp(3_600_000) } });
    expect([u.url('a', 'full'), u.url('a', 'thumb'), u.url('z', 'thumb')]).toEqual(['A', 'a', '/fb/z/thumb']);
    await vi.advanceTimersByTimeAsync(3_300_000 - 1); expect(calls).toEqual([]);
    await vi.advanceTimersByTimeAsync(1);
    expect(calls).toEqual([['a', 'b']]);
    expect([u.url('a', 'full'), u.url('b', 'full')]).toEqual(['A2', '/fb/b/full']); // b is gone server side: fallback, no refresh loop
    u.close();
  });
});

it('render: crossOrigin images, thumb and full cached apart, the thumb stands in once decoded while full loads', async () => {
  const made: { src: string; crossOrigin: string; naturalWidth: number; onload: () => void }[] = [];
  vi.stubGlobal('Image', class { src = ''; crossOrigin = ''; naturalWidth = 0; onload = () => {}; onerror = () => {}; decode = async () => {}; constructor() { made.push(this); } });
  const url = (r: string, z?: string) => `${r}#${z}`;
  expect(getImage('asset:r1', url, 'thumb')).toBeNull();
  made[0]!.naturalWidth = 320; made[0]!.onload();
  expect(getImage('asset:r1', url, 'thumb')).toBeNull(); // loaded, not yet decoded
  await imagesSettled();
  expect(getImage('asset:r1', url, 'full')).toBe(made[0]); // full still loading
  expect(made.map(m => [m.src, m.crossOrigin])).toEqual([['asset:r1#thumb', 'anonymous'], ['asset:r1#full', 'anonymous']]);
  restub();
});

it('render: a failed image is not re-requested on every repaint, only after 30 s', () => {
  vi.useFakeTimers();
  const made: { onerror: () => void }[] = [];
  vi.stubGlobal('Image', class { src = ''; crossOrigin = ''; complete = false; naturalWidth = 0; onload = () => {}; onerror = () => {}; constructor() { made.push(this); } });
  const url = (r: string) => r;
  getImage('asset:broken', url); made[0]!.onerror();
  getImage('asset:broken', url); expect(made).toHaveLength(1);
  vi.advanceTimersByTime(30_000);
  getImage('asset:broken', url); expect(made).toHaveLength(2);
  vi.useRealTimers(); restub();
});

describe('guest images (IndexedDB v3 "assets" store)', () => {
  const fresh = async () => { const s = new IndexedDbDocStore(); await s.clear(); return s; };
  const rawDoc = () => tx<Doc>('readonly', s => s.get('doc') as IDBRequest<Doc>);

  it('migrates data URLs once: same ids, no base64 left in the saved doc (unreadable SVG stays as it was)', async () => {
    await fresh();
    await tx('readwrite', s => s.put(withIcon('asset:a1', { a1: PNG, s1: SVG }), 'doc'));
    const s = new IndexedDbDocStore(), doc = await s.load();
    expect(s.migrated).toBe(1);
    expect(doc!.chat.iconImage).toBe('asset:a1');
    expect(s.assetUrl('asset:a1', 'thumb')).toMatch(/^blob:/);
    expect(s.listAssets()).toEqual(['asset:a1', 'asset:s1']);
    const raw = JSON.stringify(await rawDoc());
    expect(raw).not.toContain('data:image/png'); expect(raw).toContain('data:image/svg');
    const again = new IndexedDbDocStore(); await again.load();
    expect(again.migrated).toBe(0); expect(again.listAssets()).toEqual(['asset:a1', 'asset:s1']);
    s.close(); again.close();
  });

  it('putAsset dedupes by source hash; removeAsset deletes the record', async () => {
    const s = await fresh(), img = await (await import('../apps/web/src/core/images/normalize')).normalizeImage(new Blob(['x'], { type: 'image/png' }));
    const r = await s.putAsset(img);
    expect(await s.putAsset(img)).toBe(r);
    s.removeAsset(r); await new Promise(res => setTimeout(res, 10));
    expect(await tx('readonly', st => st.count(), 'assets')).toBe(0);
  });

  it('export embeds WebP data URLs; import extracts them again under the same ids (inline data URLs get ids of their own)', async () => {
    await fresh();
    await tx('readwrite', st => st.put(withIcon('asset:a1', { a1: PNG }), 'doc'));
    const s = new IndexedDbDocStore(), doc = await s.load(), out = await s.exportDoc(doc!);
    expect(out.assets.a1).toMatch(/^data:image\/webp;base64,/);
    const t = await fresh(), back = await t.importDoc(JSON.parse(JSON.stringify(out)));
    expect(back.chat.iconImage).toBe('asset:a1'); expect(back.assets).toEqual({}); expect(t.listAssets()).toEqual(['asset:a1']);
    const inl = await t.importDoc(withIcon(PNG));
    expect(inl.chat.iconImage).toMatch(/^asset:a/); expect(JSON.stringify(inl)).not.toContain('data:');
  });
});

it('cloud import: data URLs go through normalize + the upload flow; SVGs become empty refs', async () => {
  const ID = '11111111-1111-4111-8111-111111111111', posted: unknown[] = [];
  vi.stubGlobal('navigator', { onLine: true }); vi.stubGlobal('addEventListener', () => {}); vi.stubGlobal('removeEventListener', () => {});
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    if (url.startsWith('data:')) return new Response(Buffer.from(url.split(',')[1]!, 'base64'), { headers: { 'content-type': url.slice(5, url.indexOf(';')) } });
    if (url === '/api/assets/uploads') { posted.push(JSON.parse(init.body as string)); return Response.json({ id: ID, existing: true, urls: { full: 'F', thumb: 'T', expiresAt: new Date(Date.now() + 3.6e6).toISOString() } }); }
    return new Response('{}', { status: 404 });
  });
  try {
    const s = new CloudDocStore('u', 'b', async () => 'local');
    const doc = await s.importDoc({ ...withIcon('asset:a1', { a1: PNG }), cover: { ...base.cover, bg: { type: 'image', src: SVG, dim: 0 } } });
    expect(doc.chat.iconImage).toBe('asset:' + ID); expect(doc.assets).toEqual({});
    expect(JSON.stringify(doc)).not.toContain('data:');
    expect(posted).toHaveLength(1); expect(posted[0]).toMatchObject({ width: 10, height: 5, bytes: 13 });
    expect(s.assetUrl('asset:' + ID, 'thumb')).toBe('T'); expect(s.assetUrl('asset:zz', 'thumb')).toBe('/api/assets/zz?size=thumb');
    s.close();
  } finally { restub(); }
});

it('cloud load from the cache: one GET of the book serves the first paint\'s image URLs and the sync after attach', async () => {
  const ID = '22222222-2222-4222-8222-222222222222', calls: string[] = [];
  vi.stubGlobal('addEventListener', () => {}); vi.stubGlobal('removeEventListener', () => {});
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    calls.push(`${init.method ?? 'GET'} ${url}`);
    return Response.json({ version: 1, doc: withIcon('asset:' + ID), assetUrls: { [ID]: { full: 'F', thumb: 'T', expiresAt: new Date(Date.now() + 3.6e6).toISOString() } } });
  });
  try {
    await tx('readwrite', st => st.put({ doc: withIcon('asset:' + ID), base: 1, dirty: false }, 'user:u:book:b'));
    const s = new CloudDocStore('u', 'b', async () => 'local');
    expect((await s.load()).chat.iconImage).toBe('asset:' + ID);
    expect(s.assetUrl('asset:' + ID, 'thumb')).toBe('T'); // signed before the first paint
    s.attach({ setSaveStatus: () => {}, applyDoc: () => {} } as never);
    await new Promise(r => setTimeout(r, 0));
    expect(calls).toEqual(['GET /api/books/b']);
    s.close();
  } finally { restub(); }
});

