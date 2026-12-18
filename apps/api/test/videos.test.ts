import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { bookShares, videoClips } from '../src/db/schema';
import { gcVideos } from '../src/videos';
import { config, signIn, truncate, type Caller, type TestApp } from './helpers';
import { memoryStorage } from './memStorage';

const fixture = () => JSON.parse(readFileSync(new URL('../../../fixtures/playroom-default.json', import.meta.url), 'utf8')) as { pages: { elements: object[] }[] } & Record<string, unknown>;
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const MB = 1024 * 1024;
/** ISO-BMFF bytes: ftyp, moov/mvhd (timescale 1000, `ms`), then an mdat of padding; `moovLast` = not fast-start. */
function mp4(ms: number, o: { n?: number; seed?: number; moovLast?: boolean; brand?: string } = {}) {
  const box = (type: string, body: Uint8Array) => { const b = new Uint8Array(8 + body.length), v = new DataView(b.buffer); v.setUint32(0, b.length); b.set([...type].map(c => c.charCodeAt(0)), 4); b.set(body, 8); return b; };
  const mvhd = new Uint8Array(100), mv = new DataView(mvhd.buffer); mv.setUint32(12, 1000); mv.setUint32(16, ms);
  const ftyp = box(o.brand ?? 'ftyp', new TextEncoder().encode('isom\0\0\x02\0isomavc1')), moov = box('moov', box('mvhd', mvhd));
  const mdat = box('mdat', new Uint8Array(Math.max(0, (o.n ?? 8192) - ftyp.length - moov.length - 8)).fill(o.seed ?? 0));
  const parts = o.moovLast ? [ftyp, mdat, moov] : [ftyp, moov, mdat], out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0));
  parts.reduce((at, p) => (out.set(p, at), at + p.length), 0); return out;
}
/** A ready poster image of the user (status set directly: the image flow has its own tests). */
let posters = 0;
async function poster(call: Caller) {
  const b = new Uint8Array([posters >> 8, posters++ & 255]), r = await call({ method: 'POST', url: '/api/assets/uploads', payload: { sourceSha256: sha(b), sha256: sha(b), bytes: 2048, thumbBytes: 1024, width: 1280, height: 720 } });
  expect(r.statusCode).toBe(201);
  const id = r.json().id as string;
  await app.db.execute(sql`update assets set status = 'ready' where id = ${id}`);
  return id;
}
const meta = (b: Uint8Array, posterAssetId: string, o: object = {}) => ({ sha256: sha(b), sourceSha256: sha(b), bytes: b.length, durationMs: 20_000, hasAudio: true, posterAssetId, width: 1280, height: 720, ...o });

let app: TestApp, mem: ReturnType<typeof memoryStorage>;
beforeEach(async () => { mem = memoryStorage(); app = await buildApp(config, { storage: mem.storage }); await truncate(app); });
afterEach(() => app.close());

const start = async (call: Caller, b: Uint8Array, o: object = {}) => call({ method: 'POST', url: '/api/videos/uploads', payload: meta(b, await poster(call), o) });
const complete = (call: Caller, id: string) => call({ method: 'POST', url: `/api/videos/${id}/complete` });
async function upload(call: Caller, b = mp4(20_000), put: Uint8Array = b) {
  const r = await start(call, b);
  expect(r.statusCode, r.body).toBe(201);
  mem.put(r.json().uploadUrl, put, r.json().headers['Content-Type']);
  return { id: r.json().id as string, done: await complete(call, r.json().id) };
}
const docWith = (ref: string, posterId = '') => { const d = fixture(); d.pages[1]!.elements.push({ id: 'v1', type: 'video', src: ref, poster: posterId && 'asset:' + posterId, radius: 16, x: 10, y: 10, w: 400, h: 225, rot: 0, opacity: 1, anim: 'none' }); return d; };
const createBook = async (call: Caller, doc: unknown) => (await call({ method: 'POST', url: '/api/books', payload: { doc } })).json().id as string;

