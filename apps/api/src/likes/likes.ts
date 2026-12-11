// Phase 10a: likes through a share link. Accounts: one uuid[] per user; anonymous browsers: the signed bs_liked cookie.
// The database never grows per like: book_stats holds the counter, nothing about visitors or IPs is stored.
import type { LikeState } from '@bs/shared';
import { and, eq, inArray, sql, type SQL } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import type { App } from '../app';
import { loadSessionUser, type SessionUser } from '../auth/sessions';
import { notFound } from '../books';
import type { Db } from '../db';
import { bookShares, bookStats, books, userLikeSets } from '../db/schema';
import { httpError } from '../errors';
import { LIKE_COOKIE, decodeLikes, encodeLikes, setLike, type Likes } from './cookie';

const HOUR = 3_600_000, MAX_SET = 5000, FLIPS_PER_HOUR = 5;
type Q = Pick<Db, 'insert' | 'select'>;

const tooMany = () => httpError(429, 'too_many', 'Bạn thao tác quá nhanh, hãy thử lại sau.');

/** The counter after `delta`, never below 0 (upsert: a book from before the backfill may have no row). */
const bump = async (q: Q, bookId: string, delta: 1 | -1) => (await q.insert(bookStats).values({ bookId, likeCount: Math.max(delta, 0) })
  .onConflictDoUpdate({ target: bookStats.bookId, set: { likeCount: sql`greatest(${bookStats.likeCount} + ${delta}, 0)`, updatedAt: sql`now()` } })
  .returning({ count: bookStats.likeCount }))[0]!.count;
const current = async (q: Q, bookId: string) => (await q.select({ count: bookStats.likeCount }).from(bookStats).where(eq(bookStats.bookId, bookId)))[0]?.count ?? 0;

/** Removes ids of books that no longer exist from every account's set (npm run stats:maintain). */
export const pruneLikeSets = async (db: Db) => (await db.execute(sql`update ${userLikeSets} s
  set book_ids = array(select b from unnest(s.book_ids) b where exists (select 1 from ${books} where id = b))
  where exists (select 1 from unnest(s.book_ids) b where not exists (select 1 from ${books} where id = b))`)).rowCount ?? 0;

