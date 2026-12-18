import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { gcAudio } from '../src/audio';
import { audioTracks, books, bookShares } from '../src/db/schema';
import { buildApp } from '../src/app';
import { config, signIn, truncate, type Caller, type TestApp } from './helpers';
import { memoryStorage } from './memStorage';

const fixture = () => JSON.parse(readFileSync(new URL('../../../fixtures/playroom-default.json', import.meta.url), 'utf8')) as { pages: object[] } & Record<string, unknown>;
const MP3 = 'audio/mpeg';
/** A fake mp3 of n bytes (ID3 header), unique per seed. */
const mp3 = (n = 4096, seed = 0) => { const b = new Uint8Array(n); b.set([0x49, 0x44, 0x33, 4, 0]); b[n - 1] = seed; return b; };
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const meta = (b: Uint8Array, o: object = {}) => ({ sha256: sha(b), bytes: b.length, mime: MP3, durationMs: 180_000, title: 'Bài hát', artist: 'Ca sĩ', ...o });

let app: TestApp, mem: ReturnType<typeof memoryStorage>;
// a fresh app per test: the upload rate limit (30/min per IP) would otherwise carry over
beforeEach(async () => { mem = memoryStorage(); app = await buildApp(config, { storage: mem.storage }); await truncate(app); });
afterEach(() => app.close());

const start = (call: Caller, b: Uint8Array, o: object = {}) => call({ method: 'POST', url: '/api/audio/uploads', payload: meta(b, o) });
const complete = (call: Caller, id: string) => call({ method: 'POST', url: `/api/audio/${id}/complete` });
/** The whole browser flow: start → PUT to the bucket → complete. */
async function upload(call: Caller, b = mp3(), o: object = {}) {
  const r = await start(call, b, o);
  expect(r.statusCode).toBe(201);
  const { id, uploadUrl, headers } = r.json();
  mem.put(uploadUrl, b, headers['Content-Type']);
  expect((await complete(call, id)).statusCode).toBe(200);
  return id as string;
}
const patch = (call: Caller, id: string, body: object) => call({ method: 'PATCH', url: `/api/audio/${id}`, payload: body });
const docWith = (ref: string) => { const d = fixture(); d.music = { playlist: ['gen:musicbox', ref] }; d.pages[1] = { ...d.pages[1], music: ref }; return d; };
const createBook = async (call: Caller, doc: unknown) => (await call({ method: 'POST', url: '/api/books', payload: { doc } })).json().id as string;

