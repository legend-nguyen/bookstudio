import { readFileSync } from 'node:fs';
import { eq, sql } from 'drizzle-orm';
import type { InjectOptions } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ALL_TABLES, bookStats, books, userLikeSets } from '../src/db/schema';
import { encodeLikes } from '../src/likes/cookie';
import { pruneLikeSets } from '../src/likes/likes';
import { ORIGIN, config, signIn, testApp, truncate, type TestApp } from './helpers';

const defaultDoc = () => JSON.parse(readFileSync(new URL('../../../fixtures/playroom-default.json', import.meta.url), 'utf8')) as unknown;

let app: TestApp;
beforeAll(async () => { app = await testApp(); });
afterAll(() => app.close());
beforeEach(() => truncate(app));

let ipSeq = 0; // rate limits live in the app's memory for the whole file: every browser gets its own IP unless a test shares one
/** A browser: its own bs_liked cookie jar, optionally a session (set/clear `session` to log in/out). */
function browser(session?: string, ip = `10.0.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}`) {
  const b = {
    session, liked: undefined as string | undefined,
    req: async (o: InjectOptions) => {
      const cookies: Record<string, string> = {};
      if (b.liked) cookies.bs_liked = b.liked;
      if (b.session) cookies.bs_session = b.session;
      const res = await app.inject({ ...o, cookies, remoteAddress: ip, headers: { origin: ORIGIN, ...o.headers } });
      const c = res.cookies.find(c => c.name === 'bs_liked');
      if (c) { expect([c.path, c.httpOnly, c.sameSite, c.maxAge]).toEqual(['/api/s', true, 'Lax', 400 * 86_400]); b.liked = c.value; }
      return res;
    },
    view: async (t: string) => (await b.req({ url: `/api/s/${t}` })).json().like,
    like: (t: string, liked = true) => b.req({ method: 'PUT', url: `/api/s/${t}/like`, payload: { liked } }),
  };
  return b;
}

/** A book of a fresh owner, shared; returns its id, token and the owner. */
async function sharedBook(sub = 'owner') {
  const owner = await signIn(app, sub);
  const id = (await owner.call({ method: 'POST', url: '/api/books', payload: { doc: defaultDoc() } })).json().id as string;
  const url = (await owner.call({ method: 'PUT', url: `/api/books/${id}/share`, payload: { enabled: true } })).json().url as string;
  return { id, token: url.split('/s/')[1]!, owner };
}
const count = async (id: string) => (await app.db.select().from(bookStats).where(eq(bookStats.bookId, id)))[0]!.likeCount;
const ok = async (res: Awaited<ReturnType<TestApp['inject']>>, body: object) => { expect([res.statusCode, res.json()]).toEqual([200, body]); };

