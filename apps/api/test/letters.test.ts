import { readFileSync } from 'node:fs';
import { eq, sql } from 'drizzle-orm';
import type pg from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { bookMessages, bookShares, bookStats } from '../src/db/schema';
import { normalizeLetter, recountLetters } from '../src/letters';
import { ORIGIN, signIn, testApp, truncate, type Caller, type TestApp } from './helpers';

type Doc = { version: number; pages: { elements: Record<string, unknown>[] }[] } & Record<string, unknown>;
const defaultDoc = () => JSON.parse(readFileSync(new URL('../../../fixtures/playroom-default.json', import.meta.url), 'utf8')) as Doc;

let app: TestApp;
beforeAll(async () => { app = await testApp(); });
afterAll(() => app.close());
beforeEach(() => truncate(app));
afterEach(async () => { expect(await recountLetters(app.db), 'counters equal a fresh recount').toBe(0); });

type User = Awaited<ReturnType<typeof signIn>>;
let subSeq = 0;
const user = (sub = `u${subSeq++}`) => signIn(app, sub);
/** A book of a fresh owner, shared with these settings. */
async function sharedBook(share: object = {}, owner?: User) {
  owner ??= await user();
  const id = (await owner.call({ method: 'POST', url: '/api/books', payload: { doc: defaultDoc() } })).json().id as string;
  const url = (await owner.call({ method: 'PUT', url: `/api/books/${id}/share`, payload: { enabled: true, ...share } })).json().url as string;
  return { id, token: url.split('/s/')[1]!, owner };
}
const send = (c: Caller, token: string, body: unknown = 'Chào bạn', allowPublic = false) =>
  c({ method: 'POST', url: `/api/s/${token}/messages`, payload: { body, allowPublic } });
async function sent(c: Caller, token: string, body = 'Chào bạn', allowPublic = false) {
  const res = await send(c, token, body, allowPublic);
  expect(res.statusCode, res.body).toBe(201);
  return res.json() as { id: number; visibility: string };
}
const guestbook = (token: string, cursor?: string) => app.inject({ url: `/api/s/${token}/guestbook${cursor ? `?cursor=${cursor}` : ''}` });
const mailbox = async (c: Caller, id: string, q = '') => (await c({ url: `/api/books/${id}/messages${q}` })).json();
const err = (res: { statusCode: number; json(): { error: { code: string } } }) => [res.statusCode, res.json().error.code];
const stats = async (id: string) => (await app.db.select().from(bookStats).where(eq(bookStats.bookId, id)))[0]!;
/** Direct inserts for volume (bypassing the route's limits); the counters are fixed right after. */
async function bulk(bookId: string, senderId: string, n: number, extra = sql``) {
  await app.db.execute(sql`insert into ${bookMessages} (book_id, sender_id, body, allow_public, visibility, created_at)
    select ${bookId}, ${senderId}, 'thư ' || g, true, 'public', now() - (g || ' minutes')::interval ${extra} from generate_series(1, ${n}) g`);
  await recountLetters(app.db);
}
const bubble = (msgRef: string) => ({ id: 'b-' + msgRef, type: 'bubble', x: 10, y: 10, w: 200, h: 80, text: 'thư', size: 20, bg: '#fff', fg: '#000', msgRef });
const withBubble = (msgRef: string, doc = defaultDoc()) => { doc.pages[0]!.elements.push(bubble(msgRef)); return doc; };
const getBook = async (c: Caller, id: string) => (await c({ url: `/api/books/${id}` })).json() as { version: number; doc: Doc };
const putDoc = (c: Caller, id: string, version: number, doc: unknown) => c({ method: 'PUT', url: `/api/books/${id}`, payload: { doc }, headers: { 'if-match': String(version) } });
const hasRef = (doc: unknown, ref: number) => JSON.stringify(doc).includes(`"msgRef":"${ref}"`);

