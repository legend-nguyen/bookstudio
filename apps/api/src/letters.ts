// Phase 13a: letters to a shared book (book_messages), the public guestbook and per-owner blocks.
// Every write to book_messages adjusts the book_stats counters in the same transaction (npm run stats:maintain recounts).
// Phase 20b: a letter may carry a voice wish — the sender's own clip (audio_tracks kind 'voice'), deleted with the letter.
import { letterRefs, VOICE_WISH, withoutLetters } from '@bs/shared';
import { and, asc, desc, eq, gt, inArray, isNotNull, isNull, ne, notInArray, or, sql, type SQL } from 'drizzle-orm';
import { z } from 'zod';
import type { FastifyRequest } from 'fastify';
import type { App } from './app';
import { dropClips } from './audio';
import { notFound, owned, Params, saveDoc, UUID } from './books';
import type { Db, Tx } from './db';
import { audioTracks, bookMessages as m, bookShares, bookStats, books, userBlocks, users } from './db/schema';
import { httpError } from './errors';

type Visibility = (typeof m.visibility.enumValues)[number];
type Counter = 'messageCount' | 'unreadCount' | 'pendingCount' | 'publicCount';
const PAGE = 20, MAX_LETTERS = 1000, MAX_BODY = 500, PER_BOOK_HOUR = 5, PER_DAY = 30;
const LETTER_ID = /^\d{1,15}$/;

/** Plain text as stored: NFC, \n line ends, no control characters, trimmed, at most 2 blank lines in a row. */
export const normalizeLetter = (s: string) => s.normalize('NFC').replace(/\r\n?/g, '\n')
  .replace(/(?![\n\t])\p{Cc}/gu, '').trim().replace(/\n(?:[^\S\n]*\n){3,}/g, '\n\n\n');
const LetterInput = z.object({
  body: z.string().max(10 * MAX_BODY).default('').transform(normalizeLetter).refine(s => [...s].length <= MAX_BODY), // code points, like char_length
  allowPublic: z.boolean().default(false),
  voiceId: z.guid().optional(), // not books' UUID: books → audio → letters → books leaves it undefined here
}).refine(l => l.body.length > 0 || l.voiceId); // a voice wish may come without words
/** What a list shows of a voice wish (null without one); the clip itself only through a voice-url route. */
const voice = { durationMs: audioTracks.durationMs, peaks: audioTracks.peaks };
const withVoice = and(eq(audioTracks.id, m.voiceId), eq(audioTracks.status, 'ready'));

const tooMany = () => httpError(429, 'too_many', 'Bạn gửi thư quá nhanh, hãy thử lại sau.');

/* ---------- counters ---------- */
const bump = (t: Tx, bookId: string, d: Partial<Record<Counter, number>>) => t.update(bookStats)
  .set({ ...Object.fromEntries(Object.entries(d).map(([k, v]) => [k, sql`${bookStats[k as Counter]} + ${v}`])), updatedAt: sql`now()` })
  .where(eq(bookStats.bookId, bookId));
/** Adds (1) or removes (-1) these letters from their books' counters. */
async function count(t: Tx, rows: { bookId: string; readAt: Date | null; visibility: Visibility }[], sign: 1 | -1) {
  const by = new Map<string, Record<Counter, number>>();
  for (const r of rows) {
    const d = by.get(r.bookId) ?? { messageCount: 0, unreadCount: 0, pendingCount: 0, publicCount: 0 };
    d.messageCount += sign;
    if (!r.readAt) d.unreadCount += sign;
    if (r.visibility === 'pending') d.pendingCount += sign;
    if (r.visibility === 'public') d.publicCount += sign;
    by.set(r.bookId, d);
  }
  for (const [bookId, d] of by) await bump(t, bookId, d);
}
const groupIds = (rows: { id: number; bookId: string }[]) => {
  const by = new Map<string, Set<string>>();
  for (const r of rows) by.set(r.bookId, (by.get(r.bookId) ?? new Set()).add(String(r.id)));
  return by;
};

/** Recomputes every book's letter counters; returns how many were wrong (npm run stats:maintain). */
export const recountLetters = async (db: Db) => (await db.execute(sql`update ${bookStats} s
  set message_count = c.n, unread_count = c.u, pending_count = c.p, public_count = c.pub, updated_at = now()
  from (select st.book_id, count(x.id)::int n, (count(x.id) filter (where x.read_at is null))::int u,
          (count(x.id) filter (where x.visibility = 'pending'))::int p, (count(x.id) filter (where x.visibility = 'public'))::int pub
        from ${bookStats} st left join ${m} x on x.book_id = st.book_id group by st.book_id) c
  where s.book_id = c.book_id and (s.message_count, s.unread_count, s.pending_count, s.public_count) is distinct from (c.n, c.u, c.p, c.pub)`)).rowCount ?? 0;

