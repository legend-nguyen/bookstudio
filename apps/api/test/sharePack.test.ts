// Phase 16: share-link password + expiry gate, unlock cookie, brute-force limit, view counter.
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { eq, sql } from 'drizzle-orm';
import type { InjectOptions } from 'fastify';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ALL_TABLES, bookShares, bookStats } from '../src/db/schema';
import { decodeViewed, encodeUnlock, encodeViewed, hourNow, MAX_VIEWED, takeView, tokenHash, unlockCookie, unlockValid } from '../src/shareCookies';
import { ORIGIN, signIn, testApp, truncate, type TestApp } from './helpers';

const defaultDoc = () => JSON.parse(readFileSync(new URL('../../../fixtures/playroom-default.json', import.meta.url), 'utf8')) as { cover: { title: string } };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1';
const TITLE = 'Sách bí mật của Bống';

let app: TestApp;
beforeAll(async () => { app = await testApp(); });
afterAll(() => app.close());
beforeEach(() => truncate(app));

let ipSeq = 0;
/** A browser with its own cookie jar (all cookies, as a browser would send them to /api/s). */
function browser(session?: string, ip = `10.1.${(ipSeq >> 8) & 255}.${ipSeq++ & 255}`, ua = UA) {
  const jar: Record<string, string> = session ? { bs_session: session } : {};
  const req = async (o: InjectOptions) => {
    const res = await app.inject({ ...o, cookies: { ...jar }, remoteAddress: ip, headers: { origin: ORIGIN, 'user-agent': ua, ...o.headers } });
    for (const c of res.cookies) jar[c.name] = c.value;
    return res;
  };
  return { jar, req, unlock: (t: string, password: string) => req({ method: 'POST', url: `/api/s/${t}/unlock`, payload: { password } }), view: (t: string) => req({ method: 'POST', url: `/api/s/${t}/view` }) };
}

async function sharedBook(share: object = {}) {
  const owner = await signIn(app, 'owner'), doc = defaultDoc();
  doc.cover.title = TITLE;
  const id = (await owner.call({ method: 'POST', url: '/api/books', payload: { doc } })).json().id as string;
  const put = (body: object) => owner.call({ method: 'PUT', url: `/api/books/${id}/share`, payload: body });
  const st = (await put({ enabled: true, guestbookEnabled: true, ...share })).json();
  return { id, owner, put, token: (st.url as string).split('/s/')[1]!, st };
}

/** Every visitor route of a share, as a signed-in non-owner would call it. */
const ROUTES = (t: string): InjectOptions[] => [
  { url: `/api/s/${t}` },
  { url: `/api/s/${t}/guestbook` },
  { url: `/api/s/${t}/messages/mine` },
  { method: 'POST', url: `/api/s/${t}/messages`, payload: { body: 'Xin chào' } },
  { method: 'PUT', url: `/api/s/${t}/like`, payload: { liked: true } },
  { url: `/api/s/${t}/audio/${randomUUID()}/url` },
  { url: `/api/s/${t}/assets/${randomUUID()}` },
  { method: 'POST', url: `/api/s/${t}/view` },
];
async function expectAll(t: string, session: string, status: number, code: string) {
  for (const o of ROUTES(t)) {
    const res = await browser(session).req(o);
    expect([o.url, res.statusCode, res.json()?.error?.code]).toEqual([o.url, status, code]);
    expect(res.headers['cache-control']).toBe('no-store');
    expect(res.body).not.toContain(TITLE); // no title, theme, counts or images
    expect(Object.keys(res.json())).toEqual(['error']);
  }
}

