import { createHash, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { ASSET_REF, mapStrings, parseDoc } from '@bs/shared';
import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { gcAssets } from '../src/assets';
import { ALL_TABLES, assets, bookRevisions, bookShares, books, sessions } from '../src/db/schema';
import { buildApp } from '../src/app';
import { config, ORIGIN, signIn, truncate, type Caller, type TestApp } from './helpers';
import { memoryStorage } from './memStorage';

const FIXTURES = new URL('../../../fixtures/', import.meta.url);
const fixture = (name: string) => JSON.parse(readFileSync(new URL(name, FIXTURES), 'utf8')) as Record<string, unknown>;
const defaultDoc = () => fixture('playroom-default.json');
const dataBytes = (url: string) => Buffer.from(url.split(',')[1]!, 'base64');
const PNG = dataBytes((fixture('playroom-assets.json').assets as Record<string, string>).a_fixture1!);
const PNG2 = Buffer.from(PNG); PNG2[PNG2.length - 1]! ^= 1; // same header, different sha256

let app: TestApp;
const mem = memoryStorage(); // images always go to the bucket since 15b
beforeAll(async () => { app = await buildApp(config, { storage: mem.storage }); });
afterAll(() => app.close());
beforeEach(() => truncate(app));

/** A ready image of `u`, row + bucket object (the browser upload flow itself is in images.test.ts). */
async function upload(u: { id: string }, bytes: Uint8Array) {
  const id = randomUUID(), storageKey = `images/${u.id}/${id}/full.png`;
  await app.db.insert(assets).values({ id, ownerId: u.id, sha256: createHash('sha256').update(bytes).digest('hex'), mime: 'image/png', bytes: bytes.length, storageKey, format: 'png' });
  mem.objects.set(storageKey, { bytes, type: 'image/png', at: Date.now() });
  return id;
}
const createBook = async (call: Caller, doc: unknown = defaultDoc()) => {
  const res = await call({ method: 'POST', url: '/api/books', payload: { doc } });
  expect(res.statusCode).toBe(201);
  return res.json().id as string;
};
const put = (call: Caller, id: string, version: number | null, doc: unknown) =>
  call({ method: 'PUT', url: `/api/books/${id}`, payload: { doc }, headers: version === null ? {} : { 'if-match': String(version) } });
const withTitle = (title: string, src: Record<string, unknown> = defaultDoc()) => ({ ...src, cover: { ...(src.cover as object), title } });
const revisions = (id: string) => app.db.select().from(bookRevisions).where(eq(bookRevisions.bookId, id));

describe('books CRUD', () => {
  it('create → list → get → put → delete', async () => {
    const { call } = await signIn(app, 'a');
    const id = await createBook(call);
    const list = (await call({ url: '/api/books' })).json();
    expect(list).toEqual([{ id, title: 'Bìa sách', themeKey: 'playroom', version: 1, updatedAt: expect.any(String), shared: false, likeCount: 0, unreadCount: 0, pendingCount: 0, viewCount: 0, lastViewedAt: null, hasPassword: false, expiresAt: null }]);
    const got = (await call({ url: `/api/books/${id}` })).json();
    expect(got).toMatchObject({ id, version: 1, likeCount: 0 });
    expect(got.doc).toEqual(parseDoc(defaultDoc()));

    const saved = await put(call, id, 1, withTitle('Nhật ký'));
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toEqual({ version: 2, updatedAt: expect.any(String) });
    expect((await call({ url: '/api/books' })).json()[0]).toMatchObject({ title: 'Nhật ký', version: 2 });

    expect((await call({ method: 'DELETE', url: `/api/books/${id}` })).statusCode).toBe(204);
    expect((await call({ url: '/api/books' })).json()).toEqual([]);
    expect((await call({ url: `/api/books/${id}` })).statusCode).toBe(404);
    expect((await app.db.select().from(books))[0]!.deletedAt).not.toBeNull(); // soft delete
    await gcAssets(app.db, null);
    expect(await app.db.select().from(books)).toEqual([]); // purged by the daily gc (revisions etc. by FK cascade)
    expect(await app.db.select().from(bookRevisions)).toEqual([]);
  });

  it('rejects bad docs, data: URLs, inline assets and a missing If-Match; unknown asset ids become empty frames', async () => {
    const { call } = await signIn(app, 'a');
    const id = await createBook(call);
    const cases: [unknown, number | null, number, string][] = [
      [defaultDoc(), null, 428, 'version_required'],
      [{ pages: 'nope' }, 1, 400, 'bad_doc'],
      [withTitle('data:image/png;base64,AAAA'), 1, 400, 'data_url'],
      [{ ...defaultDoc(), assets: { k: 'data:image/png;base64,AAAA' } }, 1, 400, 'bad_doc'],
    ];
    for (const [doc, v, status, code] of cases) {
      const res = await put(call, id, v, doc);
      expect([res.statusCode, res.json().error.code]).toEqual([status, code]);
    }
    expect((await call({ method: 'POST', url: '/api/books', payload: { doc: withTitle('data:image/gif;base64,R0') } })).statusCode).toBe(400);
    for (const [v, ref] of [[1, 'asset:00000000-0000-0000-0000-000000000000'], [2, 'asset:not-a-uuid']] as const) { // e.g. gc'd from "Ảnh của bạn": saving must still work
      expect((await put(call, id, v, withTitle(ref))).statusCode).toBe(200);
      expect((await call({ url: `/api/books/${id}` })).json().doc.cover.title).toBe('');
    }
  });

  it('409 returns the server copy when the version does not match', async () => {
    const { call } = await signIn(app, 'a');
    const id = await createBook(call);
    expect((await put(call, id, 1, withTitle('Máy A'))).statusCode).toBe(200);
    const res = await put(call, id, 1, withTitle('Máy B'));
    expect(res.statusCode).toBe(409);
    expect(res.json()).toMatchObject({ version: 2, doc: { cover: { title: 'Máy A' } }, updatedAt: expect.any(String) });
    expect((await put(call, id, 2, withTitle('Máy B'))).json().version).toBe(3);
    // the losing copy is kept as a 'conflict' revision, validated like any stored doc
    const keep = await call({ method: 'POST', url: `/api/books/${id}/revisions`, payload: { doc: withTitle('Máy A') } });
    expect(keep.statusCode).toBe(201);
    expect((await revisions(id)).find(r => r.id === keep.json().id)).toMatchObject({ reason: 'conflict', version: 3, doc: { cover: { title: 'Máy A' } } });
    expect((await call({ method: 'POST', url: `/api/books/${id}/revisions`, payload: { doc: { nope: 1 } } })).statusCode).toBe(400);
  });
});

describe('revisions', () => {
  it('autosave at most every 5 minutes, pruned to the newest 50', async () => {
    const { call } = await signIn(app, 'a');
    const id = await createBook(call);
    await put(call, id, 1, withTitle('v2'));
    await put(call, id, 2, withTitle('v3'));
    expect((await revisions(id)).map(r => [r.version, r.reason])).toEqual([[2, 'autosave']]);

    const age = () => app.db.update(bookRevisions).set({ createdAt: sql`created_at - interval '6 minutes'` }).where(eq(bookRevisions.bookId, id));
    await age();
    await put(call, id, 3, withTitle('v4'));
    expect((await revisions(id)).map(r => r.version).sort()).toEqual([2, 4]);

    await app.db.insert(bookRevisions).values(Array.from({ length: 60 }, (_, i) => ({ bookId: id, version: 100 + i, doc: parseDoc(defaultDoc()), reason: 'autosave' as const })));
    await age();
    await put(call, id, 4, withTitle('v5'));
    const left = await revisions(id);
    expect(left).toHaveLength(50);
    expect(left.some(r => r.version === 5)).toBe(true); // the newest survives
  });

  it('lists and restores: current doc saved as a revision, old doc becomes the new version', async () => {
    const { call } = await signIn(app, 'a');
    const id = await createBook(call);
    await put(call, id, 1, withTitle('Cũ'));
    await app.db.update(bookRevisions).set({ createdAt: sql`created_at - interval '6 minutes'` });
    await put(call, id, 2, withTitle('Mới'));
    const list = (await call({ url: `/api/books/${id}/revisions` })).json();
    expect(list.map((r: { version: number; reason: string }) => [r.version, r.reason])).toEqual([[3, 'autosave'], [2, 'autosave']]);

    const res = await call({ method: 'POST', url: `/api/books/${id}/revisions/${list[1].id}/restore` });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ id, version: 4, doc: { cover: { title: 'Cũ' } } });
    const after = (await call({ url: `/api/books/${id}/revisions` })).json();
    expect(after[0]).toMatchObject({ version: 3, reason: 'restore' });
    expect((await call({ url: '/api/books' })).json()[0]).toMatchObject({ title: 'Cũ', version: 4 });
    expect((await call({ method: 'POST', url: `/api/books/${id}/revisions/999999/restore` })).statusCode).toBe(404);
  });
});

