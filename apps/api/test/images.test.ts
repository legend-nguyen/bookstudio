import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { gcAssets } from '../src/assets';
import { assets, bookRevisions } from '../src/db/schema';
import { config, signIn, truncate, type Caller, type TestApp } from './helpers';
import { memoryStorage } from './memStorage';

const fixture = (name: string) => JSON.parse(readFileSync(new URL(`../../../fixtures/${name}`, import.meta.url), 'utf8')) as Record<string, unknown> & { pages: object[]; cover: object };
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
/** A WebP (VP8L header) of n bytes, w×h, unique per seed: enough for image-size. */
function webp(w: number, h: number, n = 2048, seed = 0) {
  const b = new Uint8Array(n), dv = new DataView(b.buffer), a = (s: string, o: number) => b.set([...s].map(c => c.charCodeAt(0)), o);
  a('RIFF', 0); dv.setUint32(4, n - 8, true); a('WEBPVP8L', 8); dv.setUint32(16, n - 20, true); b[20] = 0x2f;
  dv.setUint32(21, (w - 1) | ((h - 1) << 14), true); b[n - 1] = seed; return b;
}
const img = (seed = 0, o: { w?: number; h?: number; n?: number } = {}) => {
  const w = o.w ?? 1600, h = o.h ?? 900, full = webp(w, h, o.n ?? 4096, seed), thumb = webp(320, Math.round(320 * h / w), 1024, seed);
  return { full, thumb, body: { sourceSha256: sha(new Uint8Array([seed, 1, 2, 3])), sha256: sha(full), bytes: full.length, thumbBytes: thumb.length, width: w, height: h } };
};
type Img = ReturnType<typeof img>;

let app: TestApp, mem: ReturnType<typeof memoryStorage>;
const boot = async (o: Partial<typeof config> = {}) => { mem = memoryStorage(); app = await buildApp({ ...config, ...o }, { storage: mem.storage }); await truncate(app); };
beforeEach(() => boot());
afterEach(() => app.close());

const start = (call: Caller, i: Img) => call({ method: 'POST', url: '/api/assets/uploads', payload: i.body });
const complete = (call: Caller, id: string) => call({ method: 'POST', url: `/api/assets/${id}/complete` });
/** The browser flow: start → PUT full + thumb → complete. */
async function upload(call: Caller, i = img(), put: (r: { fullUrl: string; thumbUrl: string }) => void = r => { mem.put(r.fullUrl, i.full, 'image/webp'); mem.put(r.thumbUrl, i.thumb, 'image/webp'); }) {
  const r = await start(call, i);
  expect(r.statusCode).toBe(201);
  put(r.json());
  return { id: r.json().id as string, done: await complete(call, r.json().id) };
}
const createBook = async (call: Caller, doc: unknown) => (await call({ method: 'POST', url: '/api/books', payload: { doc } })).json().id as string;
const docWith = (...ids: string[]) => { const d = fixture('playroom-default.json'); ids.forEach((id, n) => { d.pages[n + 1] = { ...d.pages[n + 1], title: 'asset:' + id }; }); return d; };