describe('share gate: enabled → expiry → password', () => {
  it('every visitor route answers in that order and leaks nothing', async () => {
    const { token, put } = await sharedBook({ password: '1234', expiresAt: '2001-01-01T00:00:00Z' });
    const v = await signIn(app, 'visitor');
    await expectAll(token, v.token, 410, 'expired');
    await put({ expiresAt: null });
    await expectAll(token, v.token, 401, 'password_required');
    await put({ enabled: false });
    await expectAll(token, v.token, 404, 'not_found');
  });

  it('the unlock cookie survives a reload, dies on a password change and on a token rotation', async () => {
    const { id, token, put, owner } = await sharedBook({ password: '1234' }), b = browser();
    expect((await b.req({ url: `/api/s/${token}` })).statusCode).toBe(401);
    expect((await b.unlock(token, '12345')).json().error.code).toBe('wrong_password');
    const res = await b.unlock(token, '1234');
    expect(res.statusCode).toBe(204);
    const c = res.cookies.find(x => x.name === unlockCookie(token))!;
    expect([c.path, c.httpOnly, c.sameSite, c.maxAge]).toEqual(['/', true, 'Lax', 7 * 86_400]);
    for (let i = 0; i < 2; i++) expect((await b.req({ url: `/api/s/${token}` })).json().title).toBe(TITLE); // reloads
    expect((await b.req({ url: `/api/s/${token}/guestbook` })).statusCode).toBe(200);

    await put({ password: '5678' }); // changed: the old cookie no longer opens it
    expect((await b.req({ url: `/api/s/${token}` })).statusCode).toBe(401);
    expect((await b.unlock(token, '5678')).statusCode).toBe(204);
    expect((await b.req({ url: `/api/s/${token}` })).statusCode).toBe(200);

    const url = (await owner.call({ method: 'POST', url: `/api/books/${id}/share/rotate` })).json().url as string, t2 = url.split('/s/')[1]!;
    b.jar[unlockCookie(t2)] = b.jar[unlockCookie(token)]!; // even the same value under the new name
    expect((await b.req({ url: `/api/s/${t2}` })).statusCode).toBe(401);
    expect((await b.req({ url: `/api/s/${token}` })).statusCode).toBe(404);

    await put({ password: null }); // removed: open to anyone
    expect((await browser().req({ url: `/api/s/${t2}` })).statusCode).toBe(200);
  });

  it('the owner never needs to unlock', async () => {
    const { token, owner } = await sharedBook({ password: '1234' });
    expect((await browser(owner.token).req({ url: `/api/s/${token}` })).json().title).toBe(TITLE);
  });

  it('5 failed attempts per IP per book in 10 minutes, then 429 (even with the right password)', async () => {
    const { token } = await sharedBook({ password: '1234' }), ip = '10.9.9.9';
    for (let i = 0; i < 5; i++) expect((await browser(undefined, ip).unlock(token, 'sai' + i)).statusCode).toBe(401);
    const res = await browser(undefined, ip).unlock(token, '1234');
    expect([res.statusCode, res.json().error.code]).toEqual([429, 'too_many_attempts']);
    expect(res.cookies).toHaveLength(0);
    expect((await browser().unlock(token, '1234')).statusCode).toBe(204); // another IP
  });

  it('parallel wrong tries cannot get past the limit (counted before the password check)', async () => {
    const { token } = await sharedBook({ password: '1234' }), ip = '10.9.9.8';
    const codes = (await Promise.all(Array.from({ length: 10 }, (_, i) => browser(undefined, ip).unlock(token, 'sai' + i)))).map(r => r.statusCode);
    expect(codes.filter(c => c === 401)).toHaveLength(5);
    expect(codes.filter(c => c === 429)).toHaveLength(5);
  });

  it('the password rules: ≥ 4 characters, stored as argon2id, the owner sees only that one is set', async () => {
    const { id, put, st } = await sharedBook();
    expect(st.hasPassword).toBe(false);
    expect((await put({ password: '123' })).statusCode).toBe(400);
    expect((await put({ password: 'mật khẩu' })).json().hasPassword).toBe(true);
    const [s] = await app.db.select().from(bookShares).where(eq(bookShares.bookId, id));
    expect(s!.passwordHash).toMatch(/^\$argon2id\$v=19\$/);
    expect(s!.passwordVersion).toBe(1);
  });
});

describe('expiry', () => {
  it('an instant in any offset; the boundary is now(); "Gia hạn" keeps the link', async () => {
    const { id, token, put } = await sharedBook(), at = '2099-12-20T23:59:59+07:00';
    const st = (await put({ expiresAt: at })).json();
    expect(new Date(st.expiresAt).toISOString()).toBe('2099-12-20T16:59:59.000Z');
    expect((await browser().req({ url: `/api/s/${token}` })).statusCode).toBe(200);
    await app.db.update(bookShares).set({ expiresAt: sql`now()` }).where(eq(bookShares.bookId, id)); // exactly now = expired
    expect((await browser().req({ url: `/api/s/${token}` })).statusCode).toBe(410);
    await app.db.update(bookShares).set({ expiresAt: sql`now() + interval '1 minute'` }).where(eq(bookShares.bookId, id));
    expect((await browser().req({ url: `/api/s/${token}` })).statusCode).toBe(200);
    await put({ expiresAt: '2000-01-01T00:00:00-05:00' });
    expect((await browser().req({ url: `/api/s/${token}` })).statusCode).toBe(410);
    const ext = (await put({ expiresAt: new Date(Date.now() + 7 * 86_400_000).toISOString() })).json();
    expect(ext.url).toBe(st.url);
    expect((await browser().req({ url: `/api/s/${token}` })).statusCode).toBe(200);
    expect((await put({ expiresAt: '20/12/2099' })).statusCode).toBe(400);
  });
});