describe('likes: accounts', () => {
  it('like/unlike sets the desired state (idempotent); the shelf and the book show the count', async () => {
    const { id, token, owner } = await sharedBook(), u = await signIn(app, 'u'), b = browser(u.token);
    expect(await b.view(token)).toEqual({ count: 0, liked: false, canToggle: true, reason: null });
    const res = await b.like(token);
    expect(res.headers['cache-control']).toBe('no-store');
    await ok(res, { count: 1, liked: true });
    await ok(await b.like(token), { count: 1, liked: true });
    expect(await b.view(token)).toEqual({ count: 1, liked: true, canToggle: true, reason: null });
    expect((await owner.call({ url: '/api/books' })).json()[0].likeCount).toBe(1);
    expect((await owner.call({ url: `/api/books/${id}` })).json().likeCount).toBe(1);
    await ok(await b.like(token, false), { count: 0, liked: false });
    await ok(await b.like(token, false), { count: 0, liked: false });
  });

  it('parallel PUTs from one account count once', async () => {
    const { id, token } = await sharedBook(), u = await signIn(app, 'u'), b = browser(u.token);
    await Promise.all(Array.from({ length: 8 }, () => b.like(token)));
    expect(await count(id)).toBe(1);
    expect((await app.db.select().from(userLikeSets))[0]!.bookIds).toEqual([id]);
    await Promise.all(Array.from({ length: 8 }, () => b.like(token, false)));
    expect(await count(id)).toBe(0);
  });

  it('one like per account across two browsers', async () => {
    const { id, token } = await sharedBook(), u = await signIn(app, 'u');
    for (const b of [browser(u.token), browser(u.token)]) await ok(await b.like(token), { count: 1, liked: true });
    expect(await count(id)).toBe(1);
    expect(await browser(u.token).view(token)).toMatchObject({ liked: true, count: 1 });
  });

  it('the owner only sees the count', async () => {
    const { token, owner } = await sharedBook(), b = browser(owner.token);
    expect(await b.view(token)).toEqual({ count: 0, liked: false, canToggle: false, reason: 'owner' });
    const res = await b.like(token);
    expect([res.statusCode, res.json().error.code]).toEqual([403, 'owner']);
  });

  it('a disabled or rotated share is the same 404', async () => {
    const { id, token, owner } = await sharedBook(), b = browser();
    await owner.call({ method: 'PUT', url: `/api/books/${id}/share`, payload: { enabled: false } });
    expect((await b.like(token)).statusCode).toBe(404);
    await owner.call({ method: 'PUT', url: `/api/books/${id}/share`, payload: { enabled: true } });
    await owner.call({ method: 'POST', url: `/api/books/${id}/share/rotate` });
    const res = await b.like(token);
    expect([res.statusCode, res.json().error.code]).toEqual([404, 'not_found']);
    expect(await count(id)).toBe(0);
  });

  it('account deletion takes its likes away; stats:maintain drops ids of deleted books', async () => {
    const x = await sharedBook('o1'), y = await sharedBook('o2'), u = await signIn(app, 'u'), b = browser(u.token);
    await b.like(x.token); await b.like(y.token); await browser().like(x.token);
    await app.db.delete(books).where(eq(books.id, y.id)); // hard delete: stats cascade, the id lingers in the array
    expect(await pruneLikeSets(app.db)).toBe(1);
    expect((await app.db.select().from(userLikeSets))[0]!.bookIds).toEqual([x.id]);
    expect((await u.call({ method: 'DELETE', url: '/api/me' })).statusCode).toBe(204);
    expect(await count(x.id)).toBe(1); // the anonymous like stays
    expect(await app.db.select().from(userLikeSets)).toEqual([]);
  });
});