describe('upload', () => {
  it('start → PUT → complete: WebP in the bucket under images/, signed URLs back', async () => {
    const u = await signIn(app, 'a'), i = img();
    const r = (await start(u.call, i)).json();
    expect(r.fullUrl).toMatch(new RegExp(`^https://bucket\\.test/images/${u.id}/${r.id}/full\\.webp\\?type=image%2Fwebp&bytes=${i.full.length}$`));
    expect(r.thumbUrl).toContain(`/images/${u.id}/${r.id}/thumb.webp`);
    expect(r.headers).toEqual({ 'Content-Type': 'image/webp', 'Cache-Control': 'private, max-age=31536000, immutable' });
    mem.put(r.fullUrl, i.full, 'image/webp'); mem.put(r.thumbUrl, i.thumb, 'image/webp');
    const done = await complete(u.call, r.id);
    expect(done.statusCode).toBe(200);
    expect(done.json().urls).toMatchObject({ full: expect.stringContaining('full.webp?h='), thumb: expect.stringContaining('thumb.webp?h=') });
    const [row] = await app.db.select().from(assets);
    expect(row).toMatchObject({ status: 'ready', format: 'webp', mime: 'image/webp', width: 1600, height: 900, thumbBytes: i.thumb.length, sourceSha256: i.body.sourceSha256 });
  });

  it('a re-dropped original (same sourceSha256) skips the upload; a pending one is reissued', async () => {
    const { call } = await signIn(app, 'a'), i = img();
    const first = await start(call, i);
    expect((await start(call, i)).json().id).toBe(first.json().id); // still pending: new URLs, same row
    const { id } = await upload(call, i);
    expect(id).toBe(first.json().id);
    const again = await start(call, { ...i, body: { ...i.body, sha256: sha(webp(10, 10)) } }); // the encoder may differ: the source decides
    expect(again.json()).toMatchObject({ id, existing: true, urls: { full: expect.any(String) } });
    expect(await app.db.select().from(assets)).toHaveLength(1);
  });

  it('quota counts full + thumb of ready and pending rows, parallel starts included', async () => {
    await app.close(); await boot({ IMAGE_QUOTA_MB: 1 });
    const { call } = await signIn(app, 'a');
    const big = (seed: number) => img(seed, { n: 400 * 1024 });
    const rs = await Promise.all([1, 2, 3].map(s => start(call, big(s))));
    expect(rs.map(r => r.statusCode).sort()).toEqual([201, 201, 413]);
    expect(rs.find(r => r.statusCode === 413)!.json().error.code).toBe('image_quota');
  });

  it('limits: no upscaled/oversized dimensions, no huge files', async () => {
    const { call } = await signIn(app, 'a'), i = img();
    for (const b of [{ width: 1601 }, { height: 0 }, { bytes: 15 * 1024 * 1024 + 1 }, { sourceSha256: 'x' }])
      expect((await call({ method: 'POST', url: '/api/assets/uploads', payload: { ...i.body, ...b } })).statusCode).toBe(400);
  });
});

describe('complete', () => {
  it('rejects a non-WebP body, a wrong size or wrong dimensions: row and objects deleted, 422', async () => {
    const { call } = await signIn(app, 'a');
    const cases: [string, Img, (r: { fullUrl: string; thumbUrl: string }, i: Img) => void][] = [
      ['png', img(1), (r, i) => { const png = new Uint8Array(i.full.length); png.set([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]); mem.put(r.fullUrl, png, 'image/webp'); mem.put(r.thumbUrl, i.thumb, 'image/webp'); }],
      ['size', img(2), (r, i) => { mem.put(r.fullUrl, i.full.slice(1), 'image/webp'); mem.put(r.thumbUrl, i.thumb, 'image/webp'); }],
      ['dims', img(3), (r, i) => { mem.put(r.fullUrl, webp(800, 600, i.full.length), 'image/webp'); mem.put(r.thumbUrl, i.thumb, 'image/webp'); }],
      ['type', img(4), (r, i) => { mem.put(r.fullUrl, i.full, 'image/png'); mem.put(r.thumbUrl, i.thumb, 'image/webp'); }],
      ['missing', img(5), (r, i) => { mem.put(r.fullUrl, i.full, 'image/webp'); }],
    ];
    for (const [name, i, put] of cases) {
      const { done } = await upload(call, i, r => put(r, i));
      expect([done.statusCode, done.json().error.code], name).toEqual([422, 'bad_upload']);
    }
    expect(await app.db.select().from(assets)).toHaveLength(0);
    expect(mem.objects.size).toBe(0);
  });

  it("another user's asset is a 404", async () => {
    const a = await signIn(app, 'a'), b = await signIn(app, 'b');
    const r = await start(a.call, img());
    for (const res of [await complete(b.call, r.json().id), await b.call({ url: `/api/assets/${r.json().id}` }), await complete(b.call, 'nope')]) expect(res.statusCode).toBe(404);
    expect((await b.call({ method: 'POST', url: '/api/assets/urls', payload: { ids: [r.json().id] } })).json()).toEqual({});
  });
});