describe('assets', () => {
  it('a saved doc may reference its own assets', async () => {
    const u = await signIn(app, 'a'), { call } = u;
    const assetId = await upload(u, PNG);
    const id = await createBook(call, withTitle('asset:' + assetId));
    expect((await call({ url: `/api/books/${id}` })).json().doc.cover.title).toBe('asset:' + assetId);
  });

  it('assets:gc deletes only old, unreferenced assets', async () => {
    const u = await signIn(app, 'a'), { call } = u;
    const used = await upload(u, PNG), unused = await upload(u, PNG2);
    await createBook(call, withTitle('asset:' + used));
    expect((await gcAssets(app.db, null)).unused).toBe(0); // within the 1-day grace
    await app.db.update(assets).set({ createdAt: sql`now() - interval '2 days'` });
    expect((await gcAssets(app.db, null)).unused).toBe(1);
    expect((await app.db.select({ id: assets.id }).from(assets)).map(a => a.id)).toEqual([used]);
    expect((await call({ url: `/api/assets/${unused}` })).statusCode).toBe(404);
    await app.db.update(sessions).set({ expiresAt: sql`now() - interval '1 second'` });
    await gcAssets(app.db, null);
    expect(await app.db.select().from(sessions)).toEqual([]);
  });
});

describe('ownership isolation', () => {
  it("another user's ids are 404 everywhere, never 403", async () => {
    const a = await signIn(app, 'a'), b = await signIn(app, 'b');
    const id = await createBook(a.call), assetId = await upload(a, PNG);
    await put(a.call, id, 1, withTitle('A'));
    const [rev] = await revisions(id);
    const bookB = await createBook(b.call);

    expect((await b.call({ url: '/api/books' })).json().map((x: { id: string }) => x.id)).toEqual([bookB]);
    for (const res of [
      await b.call({ url: `/api/books/${id}` }),
      await put(b.call, id, 2, defaultDoc()),
      await b.call({ method: 'DELETE', url: `/api/books/${id}` }),
      await b.call({ url: `/api/books/${id}/revisions` }),
      await b.call({ method: 'POST', url: `/api/books/${id}/revisions`, payload: { doc: defaultDoc() } }),
      await b.call({ method: 'POST', url: `/api/books/${id}/revisions/${rev!.id}/restore` }),
      await b.call({ method: 'POST', url: `/api/books/${bookB}/revisions/${rev!.id}/restore` }),
      await b.call({ url: `/api/assets/${assetId}` }),
      await b.call({ url: '/api/books/not-a-uuid' }),
    ]) expect(res.statusCode).toBe(404);
    expect((await put(b.call, bookB, 1, withTitle('asset:' + assetId))).statusCode).toBe(200);
    expect((await b.call({ url: `/api/books/${bookB}` })).json().doc.cover.title).toBe(''); // A's image never reaches B's book
    expect((await a.call({ url: `/api/books/${id}` })).json().version).toBe(2);
  });

  it('every route requires a user', async () => {
    for (const [method, url] of [['GET', '/api/books'], ['POST', '/api/books'], ['POST', '/api/assets/uploads'], ['POST', '/api/assets/urls'], ['POST', '/api/import'], ['DELETE', '/api/me']] as const)
      expect((await app.inject({ method, url, headers: { origin: 'http://localhost:5173' }, payload: method === 'GET' ? undefined : {} })).statusCode).toBe(401);
  });
});