describe('likes: anonymous browsers', () => {
  it('like, reload, unlike', async () => {
    const { id, token } = await sharedBook(), b = browser();
    await ok(await b.like(token), { count: 1, liked: true });
    await ok(await b.like(token), { count: 1, liked: true });
    expect(await b.view(token)).toEqual({ count: 1, liked: true, canToggle: true, reason: null });
    expect(await browser().view(token)).toEqual({ count: 1, liked: false, canToggle: true, reason: null });
    await ok(await b.like(token, false), { count: 0, liked: false });
    await ok(await b.like(token, false), { count: 0, liked: false });
    expect(await b.view(token)).toMatchObject({ liked: false });
    expect(await count(id)).toBe(0);
  });

  it('a tampered or foreign cookie cannot decrement (and is replaced)', async () => {
    const { id, token } = await sharedBook(), a = browser();
    await a.like(token);
    const [p, s] = a.liked!.split('.') as [string, string], payload = Buffer.from(p, 'base64url'); payload[1]! ^= 1;
    const forged = [`${payload.toString('base64url')}.${s}`, encodeLikes(new Map([[id, 1]]), 'another-secret-'.repeat(3))];
    for (const cookie of forged) {
      const b = browser(); b.liked = cookie;
      expect(await b.view(token)).toMatchObject({ liked: false });
      expect(b.liked).not.toBe(cookie); // replaced
      b.liked = cookie;
      await ok(await b.like(token, false), { count: 1, liked: false });
    }
    expect(await count(id)).toBe(1);
  });

  it('after logout a like that belongs to an account adds nothing; another account on that browser can still like', async () => {
    const { id, token } = await sharedBook(), u = await signIn(app, 'u'), v = await signIn(app, 'v'), b = browser(u.token);
    await b.like(token);
    b.session = undefined;
    expect(await b.view(token)).toEqual({ count: 1, liked: true, canToggle: false, reason: 'liked-with-account' });
    await ok(await b.like(token), { count: 1, liked: true });
    const res = await b.like(token, false);
    expect([res.statusCode, res.json().error.code]).toEqual([403, 'liked-with-account']);
    b.session = v.token;
    expect(await b.view(token)).toEqual({ count: 1, liked: false, canToggle: true, reason: null });
    await ok(await b.like(token), { count: 2, liked: true });
    expect(await count(id)).toBe(2);
    // unliking with the account frees the browser again
    await b.like(token, false); b.session = undefined;
    expect(await b.view(token)).toEqual({ count: 1, liked: false, canToggle: true, reason: null });
  });

  it('login merge: an anonymous like joins the account; one the account already has stays counted (never subtracts)', async () => {
    const x = await sharedBook('o1'), y = await sharedBook('o2'), u = await signIn(app, 'u');
    await browser(u.token).like(y.token); // the account liked y elsewhere
    const b = browser();
    await b.like(x.token); await b.like(y.token);
    expect([await count(x.id), await count(y.id)]).toEqual([1, 2]);
    b.session = u.token; // logs in on this browser
    expect(await b.view(x.token)).toEqual({ count: 1, liked: true, canToggle: true, reason: null });
    expect([await count(x.id), await count(y.id)]).toEqual([1, 2]); // y: the same person twice, kept (see merge)
    expect(new Set((await app.db.select().from(userLikeSets))[0]!.bookIds)).toEqual(new Set([x.id, y.id]));
    b.session = undefined;
    for (const t of [x.token, y.token]) expect(await b.view(t)).toMatchObject({ liked: true, reason: 'liked-with-account' });
    b.session = u.token;
    await ok(await b.like(y.token, false), { count: 1, liked: false });
  });

  it('two parallel requests with the same pre-login cookie merge once and subtract nothing', async () => {
    const { id, token } = await sharedBook(), u = await signIn(app, 'u'), b = browser();
    await b.like(token);
    b.session = u.token;
    await Promise.all([b.view(token), b.view(token)]); // both carry the flag-1 cookie
    expect(await count(id)).toBe(1);
    expect((await app.db.select().from(userLikeSets))[0]!.bookIds).toEqual([id]);
  });

  it('100 anonymous likes add no rows anywhere', async () => {
    const { id, token } = await sharedBook();
    const rows = async () => Object.fromEntries(await Promise.all(ALL_TABLES.map(async t =>
      [t, Number((await app.db.execute<{ n: string }>(sql.raw(`select count(*) as n from ${t}`))).rows[0]!.n)])));
    const before = await rows();
    for (let i = 0; i < 100; i++) expect((await browser().like(token)).statusCode).toBe(200);
    expect(await rows()).toEqual(before);
    expect(await count(id)).toBe(100);
  });
});

describe('likes: rate limits (memory only)', () => {
  it('20 PUTs per minute per IP', async () => {
    const { token } = await sharedBook(), ip = '10.9.9.1';
    for (let i = 0; i < 20; i++) expect((await browser(undefined, ip).like(token)).statusCode).toBe(200);
    const res = await browser(undefined, ip).like(token);
    expect([res.statusCode, res.json().error.code]).toEqual([429, 'too_many']);
  });

  it('behind a proxy (Vercel) the client is x-forwarded-for, not the shared socket address', async () => {
    const { token } = await sharedBook(), proxy = '10.9.9.2';
    const like = (client: string) => browser(undefined, proxy).req({ method: 'PUT', url: `/api/s/${token}/like`, payload: { liked: true }, headers: { 'x-forwarded-for': client } });
    for (let i = 0; i < 20; i++) expect((await like('203.0.113.1')).statusCode).toBe(200);
    expect((await like('203.0.113.1')).statusCode).toBe(429);
    expect((await like('203.0.113.2')).statusCode).toBe(200);
  });

  it('5 like→unlike flips per IP per book per hour, replayed cookies included', async () => {
    const { id, token } = await sharedBook(), b = browser();
    let liked = '';
    for (let i = 0; i < 5; i++) { await b.like(token); liked = b.liked!; await ok(await b.like(token, false), { count: 0, liked: false }); }
    await b.like(token);
    const res = await b.like(token, false);
    expect([res.statusCode, res.json().error.code]).toEqual([429, 'too_many']);
    b.liked = liked; // a replayed old cookie cannot drain the count either
    expect((await b.like(token, false)).statusCode).toBe(429);
    expect(await count(id)).toBe(1);
  });
});

it('LIKE_COOKIE_SECRET is part of the validated config', () => expect(config.LIKE_COOKIE_SECRET.length).toBeGreaterThanOrEqual(32));