describe('serving', () => {
  it('the book and the share carry one URL map: referenced ids only / published ids only; stable within the hour', async () => {
    const { call } = await signIn(app, 'a');
    const [shown, hidden, unused] = [(await upload(call, img(1))).id, (await upload(call, img(2))).id, (await upload(call, img(3))).id];
    const doc = docWith(shown, hidden) as { pages: { shareHidden?: boolean }[] };
    doc.pages[2] = { ...doc.pages[2], shareHidden: true };
    const id = await createBook(call, doc);
    const book = (await call({ url: `/api/books/${id}` })).json();
    expect(Object.keys(book.assetUrls).sort()).toEqual([shown, hidden].sort());
    expect(book.assetUrls[shown]).toMatchObject({ full: expect.stringContaining(`${shown}/full.webp`), thumb: expect.stringContaining(`${shown}/thumb.webp`), expiresAt: expect.any(String) });
    expect((await call({ url: `/api/books/${id}` })).json().assetUrls).toEqual(book.assetUrls); // hour-bucket signing

    const t = (await call({ method: 'PUT', url: `/api/books/${id}/share`, payload: { enabled: true } })).json().url.split('/s/')[1];
    const pub = (await app.inject({ url: `/api/s/${t}` })).json();
    expect(Object.keys(pub.assetUrls)).toEqual([shown]);
    expect((await call({ method: 'POST', url: '/api/assets/urls', payload: { ids: [shown, unused, 'x'] } })).json()).toMatchObject({ [shown]: book.assetUrls[shown], [unused]: expect.any(Object) });

    // fallbacks: a short redirect to the signed URL
    const own = await call({ url: `/api/assets/${shown}?size=thumb` });
    expect([own.statusCode, own.headers.location, own.headers['cache-control']]).toEqual([302, book.assetUrls[shown].thumb, 'private, max-age=300']);
    expect((await app.inject({ url: `/api/s/${t}/assets/${shown}` })).headers.location).toBe(book.assetUrls[shown].full);
    expect((await app.inject({ url: `/api/s/${t}/assets/${hidden}` })).statusCode).toBe(404);
  });

  it('the legacy /api/import path stores data URLs in the bucket too', async () => {
    const { call } = await signIn(app, 'a');
    const res = await call({ method: 'POST', url: '/api/import', payload: { doc: fixture('playroom-assets.json') } });
    expect(res.statusCode).toBe(201);
    const rows = await app.db.select().from(assets);
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(mem.objects.has(r.storageKey!)).toBe(true);
    const book = (await call({ url: `/api/books/${res.json().id}` })).json();
    expect(Object.keys(book.assetUrls).sort()).toEqual(rows.map(r => r.id).sort());
  });

  it('import keeps refs the browser already uploaded (own ones only)', async () => {
    const a = await signIn(app, 'a'), b = await signIn(app, 'b');
    const mine = (await upload(a.call, img(1))).id, theirs = (await upload(b.call, img(2))).id;
    const res = await a.call({ method: 'POST', url: '/api/import', payload: { doc: { ...docWith(mine, theirs), assets: {} } } });
    const doc = (await a.call({ url: `/api/books/${res.json().id}` })).json().doc;
    expect([doc.pages[1].title, doc.pages[2].title]).toEqual(['asset:' + mine, '']);
  });
});