describe('import', () => {
  const files = readdirSync(FIXTURES).filter(f => f.endsWith('.json'));
  it.each(files)('%s: same pages; refs the browser did not upload first become empty frames', async file => {
    const { call } = await signIn(app, 'a');
    const src = { ...fixture(file), assets: {} }; // the browser uploads doc.assets and sends refs only (CloudDocStore.guestForImport)
    const res = await call({ method: 'POST', url: '/api/import', payload: { doc: src } });
    expect(res.statusCode).toBe(201);
    const book = (await call({ url: `/api/books/${res.json().id}` })).json();
    expect(book.doc).toEqual(mapStrings(parseDoc(src), s => (ASSET_REF.test(s) ? '' : s)));
    expect((await revisions(res.json().id)).map(r => r.reason)).toEqual(['import']);
  });
  it('a doc that still inlines its images is refused', async () => {
    const { call } = await signIn(app, 'a');
    expect((await call({ method: 'POST', url: '/api/import', payload: { doc: fixture('playroom-assets.json') } })).json().error.code).toBe('bad_doc');
  });
});

describe('account deletion', () => {
  it('DELETE /api/me leaves no rows of that user behind', async () => {
    const a = await signIn(app, 'a'), b = await signIn(app, 'b');
    for (const u of [a, b]) {
      const imported = await u.call({ method: 'POST', url: '/api/import', payload: { doc: withTitle('asset:' + await upload(u, PNG)) } });
      await app.db.insert(bookShares).values({ bookId: imported.json().id, token: 'tok-' + u.id });
    }
    const counts = async () => Object.fromEntries(await Promise.all(ALL_TABLES.map(async t =>
      [t, Number((await app.db.execute<{ n: string }>(sql.raw(`select count(*) as n from ${t}`))).rows[0]!.n)])));
    const before = await counts();

    const res = await a.call({ method: 'DELETE', url: '/api/me' });
    expect(res.statusCode).toBe(204);
    expect(res.cookies.find(c => c.name === 'bs_session')?.value).toBe('');
    const after = await counts();
    for (const t of ALL_TABLES) expect(after[t], t).toBe(before[t] / 2); // only B's half is left
    expect((await a.call({ url: '/api/me' })).statusCode).toBe(204);
    expect((await b.call({ url: '/api/books' })).json()).toHaveLength(1);
  });
});