describe('sending', () => {
  it('login required; the owner cannot send; a blocked sender cannot (without being told); a disabled share is 404 everywhere', async () => {
    const { id, token, owner } = await sharedBook(), u = await user();
    expect(err(await app.inject({ method: 'POST', url: `/api/s/${token}/messages`, payload: { body: 'x' }, headers: { origin: ORIGIN } }))[0]).toBe(401);
    expect(err(await send(owner.call, token))).toEqual([403, 'owner']);
    await sent(u.call, token);

    expect((await owner.call({ method: 'POST', url: '/api/blocks', payload: { userId: u.id } })).statusCode).toBe(204);
    const blocked = await send(u.call, token);
    expect(err(blocked)).toEqual([403, 'cannot_send']);
    expect(blocked.body).not.toMatch(/chặn|block/i);
    expect((await owner.call({ url: '/api/blocks' })).json()).toEqual([{ userId: u.id, name: expect.any(String), avatarUrl: null, createdAt: expect.any(String) }]);
    expect((await owner.call({ method: 'DELETE', url: `/api/blocks/${u.id}` })).statusCode).toBe(204);
    await sent(u.call, token);
    expect(err(await owner.call({ method: 'POST', url: '/api/blocks', payload: { userId: owner.id } }))).toEqual([404, 'not_found']);

    await owner.call({ method: 'PUT', url: `/api/books/${id}/share`, payload: { enabled: false } });
    for (const res of [
      await app.inject({ url: `/api/s/${token}` }), await guestbook(token), await send(u.call, token),
      await u.call({ url: `/api/s/${token}/messages/mine` }),
    ]) expect(err(res)).toEqual([404, 'not_found']);
  });

  it('validation: 1–500 code points after normalizing; HTML stays literal text', async () => {
    const { id, token, owner } = await sharedBook(), u = await user(), v = await user();
    for (const body of ['', ' \n\t ', 'a'.repeat(501), '😀'.repeat(501), 42, null]) expect(err(await send(u.call, token, body))).toEqual([422, 'invalid']);
    await sent(u.call, token, '😀'.repeat(500)); // 1000 UTF-16 units
    const html = '<b>hi</b><script>alert(1)</script> https://x.com';
    await sent(u.call, token, html);
    await sent(u.call, token, '  e\u0301\r\n\r\n \r\n\r\n\r\nb\u0000  '); // decomposed é → NFC
    await sent(v.call, token, 'a\n\n\nb');
    const bodies = (await mailbox(owner.call, id)).items.map((m: { body: string }) => m.body);
    expect(bodies).toEqual(['a\n\n\nb', '\u00e9\n\n\nb', html, '😀'.repeat(500)]);
    expect(normalizeLetter('x\n\n  \n\n\n\ny')).toBe('x\n\n\ny');
  });

  it('rate limits: 5 per sender per book per hour, 30 per sender per day', async () => {
    const a = await sharedBook(), b = await sharedBook(), u = await user();
    for (let i = 0; i < 5; i++) await sent(u.call, a.token);
    expect(err(await send(u.call, a.token))).toEqual([429, 'too_many']);
    await sent(u.call, b.token); // another book is fine
    await app.db.update(bookMessages).set({ createdAt: sql`now() - interval '61 minutes'` });
    await sent(u.call, a.token);

    await bulk(b.id, u.id, 23); // 7 + 23 = 30 within the day
    expect(err(await send(u.call, a.token))).toEqual([429, 'too_many']);
    await app.db.update(bookMessages).set({ createdAt: sql`now() - interval '25 hours'` });
    await sent(u.call, a.token);
  });

  it('mailbox cap: at 1000 the oldest read, non-public letter not in the book goes; none → 409', async () => {
    const { id, token, owner } = await sharedBook(), filler = await user(), u = await user();
    await bulk(id, filler.id, 1000);
    await app.db.update(bookMessages).set({ visibility: 'pending' });
    await recountLetters(app.db);
    expect(err(await send(u.call, token))).toEqual([409, 'mailbox_full']); // all unread
    await owner.call({ method: 'POST', url: `/api/books/${id}/messages/read-all` });
    const oldest = (await app.db.select({ id: bookMessages.id }).from(bookMessages).orderBy(bookMessages.createdAt).limit(3)).map(r => r.id);
    await owner.call({ method: 'POST', url: `/api/messages/${oldest[0]}/approve` }); // public: stays
    const b = await getBook(owner.call, id);
    expect((await putDoc(owner.call, id, b.version, withBubble(String(oldest[1])))).statusCode).toBe(200); // in the book: stays
    await sent(u.call, token);
    const left = new Set((await app.db.select({ id: bookMessages.id }).from(bookMessages)).map(r => r.id));
    expect([left.size, left.has(oldest[0]!), left.has(oldest[1]!), left.has(oldest[2]!)]).toEqual([1000, true, true, false]);
    expect((await stats(id)).messageCount).toBe(1000);
  });
});