describe('housekeeping', () => {
  it('assets:gc: stale pending, unreferenced ready (after 1 day) and orphan objects', async () => {
    const u = await signIn(app, 'a');
    const used = (await upload(u.call, img(1))).id, unused = (await upload(u.call, img(2))).id;
    const pending = (await start(u.call, img(3))).json();
    mem.put(pending.fullUrl, img(3).full, 'image/webp');
    await mem.storage.put(`images/${u.id}/stray/full.webp`, webp(1, 1), 'image/webp');
    await createBook(u.call, docWith(used));
    expect(await gcAssets(app.db, mem.storage)).toEqual({ pending: 0, unused: 0, orphans: 1 });
    await app.db.update(assets).set({ createdAt: sql`now() - interval '2 days'` });
    expect(await gcAssets(app.db, mem.storage)).toEqual({ pending: 1, unused: 1, orphans: 0 });
    expect((await app.db.select({ id: assets.id }).from(assets)).map(a => a.id)).toEqual([used]);
    expect([...mem.objects.keys()].sort()).toEqual([`images/${u.id}/${used}/full.webp`, `images/${u.id}/${used}/thumb.webp`]);
    expect(unused).not.toBe(used);
  });

  it('account deletion removes the images/<ownerId>/ objects', async () => {
    const a = await signIn(app, 'a'), b = await signIn(app, 'b');
    await upload(a.call, img(1)); await upload(b.call, img(1));
    expect((await a.call({ method: 'DELETE', url: '/api/me' })).statusCode).toBe(204);
    expect([...mem.objects.keys()].every(k => k.startsWith(`images/${b.id}/`))).toBe(true);
    expect(mem.objects.size).toBe(2);
    expect(await app.db.select().from(assets).where(eq(assets.ownerId, a.id))).toHaveLength(0);
  });

  it('deleting a book deletes its images now (in revisions too), except ones another live book still uses', async () => {
    const u = await signIn(app, 'a'), other = await signIn(app, 'b');
    const only = (await upload(u.call, img(1))).id, shared = (await upload(u.call, img(2))).id, old = (await upload(u.call, img(3))).id;
    const id = await createBook(u.call, docWith(only, shared));
    await app.db.insert(bookRevisions).values({ bookId: id, version: 0, doc: docWith(old) as never, reason: 'autosave' }); // `old` only in a revision
    await createBook(u.call, docWith(shared));
    const theirs = (await upload(other.call, img(1))).id; // same bytes, other account: untouched
    expect((await u.call({ method: 'DELETE', url: `/api/books/${id}` })).statusCode).toBe(204);
    expect((await app.db.select({ id: assets.id }).from(assets)).map(a => a.id).sort()).toEqual([shared, theirs].sort());
    expect([...mem.objects.keys()].filter(k => k.startsWith(`images/${u.id}/`)).sort()).toEqual([`images/${u.id}/${shared}/full.webp`, `images/${u.id}/${shared}/thumb.webp`]);
  });

  it('gc ignores deleted books; /api/cron/gc runs it only with the CRON_SECRET bearer', async () => {
    expect((await app.inject({ url: '/api/cron/gc' })).statusCode).toBe(404); // no CRON_SECRET configured
    await app.close(); await boot({ CRON_SECRET: 'x'.repeat(32) });
    const u = await signIn(app, 'a'), book2 = await createBook(u.call, docWith((await upload(u.call, img(1))).id));
    await app.db.execute(sql`update books set deleted_at = now() where id = ${book2}`); // deleted before the per-book cleanup existed
    await app.db.update(assets).set({ createdAt: sql`now() - interval '2 days'` });
    expect((await app.inject({ url: '/api/cron/gc', headers: { authorization: 'Bearer ' + 'y'.repeat(32) } })).statusCode).toBe(404);
    const r = await app.inject({ url: '/api/cron/gc', headers: { authorization: 'Bearer ' + 'x'.repeat(32) } });
    expect([r.statusCode, r.json().images]).toEqual([200, { pending: 0, unused: 1, orphans: 0 }]);
    expect(mem.objects.size).toBe(0);
  });
});