describe('views', () => {
  const rows = async () => Number((await app.db.execute<{ n: string }>(sql.raw(ALL_TABLES.map(t => `select count(*) n from ${t}`).join(' union all ')))).rows.reduce((a, r) => a + Number(r.n), 0));
  const views = async (id: string) => (await app.db.select().from(bookStats).where(eq(bookStats.bookId, id)))[0]!;

  it('once per browser per 24 h; the owner, bots and UA-less requests are not counted; no new rows', async () => {
    const { id, token, owner } = await sharedBook(), before = await rows(), a = browser(), b = browser();
    expect((await a.view(token)).statusCode).toBe(204);
    for (let i = 0; i < 3; i++) await a.view(token);
    expect((await views(id)).viewCount).toBe(1);
    const c = (await b.view(token)).cookies.find(x => x.name === 'bs_viewed')!;
    expect([c.path, c.httpOnly, c.sameSite, c.maxAge]).toEqual(['/api/s', true, 'Lax', 86_400]);
    await browser(owner.token).view(token);
    await browser(undefined, undefined, 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)').view(token);
    await browser(undefined, undefined, 'facebookexternalhit/1.1').view(token);
    await browser(undefined, undefined, '').view(token);
    const s = await views(id);
    expect(s.viewCount).toBe(2);
    expect(s.lastViewedAt).toBeInstanceOf(Date);
    expect(await rows()).toBe(before);
    const st = (await owner.call({ url: `/api/books/${id}/share` })).json();
    expect([st.viewCount, typeof st.lastViewedAt]).toEqual([2, 'string']);
    expect((await owner.call({ url: '/api/books' })).json()[0]).toMatchObject({ viewCount: 2, hasPassword: false, expiresAt: null });
  });

  it('a locked link counts only after unlocking', async () => {
    const { id, token } = await sharedBook({ password: '1234' }), b = browser();
    expect((await b.view(token)).statusCode).toBe(401);
    await b.unlock(token, '1234');
    expect((await b.view(token)).statusCode).toBe(204);
    expect((await views(id)).viewCount).toBe(1);
  });
});

describe('cookies (pure)', () => {
  const S = 'x'.repeat(32), T = 'abcdefghijklmnop';
  it('bs_unlock is bound to the token, the password version, its expiry and the secret', () => {
    const v = encodeUnlock({ tokenHash: tokenHash(T), passwordVersion: 2, exp: Date.now() + 1000 }, S);
    expect(unlockValid(v, S, T, 2)).toBe(true);
    expect(unlockValid(v, S, T, 3)).toBe(false);
    expect(unlockValid(v, S, T + 'q', 2)).toBe(false);
    expect(unlockValid(v, 'y'.repeat(32), T, 2)).toBe(false);
    expect(unlockValid(v, S, T, 2, Date.now() + 2000)).toBe(false);
    expect(unlockValid(v.replace(/^./, 'A'), S, T, 2)).toBe(false);
    expect(unlockValid(encodeViewed(new Map(), S), S, T, 0)).toBe(false); // another kind of cookie never passes
  });

  it('bs_viewed: 24 h per book, ≤ 150 entries, fits a 4 KB cookie, forgeries read as empty', () => {
    const h = hourNow(), v = new Map<string, number>(), id = randomUUID();
    expect(takeView(v, id, h)).toBe(true);
    expect(takeView(v, id, h + 23)).toBe(false);
    expect(takeView(v, id, h + 24)).toBe(true);
    for (let i = 0; i < 200; i++) v.set(randomUUID(), h);
    const enc = encodeViewed(v, S, h);
    expect(`bs_viewed=${enc}`.length).toBeLessThan(4000);
    const back = decodeViewed(enc, S);
    expect(back.size).toBe(MAX_VIEWED);
    expect(decodeViewed(enc, 'y'.repeat(32)).size).toBe(0);
    expect(decodeViewed(encodeViewed(new Map([[id, h - 24]]), S, h), S).size).toBe(0); // stale entries are dropped
  });
});