describe('upload', () => {
  it('start → PUT → complete → listed, with usage; the URL signs the cache headers', async () => {
    const { call } = await signIn(app, 'a');
    const b = mp3();
    const r = (await start(call, b)).json();
    expect(r.uploadUrl).toMatch(/^https:\/\/bucket\.test\/audio\/[0-9a-f-]+\/[0-9a-f]{64}\.mp3/);
    expect(r.headers).toEqual({ 'Content-Type': MP3, 'Cache-Control': 'private, max-age=31536000, immutable' });
    mem.put(r.uploadUrl, b, MP3);
    expect((await complete(call, r.id)).json()).toMatchObject({ ref: `audio:${r.id}`, status: 'ready', rightsConfirmed: false, title: 'Bài hát' });
    const list = (await call({ url: '/api/audio' })).json();
    expect(list.tracks).toHaveLength(1);
    expect(list.used).toEqual({ count: 1, bytes: b.length });
    const [row] = await app.db.select().from(audioTracks);
    expect(Object.keys(row!)).not.toContain('data'); // metadata only
  });

  it('per-track limits and formats', async () => {
    const { call } = await signIn(app, 'a');
    expect((await start(call, mp3(), { bytes: 15 * 1024 * 1024 + 1 })).statusCode).toBe(413);
    expect((await start(call, mp3(), { durationMs: 10 * 60_000 + 1 })).statusCode).toBe(413);
    expect((await start(call, mp3(), { mime: 'audio/wav' })).statusCode).toBe(400);
    expect((await start(call, mp3(), { title: '' })).statusCode).toBe(400);
  });

  it('quota: 10 tracks, 100 MB, pending ones included, also for parallel uploads', async () => {
    const { call } = await signIn(app, 'a');
    const rs = await Promise.all(Array.from({ length: 12 }, (_, i) => start(call, mp3(4096, i))));
    expect(rs.filter(r => r.statusCode === 201)).toHaveLength(10);
    expect(rs.filter(r => r.statusCode === 413).map(r => r.json().error.code)).toEqual(['audio_quota', 'audio_quota']);
    await truncate(app);
    const { call: c2 } = await signIn(app, 'b'), big = 15 * 1024 * 1024;
    for (let i = 0; i < 6; i++) expect((await start(c2, mp3(64, i), { bytes: big })).statusCode).toBe(201); // 90 MB
    expect((await start(c2, mp3(64, 9), { bytes: 11 * 1024 * 1024 })).statusCode).toBe(413);
    expect((await start(c2, mp3(64, 9), { bytes: 10 * 1024 * 1024 })).statusCode).toBe(201);
  });

  it('dedupe: a ready sha256 answers existing; an unfinished one is reissued', async () => {
    const { call } = await signIn(app, 'a'), b = mp3();
    const first = (await start(call, b)).json(), again = await start(call, b);
    expect(again.json().id).toBe(first.id); // pending: same row, new URL
    mem.put(first.uploadUrl, b, MP3); await complete(call, first.id);
    expect((await start(call, b)).json()).toEqual({ id: first.id, existing: true });
    expect(await app.db.select().from(audioTracks)).toHaveLength(1);
  });

  it('complete rejects a wrong size, type, magic or a missing object: row and object go', async () => {
    const { call } = await signIn(app, 'a');
    const wav = new Uint8Array(4096); wav.set([...'RIFF'].map(c => c.charCodeAt(0))); wav.set([...'WAVE'].map(c => c.charCodeAt(0)), 8);
    const cases: [Uint8Array, Uint8Array, string][] = [[mp3(), mp3(4000), MP3], [mp3(4096, 1), mp3(4096, 1), 'audio/ogg'], [wav, wav, MP3]];
    for (const [declared, sent, type] of cases) {
      const r = (await start(call, declared)).json();
      mem.put(r.uploadUrl, sent, type);
      const res = await complete(call, r.id);
      expect(res.statusCode).toBe(422);
      expect(mem.objects.size).toBe(0);
    }
    const r = (await start(call, mp3(4096, 2))).json();
    expect((await complete(call, r.id)).statusCode).toBe(422); // nothing was PUT
    expect(await app.db.select().from(audioTracks)).toHaveLength(0);
  });

  it('503 without a bucket', async () => {
    const bare = await buildApp(config, { storage: null });
    try {
      const { call } = await signIn(bare, 'a');
      expect((await start(call, mp3())).statusCode).toBe(503);
    } finally { await bare.close(); }
  });
});

describe('ownership and books', () => {
  it('only the owner sees, edits, plays or deletes a track; books only take the owner\'s ready tracks', async () => {
    const a = await signIn(app, 'a'), b = await signIn(app, 'b');
    const id = await upload(a.call);
    for (const req of [{ url: `/api/audio/${id}/url` }, { method: 'PATCH' as const, url: `/api/audio/${id}`, payload: { title: 'x' } }, { method: 'DELETE' as const, url: `/api/audio/${id}` }, { method: 'POST' as const, url: `/api/audio/${id}/complete` }])
      expect((await b.call(req)).statusCode).toBe(404);
    expect((await a.call({ url: `/api/audio/${id}/url` })).json()).toMatchObject({ url: expect.stringContaining('bucket.test'), title: 'Bài hát' });
    const playlist = async (bookId: string) => (await app.db.select().from(books).where(eq(books.id, bookId)))[0]!.doc.music!.playlist;
    // another account's or a pending track is dropped, not refused (a refused save would stop saving for good)
    expect(await playlist(await createBook(b.call, docWith(`audio:${id}`)))).toEqual(['gen:musicbox']);
    const pending = (await start(a.call, mp3(4096, 5))).json().id;
    expect(await playlist(await createBook(a.call, docWith(`audio:${pending}`)))).toEqual(['gen:musicbox']);
    expect(await playlist(await createBook(a.call, docWith(`audio:${id}`)))).toEqual(['gen:musicbox', `audio:${id}`]);
    expect((await a.call({ method: 'POST', url: '/api/books', payload: { doc: docWith('local:6f1c1f00-0000-4000-8000-000000000000') } })).statusCode).toBe(201);
    // an import keeps own songs and drops anyone else's
    expect(await playlist((await b.call({ method: 'POST', url: '/api/import', payload: { doc: docWith(`audio:${id}`) } })).json().id)).toEqual(['gen:musicbox']);
  });

  it('PATCH sets and clears rights, gain, title', async () => {
    const { call } = await signIn(app, 'a'), id = await upload(call);
    expect((await patch(call, id, { rightsConfirmed: true, gainDb: -3.5, title: 'Mới', artist: '' })).json()).toMatchObject({ rightsConfirmed: true, gainDb: -3.5, title: 'Mới', artist: null });
    expect((await patch(call, id, { rightsConfirmed: false })).json().rightsConfirmed).toBe(false);
    expect((await patch(call, id, { gainDb: 40 })).statusCode).toBe(400);
  });

  it('delete strips the ref from the owner\'s books and published copies (version + 1) and the object', async () => {
    const { call } = await signIn(app, 'a'), id = await upload(call), ref = `audio:${id}`;
    await patch(call, id, { rightsConfirmed: true });
    const book = await createBook(call, docWith(ref));
    await call({ method: 'PUT', url: `/api/books/${book}/share`, payload: { enabled: true } });
    expect((await call({ url: `/api/audio/${id}/usage` })).json()).toEqual([{ bookId: book, title: expect.any(String), where: ['danh sách phát', 'trang 2'] }]);
    expect((await call({ method: 'DELETE', url: `/api/audio/${id}` })).statusCode).toBe(204);
    const [b] = await app.db.select().from(books), [s] = await app.db.select().from(bookShares);
    expect(b!.version).toBe(2);
    for (const d of [b!.doc, s!.publishedDoc!]) { expect(JSON.stringify(d)).not.toContain(ref); expect(d.music!.playlist).toEqual(['gen:musicbox']); }
    expect(mem.objects.size).toBe(0);
    // another device's copy still names the deleted song: saving it (and keeping it as a revision) must not fail
    expect((await call({ method: 'POST', url: `/api/books/${book}/revisions`, payload: { doc: docWith(ref) } })).statusCode).toBe(201);
    const put = await call({ method: 'PUT', url: `/api/books/${book}`, headers: { 'if-match': '2' }, payload: { doc: docWith(ref) } });
    expect(put.statusCode).toBe(200);
    const [after] = await app.db.select().from(books);
    expect(after!.doc.music!.playlist).toEqual(['gen:musicbox']);
  });
});