describe('visibility and the guestbook', () => {
  it('every combination of allowPublic × guestbook × auto-approve', async () => {
    const { id, token, owner } = await sharedBook();
    for (const guestbookEnabled of [false, true]) for (const guestbookAutoApprove of [false, true]) for (const allowPublic of [false, true]) {
      await owner.call({ method: 'PUT', url: `/api/books/${id}/share`, payload: { guestbookEnabled, guestbookAutoApprove } });
      const body = `${+guestbookEnabled}${+guestbookAutoApprove}${+allowPublic}`, r = await sent((await user()).call, token, body, allowPublic);
      expect(r.visibility, body).toBe(!allowPublic ? 'private' : guestbookEnabled && guestbookAutoApprove ? 'public' : 'pending');
      const gb = (await guestbook(token)).json();
      expect(gb.enabled).toBe(guestbookEnabled);
      expect(gb.items.map((m: { body: string }) => m.body)).toEqual(guestbookEnabled && guestbookAutoApprove && allowPublic ? [body] : []);
      await owner.call({ method: 'DELETE', url: `/api/messages/${r.id}` });
    }
    expect((await owner.call({ url: `/api/books/${id}/share` })).json()).toMatchObject({ guestbookEnabled: true, guestbookAutoApprove: true });
  });

  it('never leaks private/pending letters, sender ids or emails; blocking hides; pages by keyset', async () => {
    const { id, token, owner } = await sharedBook({ guestbookEnabled: true }), a = await user(), b = await user(), c = await user();
    await sent(a.call, token, 'riêng tư');
    await sent(b.call, token, 'chờ duyệt', true);
    const pub = await sent(c.call, token, 'công khai', true);
    await owner.call({ method: 'POST', url: `/api/messages/${pub.id}/approve` });
    const res = await guestbook(token);
    expect(res.json()).toEqual({ enabled: true, nextCursor: null, items: [{ id: pub.id, name: expect.any(String), avatarUrl: null, body: 'công khai', createdAt: expect.any(String), voice: null }] });
    for (const s of ['riêng tư', 'chờ duyệt', a.id, b.id, c.id, '@example.com']) expect(res.body).not.toContain(s);
    expect((await app.inject({ url: `/api/s/${token}` })).json().mailbox).toEqual({ guestbookEnabled: true, publicCount: 1 });

    await owner.call({ method: 'POST', url: '/api/blocks', payload: { userId: c.id } });
    expect((await guestbook(token)).json().items).toEqual([]);
    expect((await mailbox(owner.call, id, '?filter=pending')).items).toHaveLength(2);
    await owner.call({ method: 'PUT', url: `/api/books/${id}/share`, payload: { guestbookEnabled: false } });
    expect((await guestbook(token)).json()).toEqual({ enabled: false, items: [], nextCursor: null });

    // 25 public letters with the same timestamp: the id breaks the tie, no duplicates, no gaps
    await owner.call({ method: 'PUT', url: `/api/books/${id}/share`, payload: { guestbookEnabled: true } });
    await bulk(id, a.id, 25, sql`* 0`);
    const p1 = (await guestbook(token)).json(), p2 = (await guestbook(token, p1.nextCursor)).json();
    const ids = [...p1.items, ...p2.items].map((m: { id: number }) => m.id);
    expect([p1.items.length, p2.items.length, p2.nextCursor, new Set(ids).size]).toEqual([20, 5, null, 25]);
    expect(ids).toEqual([...ids].sort((x, y) => y - x));
    expect(err(await guestbook(token, 'bogus'))).toEqual([400, 'bad_cursor']);
  });
});