/** Registers PUT /api/s/:token/like; returns what GET /api/s/:token needs. `live` = the enabled-share condition from shares.ts. */
export function likeRoutes(app: App, live: (token: string) => SQL | undefined) {
  const { db, tx, config } = app;
  const secret = config.LIKE_COOKIE_SECRET;

  // shortcut: in-process memory (lost on restart, per instance); move to a shared store if the API ever runs on several instances.
  const flips = new Map<string, number[]>();
  /** At most 5 decrements per IP per book per hour: a replayed old cookie could otherwise unlike over and over. */
  const takeFlip = (ip: string, bookId: string, now = Date.now()) => {
    if (flips.size > 10_000) for (const [k, v] of flips) if (v.at(-1)! < now - HOUR) flips.delete(k);
    const k = `${ip} ${bookId}`, v = (flips.get(k) ?? []).filter(t => t > now - HOUR);
    flips.set(k, v);
    return v.length < FLIPS_PER_HOUR && !!v.push(now);
  };

  const writeCookie = (reply: FastifyReply, jar: Likes) => reply.setCookie(LIKE_COOKIE, encodeLikes(jar, secret),
    { path: '/api/s', httpOnly: true, sameSite: 'lax', secure: config.COOKIE_SECURE, maxAge: 400 * 86_400 });

  /** Login merge: this browser's anonymous (flag 1) likes join the account and become flag 2. The cookie's Path=/api/s keeps it
   *  away from the OAuth callback, so this runs on the first share request after login. Returns whether the jar changed.
   *  A book the account already liked keeps both counts: parallel requests carrying the same old cookie can't tell
   *  "liked elsewhere" from "merged a moment ago", and a rare double count beats eating someone else's like. */
  async function merge(userId: string, jar: Likes) {
    const anon = [...jar].filter(([, f]) => f === 1).map(([id]) => id);
    if (!anon.length) return false;
    await tx(async t => {
      const exist = new Set((await t.select({ id: books.id }).from(books).where(inArray(books.id, anon))).map(r => r.id));
      for (const id of anon) if (!exist.has(id)) jar.delete(id);
      if (!exist.size) return;
      await t.insert(userLikeSets).values({ userId }).onConflictDoNothing();
      const [set] = await t.select({ ids: userLikeSets.bookIds }).from(userLikeSets).where(eq(userLikeSets.userId, userId)).for('update');
      const have = new Set(set!.ids), ids = [...exist];
      const add = ids.filter(id => !have.has(id)).slice(0, MAX_SET - have.size); // over the cap they stay anonymous likes
      if (add.length) await t.update(userLikeSets).set({ bookIds: sql`${userLikeSets.bookIds} || ${`{${add.join(',')}}`}::uuid[]` }).where(eq(userLikeSets.userId, userId));
      for (const id of ids) if (have.has(id) || add.includes(id)) jar.set(id, 2);
    });
    return true;
  }

  /** The optional session user and this browser's likes (merged into the account when logged in). A bad cookie reads as empty and is replaced. */
  async function visitor(req: FastifyRequest, reply: FastifyReply) {
    const user = await loadSessionUser(db, req, reply, config.COOKIE_SECURE);
    const raw = req.cookies[LIKE_COOKIE], parsed = decodeLikes(raw, secret), jar: Likes = parsed ?? new Map();
    const merged = user ? await merge(user.id, jar) : false;
    if (merged || (raw !== undefined && !parsed)) writeCookie(reply, jar);
    return { user, jar };
  }

  /** Columns for the share query: the count is a primary-key lookup on book_stats (LEFT JOIN it). */
  const columns = (user: SessionUser | null) => ({
    bookId: books.id, ownerId: books.ownerId, count: sql<number>`coalesce(${bookStats.likeCount}, 0)`.mapWith(Number),
    liked: user ? sql<boolean>`exists(select 1 from ${userLikeSets} where ${userLikeSets.userId} = ${user.id} and ${books.id} = any(${userLikeSets.bookIds}))` : sql<boolean>`false`,
  });
  function view(user: SessionUser | null, jar: Likes, b: { bookId: string; ownerId: string; count: number; liked: boolean }): LikeState {
    if (user?.id === b.ownerId) return { count: b.count, liked: false, canToggle: false, reason: 'owner' };
    if (user) return { count: b.count, liked: b.liked, canToggle: true, reason: null };
    const flag = jar.get(b.bookId);
    return { count: b.count, liked: !!flag, canToggle: flag !== 2, reason: flag === 2 ? 'liked-with-account' : null };
  }

  app.put('/api/s/:token/like', {
    config: { rateLimit: { max: 20, timeWindow: '1 minute', errorResponseBuilder: tooMany } },
    schema: { params: z.object({ token: z.string() }), body: z.object({ liked: z.boolean() }) },
  }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    const { user, jar } = await visitor(req, reply), { liked } = req.body;
    const [b] = await db.select({ id: books.id, ownerId: books.ownerId }).from(bookShares).innerJoin(books, eq(books.id, bookShares.bookId)).where(live(req.params.token));
    if (!b) throw notFound();
    if (b.ownerId === user?.id) throw httpError(403, 'owner', 'Bạn không thể thích sách của chính mình.');
    let count: number;
    if (user) {
      const has = sql`${b.id}::uuid = any(${userLikeSets.bookIds})`;
      count = await tx(async t => {
        // the conditional write decides: parallel requests serialize on the user's row and only one sees a change
        const changed = liked
          ? await t.insert(userLikeSets).values({ userId: user.id, bookIds: [b.id] }).onConflictDoUpdate({
            target: userLikeSets.userId, set: { bookIds: sql`array_append(${userLikeSets.bookIds}, ${b.id}::uuid)` }, setWhere: sql`not (${has})`,
          }).returning({ id: userLikeSets.userId })
          : await t.update(userLikeSets).set({ bookIds: sql`array_remove(${userLikeSets.bookIds}, ${b.id}::uuid)` })
            .where(and(eq(userLikeSets.userId, user.id), has)).returning({ id: userLikeSets.userId });
        if (!changed.length) return current(t, b.id);
        if (!liked && !takeFlip(req.ip, b.id)) throw tooMany(); // rolls the unlike back
        return bump(t, b.id, liked ? 1 : -1);
      }).catch((e: { cause?: { code?: string } }) => {
        throw e.cause?.code === '23514' ? httpError(409, 'like_limit', 'Bạn đã thích quá nhiều sách.') : e; // cardinality(book_ids) > 5000
      });
      // after logout this browser must not add an anonymous like on top of the account's
      if (liked) setLike(jar, b.id, 2); else jar.delete(b.id);
    } else {
      const flag = jar.get(b.id);
      // shortcut: anonymous +1 is only rate-limited (20 PUT/min/IP), so a script without cookies can inflate counts; add a per-IP cap (like takeFlip) if counts ever rank or feature books.
      if (liked && !flag) { count = await bump(db, b.id, 1); setLike(jar, b.id, 1); }
      else if (!liked && flag === 2) throw httpError(403, 'liked-with-account', 'Lượt thích này thuộc về một tài khoản: hãy đăng nhập để bỏ thích.');
      else if (!liked && flag === 1) {
        if (!takeFlip(req.ip, b.id)) throw tooMany();
        count = await bump(db, b.id, -1); jar.delete(b.id);
      } else count = await current(db, b.id);
    }
    writeCookie(reply, jar);
    return { count, liked };
  });

  return { visitor, columns, view };
}