describe('upload', () => {
  it('start → PUT → complete: listed with usage, the duration read from mvhd, signed headers', async () => {
    const { id: user, call } = await signIn(app, 'a');
    const { id, done } = await upload(call, mp4(19_960));
    expect(done.statusCode).toBe(200);
    expect(done.json()).toMatchObject({ ref: `video:${id}`, durationMs: 19_960, rightsConfirmed: false, url: expect.stringContaining(`video/${user}/${id}.mp4`) });
    const list = (await call({ url: '/api/videos' })).json();
    expect(list.clips).toHaveLength(1);
    expect(list.used).toEqual({ count: 1, bytes: 8192 });
    expect(list.limits).toEqual({ count: 10, bytes: 150 * MB });
  });

  it('per-clip limits, poster ownership', async () => {
    const { call } = await signIn(app, 'a'), b = mp4(1000);
    expect((await start(call, b, { bytes: 15 * MB + 1 })).statusCode).toBe(413);
    expect((await start(call, b, { durationMs: 30_501 })).statusCode).toBe(413);
    expect((await start(call, b, { width: 1920, height: 1080 })).statusCode).toBe(400);
    expect((await start(call, b, { width: 720, height: 1280 })).statusCode).toBe(201); // portrait 720p
    const other = await signIn(app, 'b');
    expect((await call({ method: 'POST', url: '/api/videos/uploads', payload: meta(mp4(1000, { seed: 1 }), await poster(other.call)) })).statusCode).toBe(400);
  });

  it('quota: 10 clips per account, also under parallel starts', async () => {
    const { call } = await signIn(app, 'a');
    const rs = await Promise.all(Array.from({ length: 12 }, (_, i) => start(call, mp4(1000, { seed: i }))));
    expect(rs.filter(r => r.statusCode === 201)).toHaveLength(10);
    expect(rs.filter(r => r.statusCode === 413).map(r => r.json().error.code)).toEqual(['video_quota', 'video_quota']);
  });

  it('quota: 150 MB per account (10 × the 15 MB clip cap fits exactly)', async () => {
    const { call } = await signIn(app, 'a');
    for (let i = 0; i < 10; i++) expect((await start(call, mp4(1000, { seed: i }), { bytes: 15 * MB })).statusCode, `clip ${i}`).toBe(201);
    expect((await call({ url: '/api/videos' })).json().used).toEqual({ count: 10, bytes: 150 * MB }); // pending uploads count
    expect((await start(call, mp4(1000, { seed: 99 }), { bytes: 1000 })).json().error.code).toBe('video_quota');
  });

  it('the same clip twice is the same clip', async () => {
    const { call } = await signIn(app, 'a'), b = mp4(5000);
    const { id } = await upload(call, b);
    expect((await start(call, b)).json()).toEqual({ id, existing: true });
  });
});

describe('complete() checks the bytes in the bucket', () => {
  for (const [name, bytes] of [
    ['not an MP4 (no ftyp)', mp4(5000, { brand: 'free' })],
    ['longer than 30.5 s in mvhd', mp4(31_000)],
    ['moov not in the first 512 KB', mp4(5000, { n: 600 * 1024, moovLast: true })],
  ] as const) it(name + ' → 422, row and object gone', async () => {
    const { call } = await signIn(app, 'a');
    const { done } = await upload(call, bytes);
    expect(done.statusCode).toBe(422);
    expect(done.json().error.code).toBe('bad_upload');
    expect(await app.db.select().from(videoClips)).toHaveLength(0);
    expect([...mem.objects.keys()].filter(k => k.startsWith('video/'))).toEqual([]);
  });

  it('a size different from the declared one → 422', async () => {
    const { call } = await signIn(app, 'a'), b = mp4(5000);
    expect((await upload(call, b, b.slice(0, -1))).done.statusCode).toBe(422);
  });
});