describe('senders and owners', () => {
  it('senders list and delete only their own letters', async () => {
    const { id, token, owner } = await sharedBook(), u = await user(), v = await user(), other = await sharedBook();
    const [m1, m2] = [await sent(u.call, token, 'một'), await sent(u.call, token, 'hai', true)], mv = await sent(v.call, token, 'của v');
    const mine = (await u.call({ url: `/api/s/${token}/messages/mine` })).json();
    expect(mine.items.map((m: { body: string; visibility: string }) => [m.body, m.visibility])).toEqual([['hai', 'pending'], ['một', 'private']]);
    expect((await v.call({ method: 'DELETE', url: `/api/messages/${m1.id}` })).statusCode).toBe(404);
    expect((await other.owner.call({ method: 'DELETE', url: `/api/messages/${m1.id}` })).statusCode).toBe(404);
    expect((await u.call({ method: 'DELETE', url: '/api/messages/abc' })).statusCode).toBe(404);
    expect((await u.call({ method: 'DELETE', url: `/api/messages/${m2.id}` })).statusCode).toBe(204);
    expect((await owner.call({ method: 'DELETE', url: `/api/messages/${mv.id}` })).statusCode).toBe(204);
    expect((await mailbox(owner.call, id)).items.map((m: { id: number }) => m.id)).toEqual([m1.id]);
  });

  it('owner: filters, read, read-all, approve, unpublish; counts on the shelf; foreign ids are 404', async () => {
    const { id, token, owner } = await sharedBook({ guestbookEnabled: true }), u = await user(), stranger = await user();
    const priv = await sent(u.call, token, 'riêng'), pend = await sent(u.call, token, 'chờ', true), third = await sent(u.call, token, 'ba');
    const all = await mailbox(owner.call, id);
    expect(all.items[0]).toEqual({ id: third.id, sender: { id: u.id, name: expect.any(String), avatarUrl: null }, body: 'ba', allowPublic: false, visibility: 'private', createdAt: expect.any(String), readAt: null, voice: null, inBook: false });
    expect(JSON.stringify(all)).not.toContain('@example.com');
    expect((await owner.call({ method: 'POST', url: `/api/books/${id}/messages/read`, payload: { ids: [priv.id] } })).json()).toEqual({ read: 1 });
    expect((await mailbox(owner.call, id, '?filter=unread')).items).toHaveLength(2);
    expect((await owner.call({ url: '/api/books' })).json()[0]).toMatchObject({ unreadCount: 2, pendingCount: 1 });
    await owner.call({ method: 'POST', url: `/api/books/${id}/messages/read-all` });
    expect((await owner.call({ url: `/api/books/${id}` })).json()).toMatchObject({ unreadCount: 0, pendingCount: 1 });

    expect((await owner.call({ method: 'POST', url: `/api/messages/${pend.id}/approve` })).json()).toEqual({ id: pend.id, visibility: 'public' });
    expect((await mailbox(owner.call, id, '?filter=public')).items.map((m: { id: number }) => m.id)).toEqual([pend.id]);
    expect((await guestbook(token)).json().items).toHaveLength(1);
    await owner.call({ method: 'POST', url: `/api/messages/${pend.id}/unpublish` });
    expect((await mailbox(owner.call, id, '?filter=pending')).items).toHaveLength(1);
    expect(err(await owner.call({ method: 'POST', url: `/api/messages/${priv.id}/approve` }))).toEqual([409, 'not_allowed']);

    for (const res of [
      await stranger.call({ url: `/api/books/${id}/messages` }),
      await stranger.call({ method: 'POST', url: `/api/books/${id}/messages/read-all` }),
      await stranger.call({ method: 'POST', url: `/api/messages/${pend.id}/approve` }),
      await stranger.call({ method: 'POST', url: `/api/messages/${pend.id}/unpublish` }),
      await u.call({ method: 'POST', url: `/api/messages/${pend.id}/approve` }), // the sender is not the owner
      await owner.call({ method: 'POST', url: '/api/messages/999999999/approve' }),
    ]) expect(res.statusCode).toBe(404);
    expect(await stats(id)).toMatchObject({ messageCount: 3, unreadCount: 0, pendingCount: 1, publicCount: 0 });
  });

  it('block with deleteTheirLetters removes them from all the owner\'s books only', async () => {
    const owner = await user(), a = await sharedBook({}, owner), b = await sharedBook({}, owner), elsewhere = await sharedBook(), u = await user();
    for (const t of [a.token, b.token, elsewhere.token]) await sent(u.call, t);
    await owner.call({ method: 'POST', url: '/api/blocks', payload: { userId: u.id, deleteTheirLetters: true } });
    expect(await app.db.select({ bookId: bookMessages.bookId }).from(bookMessages)).toEqual([{ bookId: elsewhere.id }]);
  });
});