/** Deletes letters and their voice clips, fixes the counters and removes their bubbles from books.doc (a new version) and from the
 *  published copy. Returns how many went and the clips' bucket keys, to delete once the transaction has committed. */
export async function deleteLetters(t: Tx, where: SQL | undefined) {
  const rows = await t.delete(m).where(where).returning({ id: m.id, bookId: m.bookId, readAt: m.readAt, visibility: m.visibility, allowPublic: m.allowPublic, voiceId: m.voiceId });
  await count(t, rows, -1);
  for (const [bookId, ids] of groupIds(rows.filter(r => r.allowPublic))) { // only those can be in a book
    const [b] = await t.select({ doc: books.doc, version: books.version }).from(books).where(eq(books.id, bookId)).for('update');
    const doc = b && withoutLetters(b.doc, ids);
    if (doc) await saveDoc(t, bookId, b.version, doc); // the owner's open editor gets the usual 409 on its next save
    const [s] = await t.select({ doc: bookShares.publishedDoc }).from(bookShares).where(eq(bookShares.bookId, bookId));
    const pub = s?.doc && withoutLetters(s.doc, ids);
    if (pub) await t.update(bookShares).set({ publishedDoc: pub }).where(eq(bookShares.bookId, bookId));
  }
  const keys = await dropClips(t, rows.map(r => r.voiceId)); // after the bubbles left the books: only the sender's other uses keep a clip
  return { count: rows.length, keys };
}

/** Mailbox full: drops the oldest letter that is read, not public and not shown in the book; 409 when there is none. */
async function evict(t: Tx, bookId: string) {
  const [b] = await t.select({ doc: books.doc, pub: bookShares.publishedDoc }).from(books).leftJoin(bookShares, eq(bookShares.bookId, books.id)).where(eq(books.id, bookId));
  const shown = [...letterRefs(b!.doc), ...(b!.pub ? letterRefs(b!.pub) : [])].filter(r => LETTER_ID.test(r)).map(Number);
  const [old] = await t.select({ id: m.id }).from(m)
    .where(and(eq(m.bookId, bookId), isNotNull(m.readAt), ne(m.visibility, 'public'), shown.length ? notInArray(m.id, shown) : undefined))
    .orderBy(asc(m.createdAt), asc(m.id)).limit(1);
  if (!old) throw httpError(409, 'mailbox_full', 'Hộp thư của cuốn sách này đã đầy.');
  return (await deleteLetters(t, eq(m.id, old.id))).keys;
}

/* ---------- keyset pagination on (created_at desc, id desc) ---------- */
const order = [desc(m.createdAt), desc(m.id)];
const key = sql<string>`${m.createdAt}::text || ' ' || ${m.id}`; // the exact (µs) timestamp: a JS Date would round it
const CURSOR = /^(\d{4}-\d\d-\d\d \d\d:\d\d:\d\d(?:\.\d{1,6})?[+-]\d\d(?::\d\d)?) (\d{1,15})$/;
const Query = z.object({ cursor: z.string().max(100).optional() });
function after(cursor: string | undefined) {
  if (!cursor) return undefined;
  const c = CURSOR.exec(Buffer.from(cursor, 'base64url').toString());
  if (!c) throw httpError(400, 'bad_cursor', 'Con trỏ trang không hợp lệ.');
  return sql`(${m.createdAt}, ${m.id}) < (${c[1]}::timestamptz, ${Number(c[2])})`;
}
const paged = <T extends { key: string }>(rows: T[]) => ({
  items: rows.slice(0, PAGE).map(({ key: _, ...r }) => r),
  nextCursor: rows.length > PAGE ? Buffer.from(rows[PAGE - 1]!.key).toString('base64url') : null,
});