describe('share-link playback', () => {
  it('404 unless shared, ready, rights confirmed and in the published copy; publish leaves unconfirmed songs out', async () => {
    const { call } = await signIn(app, 'a'), id = await upload(call), ref = `audio:${id}`;
    const book = await createBook(call, docWith(ref));
    const token = (await call({ method: 'PUT', url: `/api/books/${book}/share`, payload: { enabled: true } })).json().url.split('/s/')[1];
    const url = () => app.inject({ url: `/api/s/${token}/audio/${id}/url` });
    const published = async () => JSON.stringify((await app.db.select().from(bookShares))[0]!.publishedDoc);

    expect(await published()).not.toContain(ref); // rights not confirmed at publish time
    expect((await url()).statusCode).toBe(404);
    await patch(call, id, { rightsConfirmed: true });
    expect((await url()).statusCode).toBe(404); // still not in the published copy
    await call({ method: 'POST', url: `/api/books/${book}/share/publish` });
    expect(await published()).toContain(ref);
    const ok = await url();
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toMatchObject({ title: 'Bài hát', url: expect.stringContaining(`audio/`) });
    expect((await url()).json().url).toBe(ok.json().url); // same URL within the hour

    await patch(call, id, { rightsConfirmed: false });
    expect((await url()).statusCode).toBe(404);
    await patch(call, id, { rightsConfirmed: true });
    await call({ method: 'PUT', url: `/api/books/${book}/share`, payload: { enabled: false } });
    expect((await url()).statusCode).toBe(404);
  });

  it('publish drops device-local guest songs', async () => {
    const { call } = await signIn(app, 'a'), local = 'local:6f1c1f00-0000-4000-8000-000000000000';
    const book = await createBook(call, docWith(local));
    await call({ method: 'PUT', url: `/api/books/${book}/share`, payload: { enabled: true } });
    expect(await published()).not.toContain('local:');
    async function published() { return JSON.stringify((await app.db.select().from(bookShares))[0]!.publishedDoc); }
  });
});

describe('maintenance', () => {
  it('audio:gc removes stale pending uploads and orphan objects, keeps the rest', async () => {
    const { call } = await signIn(app, 'a'), ready = await upload(call);
    const stale = (await start(call, mp3(4096, 7))).json(); mem.put(stale.uploadUrl, mp3(4096, 7), MP3);
    const fresh = (await start(call, mp3(4096, 8))).json();
    await app.db.update(audioTracks).set({ createdAt: sql`now() - interval '2 hours'` }).where(eq(audioTracks.id, stale.id));
    mem.objects.set('audio/someone/orphan.mp3', { bytes: mp3(), type: MP3 });
    expect(await gcAudio(app.db, mem.storage)).toEqual({ pending: 1, orphans: 1 });
    expect((await app.db.select({ id: audioTracks.id }).from(audioTracks)).map(r => r.id).sort()).toEqual([ready, fresh.id].sort());
    expect([...mem.objects.keys()]).toHaveLength(1);
  });

  it('account deletion deletes the user\'s objects', async () => {
    const a = await signIn(app, 'a'), b = await signIn(app, 'b');
    await upload(a.call); await upload(b.call, mp3(4096, 3));
    expect((await a.call({ method: 'DELETE', url: '/api/me' })).statusCode).toBe(204);
    expect([...mem.objects.keys()].every(k => k.startsWith(`audio/${b.id}/`))).toBe(true);
    expect(mem.objects.size).toBe(1);
  });
});