describe('"Đưa vào sách" (msgRef)', () => {
  it('PUT accepts only letters of this book with allowPublic; new books and imports drop refs', async () => {
    const { id, token, owner } = await sharedBook(), u = await user(), other = await sharedBook();
    const ok = await sent(u.call, token, 'được', true), priv = await sent(u.call, token, 'riêng'), foreign = await sent(u.call, other.token, 'khác', true);
    for (const ref of [String(priv.id), String(foreign.id), 'abc', '99999999']) {
      const { version } = await getBook(owner.call, id);
      expect(err(await putDoc(owner.call, id, version, withBubble(ref))), ref).toEqual([400, 'bad_msg_ref']);
    }
    expect((await putDoc(owner.call, id, 1, withBubble(String(ok.id)))).statusCode).toBe(200);
    expect((await mailbox(owner.call, id)).items.map((m: { id: number; inBook: boolean }) => [m.id, m.inBook])).toEqual([[priv.id, false], [ok.id, true]]);
    const created = (await owner.call({ method: 'POST', url: '/api/books', payload: { doc: withBubble(String(ok.id)) } })).json().id as string;
    expect(hasRef((await getBook(owner.call, created)).doc, ok.id)).toBe(false);
  });

  const deleters: [string, (x: { owner: User; u: User; msg: number }) => Promise<unknown>][] = [
    ['the sender', ({ u, msg }) => u.call({ method: 'DELETE', url: `/api/messages/${msg}` })],
    ['the owner', ({ owner, msg }) => owner.call({ method: 'DELETE', url: `/api/messages/${msg}` })],
    ['blocking', ({ owner, u }) => owner.call({ method: 'POST', url: '/api/blocks', payload: { userId: u.id, deleteTheirLetters: true } })],
    ['account deletion', ({ u }) => u.call({ method: 'DELETE', url: '/api/me' })],
  ];
  it.each(deleters)('deleted by %s: gone from the doc (new version) and the published copy; restore keeps it gone', async (_, del) => {
    const { id, token, owner } = await sharedBook(), u = await user();
    const msg = (await sent(u.call, token, 'vào sách', true)).id;
    expect((await putDoc(owner.call, id, 1, withBubble(String(msg)))).statusCode).toBe(200);
    await owner.call({ method: 'POST', url: `/api/books/${id}/share/publish` });
    expect(hasRef((await app.inject({ url: `/api/s/${token}` })).json().doc, msg)).toBe(true);

    await del({ owner, u, msg });
    const b = await getBook(owner.call, id);
    expect([b.version, hasRef(b.doc, msg)]).toEqual([3, false]);
    const [s] = await app.db.select({ doc: bookShares.publishedDoc }).from(bookShares).where(eq(bookShares.bookId, id));
    expect(hasRef(s!.doc, msg)).toBe(false);
    expect((await putDoc(owner.call, id, 2, withBubble(String(msg)))).statusCode).toBe(409); // the open editor's next save

    const revs = (await owner.call({ url: `/api/books/${id}/revisions` })).json() as { id: number; version: number }[];
    const withIt = revs.find(r => r.version === 2)!;
    expect((await owner.call({ method: 'POST', url: `/api/books/${id}/revisions/${withIt.id}/restore` })).statusCode).toBe(200);
    expect(hasRef((await getBook(owner.call, id)).doc, msg)).toBe(false);
  });
});

describe('query plans', () => {
  it('mailbox, guestbook and "mine" never Seq Scan book_messages', async () => {
    const owner = await user(), u = await user(), shelf = await Promise.all(Array.from({ length: 30 }, () => sharedBook({ guestbookEnabled: true }, owner)));
    for (const b of shelf) await bulk(b.id, u.id, 200, sql`* (random() * 3)::int`);
    await app.db.execute(sql`update ${bookMessages} set visibility = (array['private','pending','public'])[1 + (id % 3)::int], read_at = case when id % 2 = 0 then now() end`);
    await recountLetters(app.db);
    await app.db.execute(sql`analyze ${bookMessages}`);

    const pool = (app.db as unknown as { $client: pg.Pool }).$client, original = pool.query, seen: [string, unknown[]][] = [];
    pool.query = ((q: string | { text: string; values?: unknown[] }, v?: unknown[]) => {
      const text = typeof q === 'string' ? q : q.text;
      if (/^select/i.test(text) && text.includes('"book_messages"')) seen.push([text, v ?? (typeof q === 'string' ? [] : q.values ?? [])]);
      return (original as (...a: unknown[]) => unknown).call(pool, q, v);
    }) as typeof pool.query;
    try {
      const { id, token } = shelf[7]!;
      const page1 = (await guestbook(token)).json();
      await guestbook(token, page1.nextCursor);
      for (const f of ['all', 'unread', 'pending', 'public']) {
        const p = await mailbox(owner.call, id, `?filter=${f}`);
        await mailbox(owner.call, id, `?filter=${f}&cursor=${p.nextCursor}`);
      }
      await u.call({ url: `/api/s/${token}/messages/mine` });
    } finally { pool.query = original; }
    expect(seen.length).toBe(11);
    for (const [text, values] of seen) {
      const plan = (await pool.query(`explain ${text}`, values)).rows.map((r: Record<string, string>) => r['QUERY PLAN']).join('\n');
      expect(plan, text).not.toMatch(/Seq Scan on book_messages/);
    }
  });
});

describe('stats:maintain', () => {
  it('repairs drifted letter counters', async () => {
    const { id, token } = await sharedBook(), u = await user();
    await sent(u.call, token, 'x', true);
    await app.db.update(bookStats).set({ messageCount: 7, unreadCount: 0 }).where(eq(bookStats.bookId, id));
    expect(await recountLetters(app.db)).toBe(1);
    expect(await stats(id)).toMatchObject({ messageCount: 1, unreadCount: 1, pendingCount: 1, publicCount: 0 });
  });
});