describe('refs', () => {
  it('a book keeps only its owner\'s ready clips; GET returns signed videoUrls', async () => {
    const { call } = await signIn(app, 'a'), { id } = await upload(call);
    const ghost = '00000000-0000-4000-8000-000000000000', d = docWith(`video:${id}`);
    d.pages[2]!.elements.push({ ...(d.pages[1]!.elements.at(-1) as object), id: 'v2', src: `video:${ghost}` });
    const book = await createBook(call, d), r = (await call({ url: `/api/books/${book}` })).json();
    const srcs = JSON.stringify(r.doc);
    expect(srcs).toContain(`video:${id}`);
    expect(srcs).not.toContain(ghost); // the element went with it
    expect(Object.keys(r.videoUrls)).toEqual([id]);
  });

  it('DELETE removes the object, the refs in draft + published copy, and the unused poster', async () => {
    const { call } = await signIn(app, 'a'), { id } = await upload(call);
    await call({ method: 'PATCH', url: `/api/videos/${id}`, payload: { rightsConfirmed: true } });
    const [clip] = await app.db.select().from(videoClips);
    const book = await createBook(call, docWith(`video:${id}`));
    await call({ method: 'PUT', url: `/api/books/${book}/share`, payload: { enabled: true } });
    expect(JSON.stringify((await app.db.select().from(bookShares))[0]!.publishedDoc)).toContain(`video:${id}`);
    const before = (await call({ url: `/api/books/${book}` })).json().version;

    expect((await call({ method: 'DELETE', url: `/api/videos/${id}` })).statusCode).toBe(204);
    const after = (await call({ url: `/api/books/${book}` })).json();
    expect(JSON.stringify(after.doc)).not.toContain('video:');
    expect(after.version).toBe(before + 1);
    expect(JSON.stringify((await app.db.select().from(bookShares))[0]!.publishedDoc)).not.toContain('video:');
    expect(mem.objects.has(clip!.storageKey)).toBe(false);
    expect((await app.db.execute(sql`select id from assets where id = ${clip!.posterAssetId}`)).rows).toHaveLength(0);
  });
});

describe('share links', () => {
  it('publish leaves out clips without the rights box; videoUrls only for confirmed clips in the published copy', async () => {
    const { call } = await signIn(app, 'a'), { id } = await upload(call);
    const book = await createBook(call, docWith(`video:${id}`));
    const token = (await call({ method: 'PUT', url: `/api/books/${book}/share`, payload: { enabled: true } })).json().url.split('/s/')[1];
    const pub = async () => (await app.inject({ url: `/api/s/${token}` })).json();
    expect(JSON.stringify((await pub()).doc)).not.toContain('video:');
    expect((await pub()).videoUrls).toEqual({});

    await call({ method: 'PATCH', url: `/api/videos/${id}`, payload: { rightsConfirmed: true } });
    await call({ method: 'POST', url: `/api/books/${book}/share/publish` });
    expect(Object.keys((await pub()).videoUrls)).toEqual([id]);

    await call({ method: 'PATCH', url: `/api/videos/${id}`, payload: { rightsConfirmed: false } });
    expect((await pub()).videoUrls).toEqual({}); // withdrawn rights stop playback before the next publish
  });
});

describe('gc', () => {
  it('stale pending rows and orphan objects under video/', async () => {
    const { call } = await signIn(app, 'a');
    const r = await start(call, mp4(5000));
    await app.db.execute(sql`update video_clips set created_at = now() - interval '2 hours' where id = ${r.json().id}`);
    mem.objects.set('video/x/orphan.mp4', { bytes: new Uint8Array(1), type: 'video/mp4', at: Date.now() - 2 * 3_600_000 });
    const { id } = await upload(call, mp4(5000, { seed: 7 }));
    expect(await gcVideos(app.db, mem.storage)).toEqual({ pending: 1, orphans: 1 });
    expect((await app.db.select().from(videoClips)).map(v => v.id)).toEqual([id]);
  });
});