describe('share links', () => {
  type Pg = { id: string; title?: string; shareHidden?: boolean };
  const share = (call: Caller, id: string, body: object) => call({ method: 'PUT', url: `/api/books/${id}/share`, payload: body });
  const status = async (call: Caller, id: string) => (await call({ url: `/api/books/${id}/share` })).json();
  const view = (url: string) => app.inject({ url }); // logged out
  const token = (url: string) => url.split('/s/')[1]!;

  it('viewers get the published copy only: no hidden pages, no images used only there, no unpublished edits', async () => {
    const u = await signIn(app, 'a'), { call } = u;
    const shown = await upload(u, PNG), hidden = await upload(u, PNG2);
    const doc = defaultDoc() as { pages: Pg[] };
    doc.pages[1] = { ...doc.pages[1]!, title: 'asset:' + shown };
    doc.pages[2] = { ...doc.pages[2]!, title: 'asset:' + hidden, shareHidden: true };
    const id = await createBook(call, doc);
    expect(await status(call, id)).toMatchObject({ enabled: false, url: null, hasUnpublishedChanges: false });

    const st = (await share(call, id, { enabled: true })).json(), t = token(st.url);
    expect(st).toMatchObject({ enabled: true, autoUpdate: false, publishedVersion: 1, hasUnpublishedChanges: false, url: expect.stringMatching(/^http.*\/s\/[\w-]{22}$/) });
    expect((await call({ url: '/api/books' })).json()[0].shared).toBe(true);
    const pub = await view(`/api/s/${t}`);
    expect(pub.headers['x-robots-tag']).toBe('noindex');
    expect(Object.keys(pub.json())).toEqual(['title', 'themeKey', 'doc', 'publishedAt', 'like', 'mailbox', 'assetUrls', 'videoUrls']);
    expect((pub.json().doc.pages as Pg[]).map(p => p.id)).toEqual(doc.pages.filter(p => !p.shareHidden).map(p => p.id));
    expect(pub.body).not.toContain(hidden);
    const img = await view(`/api/s/${t}/assets/${shown}`);
    expect([img.statusCode, img.headers['cache-control']]).toEqual([302, 'private, max-age=300']);
    expect((await view(`/api/s/${t}/assets/${hidden}`)).statusCode).toBe(404);

    expect((await put(call, id, 1, withTitle('Bản nháp', doc))).statusCode).toBe(200);
    expect(await status(call, id)).toMatchObject({ publishedVersion: 1, hasUnpublishedChanges: true });
    expect((await view(`/api/s/${t}`)).json().doc.cover.title).toBe('Bìa sách');
    expect((await call({ method: 'POST', url: `/api/books/${id}/share/publish` })).json()).toMatchObject({ publishedVersion: 2, hasUnpublishedChanges: false });
    expect((await view(`/api/s/${t}`)).json()).toMatchObject({ title: 'Bản nháp' });
  });

  it('auto-update republishes on every save (and restore)', async () => {
    const { call } = await signIn(app, 'a');
    const id = await createBook(call), t = token((await share(call, id, { enabled: true, autoUpdate: true })).json().url);
    await put(call, id, 1, withTitle('Một'));
    expect((await view(`/api/s/${t}`)).json().title).toBe('Một');
    expect(await status(call, id)).toMatchObject({ publishedVersion: 2, hasUnpublishedChanges: false });
    await put(call, id, 2, withTitle('Hai'));
    expect((await view(`/api/s/${t}`)).json().title).toBe('Hai');
    const [rev] = await revisions(id); // the autosave of 'Một'
    await call({ method: 'POST', url: `/api/books/${id}/revisions/${rev!.id}/restore` });
    expect((await view(`/api/s/${t}`)).json().title).toBe('Một');
  });

  it('off, rotated, deleted and unknown links are the same 404; turning it back on restores the link', async () => {
    const { call } = await signIn(app, 'a');
    const id = await createBook(call), url = (await share(call, id, { enabled: true })).json().url as string;
    const gone = async (u: string) => { const r = await view(`/api/s/${token(u)}`); return [r.statusCode, r.json().error.code]; };
    expect((await share(call, id, { enabled: false })).json()).toMatchObject({ enabled: false, url });
    expect(await gone(url)).toEqual([404, 'not_found']);
    expect((await share(call, id, { enabled: true })).json().url).toBe(url);
    expect((await view(`/api/s/${token(url)}`)).statusCode).toBe(200);
    const url2 = (await call({ method: 'POST', url: `/api/books/${id}/share/rotate` })).json().url as string;
    expect(url2).not.toBe(url);
    expect(await gone(url)).toEqual([404, 'not_found']);
    expect((await view(`/api/s/${token(url2)}`)).statusCode).toBe(200);
    await call({ method: 'DELETE', url: `/api/books/${id}` });
    expect(await gone(url2)).toEqual([404, 'not_found']);
    expect(await gone('/s/nope')).toEqual([404, 'not_found']);
    expect(await gone('/s/' + 'x'.repeat(22))).toEqual([404, 'not_found']);
  });

  it('owner routes need the owner: logged out → 401, another user → 404', async () => {
    const a = await signIn(app, 'a'), b = await signIn(app, 'b');
    const id = await createBook(a.call), t = token((await share(a.call, id, { enabled: true })).json().url);
    const routes = [['GET', ''], ['PUT', ''], ['POST', '/publish'], ['POST', '/rotate']] as const;
    for (const [method, sfx] of routes) {
      const url = `/api/books/${id}/share${sfx}`, payload = method === 'PUT' ? { enabled: false } : undefined;
      expect((await app.inject({ method, url, payload, headers: { origin: ORIGIN } })).statusCode).toBe(401);
      expect((await b.call({ method, url, payload })).statusCode).toBe(404);
    }
    for (const url of [`/api/books/${id}`, `/api/books/${id}/revisions`]) expect((await app.inject({ url })).statusCode).toBe(401);
    expect((await view(`/api/s/${t}`)).statusCode).toBe(200); // still shared, still the same token
  });
});