/** Registers the letter routes (the /api/s/:token/* ones rely on the share gate's req.share). */
export function letterRoutes(app: App) {
  const { db, tx } = app;
  const auth = { onRequest: app.requireUser };
  const TokenParams = z.object({ token: z.string() });

  /** The share the gate resolved; `blocked` only costs a query when asked for a sender. */
  const shared = async (share: FastifyRequest['share'], userId?: string) => {
    if (!share) throw notFound();
    const blocked = !!userId && (await db.select({ x: userBlocks.ownerId }).from(userBlocks).where(and(eq(userBlocks.ownerId, share.ownerId), eq(userBlocks.blockedId, userId))).limit(1)).length > 0;
    return { id: share.bookId, ownerId: share.ownerId, guestbook: share.guestbook, autoApprove: share.autoApprove, blocked };
  };
  const letterId = (s: string) => { if (!LETTER_ID.test(s)) throw notFound(); return Number(s); };
  /** After the commit; a bucket error only leaves orphans for audio:gc. */
  const dropObjects = async (keys: string[]) => { if (keys.length) await app.storage?.delete(keys).catch((e: unknown) => app.log.warn({ err: e }, 'voice wish left for audio:gc')); };
  /** A presigned GET of the voice wish of the letter matching `where`; any other letter is the same 404. */
  const voiceUrl = async (where: SQL | undefined) => {
    const [a] = await db.select({ key: audioTracks.storageKey }).from(m).innerJoin(audioTracks, withVoice).where(where);
    if (!a || !app.storage) throw notFound();
    return app.storage.presignGet(a.key);
  };
  const ownerOf = (userId: string) => sql`${m.bookId} in (select ${books.id} from ${books} where ${books.ownerId} = ${userId} and ${books.deletedAt} is null)`;

  /* ---------- visitors (share token) ---------- */
  app.get('/api/s/:token/guestbook', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } }, schema: { params: TokenParams, querystring: Query } }, async (req, reply) => {
    reply.header('X-Robots-Tag', 'noindex').header('Cache-Control', 'no-store');
    const b = await shared(req.share);
    if (!b.guestbook) return { enabled: false, items: [], nextCursor: null };
    const rows = await db.select({ id: m.id, name: users.name, avatarUrl: users.avatarUrl, body: m.body, createdAt: m.createdAt, voice, key })
      .from(m).innerJoin(users, eq(users.id, m.senderId)).leftJoin(audioTracks, withVoice)
      .where(and(eq(m.bookId, b.id), eq(m.visibility, 'public'), after(req.query.cursor))).orderBy(...order).limit(PAGE + 1);
    return { enabled: true, ...paged(rows) };
  });

  // a public letter's voice wish (the share gate has already checked the password and expiry)
  app.get('/api/s/:token/messages/:id/voice-url', { config: { rateLimit: { max: 120, timeWindow: '1 minute' } }, schema: { params: TokenParams.extend({ id: z.string() }) } }, async (req, reply) => {
    reply.header('X-Robots-Tag', 'noindex').header('Cache-Control', 'no-store');
    const b = await shared(req.share), id = letterId(req.params.id);
    if (!b.guestbook) throw notFound();
    return voiceUrl(and(eq(m.id, id), eq(m.bookId, b.id), eq(m.visibility, 'public')));
  });

  app.post('/api/s/:token/messages', { ...auth, schema: { params: TokenParams } }, async (req, reply) => {
    const uid = req.user!.id, b = await shared(req.share, uid);
    if (b.ownerId === uid) throw httpError(403, 'owner', 'Bạn không thể gửi thư cho sách của chính mình.');
    if (b.blocked) throw httpError(403, 'cannot_send', 'Không gửi được thư tới cuốn sách này.');
    const input = LetterInput.safeParse(req.body);
    if (!input.success) throw httpError(422, 'invalid', `Thư phải có từ 1 đến ${MAX_BODY} ký tự.`);
    const { body, allowPublic, voiceId } = input.data;
    const visibility: Visibility = !allowPublic ? 'private' : b.guestbook && b.autoApprove ? 'public' : 'pending';
    const { id, keys } = await tx(async t => {
      // one send at a time per sender (rate limits) and per book (the cap), in that order
      await t.select({ id: users.id }).from(users).where(eq(users.id, uid)).for('no key update');
      await t.insert(bookStats).values({ bookId: b.id }).onConflictDoNothing();
      const [st] = await t.select({ n: bookStats.messageCount }).from(bookStats).where(eq(bookStats.bookId, b.id)).for('update');
      const [r] = await t.select({
        hour: sql<number>`count(*) filter (where ${m.bookId} = ${b.id} and ${m.createdAt} > now() - interval '1 hour')`.mapWith(Number),
        voices: sql<number>`count(*) filter (where ${m.voiceId} is not null and ${m.createdAt} > now() - interval '1 hour')`.mapWith(Number),
        day: sql<number>`count(*)`.mapWith(Number),
      }).from(m).where(and(eq(m.senderId, uid), gt(m.createdAt, sql`now() - interval '1 day'`)));
      if (r!.hour >= PER_BOOK_HOUR || r!.day >= PER_DAY || (voiceId && r!.voices >= VOICE_WISH.perHour)) throw tooMany();
      if (voiceId) { // the sender's own ready voice clip, short enough, on no other letter
        const [v] = await t.select({ ms: audioTracks.durationMs, used: sql<boolean>`exists(select 1 from book_messages x where x.voice_id = audio_tracks.id)` }).from(audioTracks)
          .where(and(eq(audioTracks.id, voiceId), eq(audioTracks.ownerId, uid), eq(audioTracks.kind, 'voice'), eq(audioTracks.status, 'ready')));
        if (!v) throw httpError(422, 'bad_voice', 'Không tìm thấy bản ghi âm, hãy ghi lại.');
        if (v.ms > VOICE_WISH.ms) throw httpError(413, 'voice_too_long', `Lời chúc giọng nói dài tối đa ${VOICE_WISH.ms / 1000} giây.`);
        if (v.used) throw httpError(409, 'voice_used', 'Bản ghi âm này đã được gửi kèm một lời nhắn khác.');
      }
      const keys = st!.n >= MAX_LETTERS ? await evict(t, b.id) : [];
      const [row] = await t.insert(m).values({ bookId: b.id, senderId: uid, body, allowPublic, visibility, voiceId })
        .returning({ id: m.id, bookId: m.bookId, readAt: m.readAt, visibility: m.visibility });
      await count(t, [row!], 1);
      return { id: row!.id, keys };
    });
    await dropObjects(keys);
    return reply.code(201).send({ id, visibility });
  });

  app.get('/api/s/:token/messages/mine', { ...auth, schema: { params: TokenParams, querystring: Query } }, async req => {
    const b = await shared(req.share);
    return paged(await db.select({ id: m.id, body: m.body, allowPublic: m.allowPublic, visibility: m.visibility, createdAt: m.createdAt, voice, key }).from(m).leftJoin(audioTracks, withVoice)
      .where(and(eq(m.senderId, req.user!.id), eq(m.bookId, b.id), after(req.query.cursor))).orderBy(...order).limit(PAGE + 1));
  });

  /* ---------- owner ---------- */
  const ownedBook = async (userId: string, id: string) => {
    const [b] = await db.select({ id: books.id, doc: books.doc }).from(books).where(owned(userId, id));
    if (!b) throw notFound();
    return b;
  };
  /** Same check without books.doc (up to 2 MB of JSONB) for routes that only need the id. */
  const ownedId = async (userId: string, id: string) => {
    const [b] = await db.select({ id: books.id }).from(books).where(owned(userId, id));
    if (!b) throw notFound();
    return b.id;
  };
  const FILTERS = { all: undefined, unread: isNull(m.readAt), pending: eq(m.visibility, 'pending'), public: eq(m.visibility, 'public') };

  app.get('/api/books/:id/messages', {
    ...auth, schema: { params: Params, querystring: Query.extend({ filter: z.enum(['all', 'unread', 'pending', 'public']).default('all') }) },
  }, async req => {
    const b = await ownedBook(req.user!.id, req.params.id), inBook = letterRefs(b.doc);
    const rows = await db.select({
      id: m.id, sender: { id: users.id, name: users.name, avatarUrl: users.avatarUrl }, body: m.body, allowPublic: m.allowPublic,
      visibility: m.visibility, createdAt: m.createdAt, readAt: m.readAt, voice: { id: audioTracks.id, ...voice }, key,
    }).from(m).innerJoin(users, eq(users.id, m.senderId)).leftJoin(audioTracks, withVoice)
      .where(and(eq(m.bookId, b.id), FILTERS[req.query.filter], after(req.query.cursor))).orderBy(...order).limit(PAGE + 1);
    const p = paged(rows);
    return { ...p, items: p.items.map(r => ({ ...r, inBook: inBook.has(String(r.id)) })) };
  });

  const markRead = (ids?: number[]) => async (req: { user: { id: string } | null; params: { id: string } }) => {
    const bookId = await ownedId(req.user!.id, req.params.id);
    return tx(async t => {
      const rows = await t.update(m).set({ readAt: sql`now()` })
        .where(and(eq(m.bookId, bookId), isNull(m.readAt), ids ? inArray(m.id, ids) : undefined)).returning({ id: m.id });
      if (rows.length) await bump(t, bookId, { unreadCount: -rows.length });
      return { read: rows.length };
    });
  };
  app.post('/api/books/:id/messages/read', {
    ...auth, schema: { params: Params, body: z.object({ ids: z.array(z.number().int().positive().max(Number.MAX_SAFE_INTEGER)).max(200) }) },
  }, req => markRead(req.body.ids)(req));
  app.post('/api/books/:id/messages/read-all', { ...auth, schema: { params: Params } }, req => markRead()(req));

  /** pending ⇄ public on a letter of one of the caller's books. */
  const flip = (from: 'pending' | 'public', to: 'pending' | 'public') => async (req: { user: { id: string } | null; params: { id: string } }) => {
    const id = letterId(req.params.id);
    return tx(async t => {
      const [r] = await t.update(m).set({ visibility: to }).where(and(eq(m.id, id), eq(m.visibility, from), ownerOf(req.user!.id))).returning({ bookId: m.bookId });
      if (r) await bump(t, r.bookId, { [`${from}Count`]: -1, [`${to}Count`]: 1 });
      else {
        const [cur] = await t.select({ visibility: m.visibility }).from(m).where(and(eq(m.id, id), ownerOf(req.user!.id)));
        if (!cur) throw notFound();
        if (cur.visibility !== to) throw httpError(409, 'not_allowed', 'Người gửi không cho phép công khai thư này.');
      }
      return { id, visibility: to };
    });
  };
  app.post('/api/messages/:id/approve', { ...auth, schema: { params: Params } }, flip('pending', 'public'));
  app.post('/api/messages/:id/unpublish', { ...auth, schema: { params: Params } }, flip('public', 'pending'));

  // the sender or the book's owner
  app.delete('/api/messages/:id', { ...auth, schema: { params: Params } }, async (req, reply) => {
    const id = letterId(req.params.id), uid = req.user!.id;
    const r = await tx(t => deleteLetters(t, and(eq(m.id, id), or(eq(m.senderId, uid), ownerOf(uid)))));
    if (!r.count) throw notFound();
    await dropObjects(r.keys);
    return reply.code(204).send();
  });
  // the voice wish of a letter, for the sender or the book's owner
  app.get('/api/messages/:id/voice-url', { ...auth, schema: { params: Params } }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    const uid = req.user!.id;
    return voiceUrl(and(eq(m.id, letterId(req.params.id)), or(eq(m.senderId, uid), ownerOf(uid))));
  });

  /* ---------- blocks (per owner, across all their books) ---------- */
  app.get('/api/blocks', auth, async req => db.select({ userId: userBlocks.blockedId, name: users.name, avatarUrl: users.avatarUrl, createdAt: userBlocks.createdAt })
    .from(userBlocks).innerJoin(users, eq(users.id, userBlocks.blockedId)).where(eq(userBlocks.ownerId, req.user!.id)).orderBy(desc(userBlocks.createdAt)));

  app.post('/api/blocks', { ...auth, schema: { body: z.object({ userId: z.string(), deleteTheirLetters: z.boolean().default(false) }) } }, async (req, reply) => {
    const uid = req.user!.id, { userId, deleteTheirLetters } = req.body;
    if (!UUID.test(userId) || userId === uid) throw notFound();
    let keys: string[] = [];
    await tx(async t => {
      const [u] = await t.select({ id: users.id }).from(users).where(eq(users.id, userId));
      if (!u) throw notFound();
      await t.insert(userBlocks).values({ ownerId: uid, blockedId: userId }).onConflictDoNothing();
      const theirs = and(eq(m.senderId, userId), sql`${m.bookId} in (select ${books.id} from ${books} where ${books.ownerId} = ${uid})`);
      if (deleteTheirLetters) keys = (await deleteLetters(t, theirs)).keys;
      else { // out of the guestbook: back to pending, so approving them again stays possible
        const rows = await t.update(m).set({ visibility: 'pending' }).where(and(theirs, eq(m.visibility, 'public'))).returning({ id: m.id, bookId: m.bookId });
        for (const [bookId, ids] of groupIds(rows)) await bump(t, bookId, { publicCount: -ids.size, pendingCount: ids.size });
      }
    });
    await dropObjects(keys);
    return reply.code(204).send();
  });

  app.delete('/api/blocks/:id', { ...auth, schema: { params: Params } }, async (req, reply) => {
    if (UUID.test(req.params.id)) await db.delete(userBlocks).where(and(eq(userBlocks.ownerId, req.user!.id), eq(userBlocks.blockedId, req.params.id)));
    return reply.code(204).send();
  });
}