describe('voice notes', () => {
  const VOICE = { kind: 'voice', durationMs: 30_000, title: 'Lời nhắn', peaks: Array(64).fill(500) };
  const voiceDoc = (ref: string) => { const d = fixture(); d.pages[1] = { ...d.pages[1], elements: [{ id: 'v1', type: 'voice', x: 0, y: 0, w: 340, h: 96, src: ref, style: 'bubble', color: '#F4C84A' }] }; return d; };

  it('go under voice/, keep peaks, are listed apart and counted against their own quota', async () => {
    const { call } = await signIn(app, 'a');
    await upload(call); // one song does not count against voice
    const r = (await start(call, mp3(4096, 1), VOICE)).json();
    expect(r.uploadUrl).toMatch(/^https:\/\/bucket\.test\/voice\/[0-9a-f-]+\//);
    mem.put(r.uploadUrl, mp3(4096, 1), MP3); await complete(call, r.id);
    const v = (await call({ url: '/api/audio?kind=voice' })).json();
    expect(v.tracks).toHaveLength(1); expect(v.tracks[0]).toMatchObject({ kind: 'voice', peaks: VOICE.peaks });
    expect(v.used.count).toBe(1);
    expect((await call({ url: '/api/audio' })).json().tracks).toHaveLength(1); // music only
    expect((await start(call, mp3(64, 2), { ...VOICE, bytes: 2 * 1024 * 1024 + 1 })).statusCode).toBe(413);
    expect((await start(call, mp3(64, 2), { ...VOICE, durationMs: 120_001 })).statusCode).toBe(413);
    expect((await start(call, mp3(64, 2), { ...VOICE, peaks: [1, 2] })).statusCode).toBe(400);
    const big = { ...VOICE, bytes: 2 * 1024 * 1024 }; // 30 MB: 14 more 2 MB clips fit next to the first, the 15th does not
    for (let i = 0; i < 14; i++) expect((await start(call, mp3(64, 10 + i), big)).statusCode).toBe(201);
    expect((await start(call, mp3(64, 30), big)).json().error.code).toBe('audio_quota');
  });

  it('play on a share link once the recorder\'s checkbox confirmed them, only while the published copy references them', async () => {
    const { call } = await signIn(app, 'a'), id = await upload(call, mp3(4096, 1), VOICE), ref = `audio:${id}`;
    const book = await createBook(call, voiceDoc(ref));
    const token = (await call({ method: 'PUT', url: `/api/books/${book}/share`, payload: { enabled: true } })).json().url.split('/s/')[1];
    const url = () => app.inject({ url: `/api/s/${token}/audio/${id}/url` });
    // `kind: 'voice'` alone is the client's word: unconfirmed, it stays out of the published copy
    expect(JSON.stringify((await app.db.select().from(bookShares))[0]!.publishedDoc)).not.toContain(ref);
    expect((await url()).statusCode).toBe(404);
    expect((await start(call, mp3(4096, 1), { ...VOICE, rightsConfirmed: true })).json()).toMatchObject({ id, existing: true }); // same bytes, now confirmed
    await call({ method: 'POST', url: `/api/books/${book}/share/publish` });
    expect(JSON.stringify((await app.db.select().from(bookShares))[0]!.publishedDoc)).toContain(ref);
    expect((await url()).statusCode).toBe(200);
    await call({ method: 'PUT', url: `/api/books/${book}`, payload: { doc: fixture() }, headers: { 'if-match': '1' } });
    await call({ method: 'POST', url: `/api/books/${book}/share/publish` });
    expect((await url()).statusCode).toBe(404);
  });

  it('gc sweeps orphan voice objects; account deletion removes voice/', async () => {
    const { call } = await signIn(app, 'a');
    await upload(call, mp3(4096, 1), VOICE);
    mem.objects.set('voice/someone/orphan.webm', { bytes: mp3(), type: 'audio/webm' });
    expect(await gcAudio(app.db, mem.storage)).toEqual({ pending: 0, orphans: 1 });
    expect(mem.objects.size).toBe(1);
    expect((await call({ method: 'DELETE', url: '/api/me' })).statusCode).toBe(204);
    expect(mem.objects.size).toBe(0);
  });
});
