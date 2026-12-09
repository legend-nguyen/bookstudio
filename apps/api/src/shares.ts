// Phase 9d: link sharing of a published snapshot (book_shares). Viewers only ever get published_doc, never books.doc.
import { randomBytes } from 'node:crypto';
import { publishedDoc, type Doc } from '@bs/shared';
import { and, eq, isNotNull, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { App } from './app';
import { pgAssetStorage } from './assets';
import { meta, notFound, owned, Params, UUID } from './books';
import type { Tx } from './db';
import { assets, bookShares, books } from './db/schema';

const TOKEN = /^[\w-]{16,64}$/;
const newToken = () => randomBytes(16).toString('base64url');
const publicLimit = (max: number) => ({ rateLimit: { max, timeWindow: '1 minute' } });

/** Copies `doc` (hidden pages removed) into the share. `auto`: only when the share auto-updates (after a save). */
export const publish = (t: Tx, bookId: string, doc: Doc, version: number, auto = false) =>
  t.update(bookShares).set({ publishedDoc: publishedDoc(doc), publishedVersion: version, publishedAt: sql`now()`, updatedAt: sql`now()` })
    .where(and(eq(bookShares.bookId, bookId), auto ? eq(bookShares.autoUpdate, true) : undefined));

export function shareRoutes(app: App) {
  const { db, tx, config } = app;
  const auth = { onRequest: app.requireUser };

  /** The owner's view of a share; a book never shared reads as disabled with no link. */
  async function state(userId: string, id: string) {
    const [r] = await db.select({ version: books.version, s: bookShares }).from(books)
      .leftJoin(bookShares, eq(bookShares.bookId, books.id)).where(owned(userId, id));
    if (!r) throw notFound();
    const s = r.s;
    return {
      enabled: !!s?.enabled, url: s ? `${config.APP_ORIGIN}/s/${s.token}` : null, autoUpdate: !!s?.autoUpdate,
      publishedVersion: s?.publishedVersion ?? null, publishedAt: s?.publishedAt ?? null,
      hasUnpublishedChanges: !!s && r.version > (s.publishedVersion ?? 0),
    };
  }
  /** Locks the owned book; the share row may not exist yet. */
  async function lock(t: Tx, userId: string, id: string) {
    const [b] = await t.select({ id: books.id, doc: books.doc, version: books.version }).from(books).where(owned(userId, id)).for('update');
    if (!b) throw notFound();
    const [s] = await t.select().from(bookShares).where(eq(bookShares.bookId, b.id));
    return { b, s };
  }

  app.get('/api/books/:id/share', { ...auth, schema: { params: Params } }, req => state(req.user!.id, req.params.id));

  app.put('/api/books/:id/share', {
    ...auth, schema: { params: Params, body: z.object({ enabled: z.boolean().optional(), autoUpdate: z.boolean().optional() }) },
  }, async req => {
    const { enabled, autoUpdate } = req.body;
    await tx(async t => {
      const { b, s } = await lock(t, req.user!.id, req.params.id);
      if (!s) await t.insert(bookShares).values({ bookId: b.id, token: newToken(), enabled: !!enabled, autoUpdate: !!autoUpdate });
      else await t.update(bookShares).set({ enabled, autoUpdate, updatedAt: sql`now()` }).where(eq(bookShares.bookId, b.id));
      // first enable publishes; so does switching auto-update on (the share is then current)
      if ((enabled && !s?.publishedDoc) || (autoUpdate && !s?.autoUpdate)) await publish(t, b.id, b.doc, b.version);
    });
    return state(req.user!.id, req.params.id);
  });

  app.post('/api/books/:id/share/publish', { ...auth, schema: { params: Params } }, async req => {
    await tx(async t => {
      const { b, s } = await lock(t, req.user!.id, req.params.id);
      if (!s) throw notFound();
      await publish(t, b.id, b.doc, b.version);
    });
    return state(req.user!.id, req.params.id);
  });

  app.post('/api/books/:id/share/rotate', { ...auth, schema: { params: Params } }, async req => {
    await tx(async t => {
      const { b, s } = await lock(t, req.user!.id, req.params.id);
      if (!s) throw notFound();
      await t.update(bookShares).set({ token: newToken(), updatedAt: sql`now()` }).where(eq(bookShares.bookId, b.id));
    });
    return state(req.user!.id, req.params.id);
  });

  /* ---------- public: no login; unknown, disabled and deleted all read as the same 404 ---------- */
  const live = (token: string) => {
    if (!TOKEN.test(token)) throw notFound();
    return and(eq(bookShares.token, token), eq(bookShares.enabled, true), isNotNull(bookShares.publishedDoc), isNull(books.deletedAt));
  };
  const TokenParams = z.object({ token: z.string() });

  app.get('/api/s/:token', { config: publicLimit(60), schema: { params: TokenParams } }, async (req, reply) => {
    reply.header('X-Robots-Tag', 'noindex').header('Cache-Control', 'no-store');
    const [s] = await db.select({ doc: bookShares.publishedDoc, publishedAt: bookShares.publishedAt })
      .from(bookShares).innerJoin(books, eq(books.id, bookShares.bookId)).where(live(req.params.token));
    if (!s?.doc) throw notFound();
    return { ...meta(s.doc), doc: s.doc, publishedAt: s.publishedAt };
  });

  app.get('/api/s/:token/assets/:assetId', { config: publicLimit(600), schema: { params: TokenParams.extend({ assetId: z.string() }) } }, async (req, reply) => {
    reply.header('X-Robots-Tag', 'noindex');
    const { assetId } = req.params;
    if (!UUID.test(assetId)) throw notFound();
    // only images the published copy uses (hidden pages are gone from it), owned by the book's owner
    const [a] = await db.select({ mime: assets.mime }).from(bookShares)
      .innerJoin(books, eq(books.id, bookShares.bookId))
      .innerJoin(assets, and(eq(assets.id, assetId), eq(assets.ownerId, books.ownerId)))
      .where(and(live(req.params.token), sql`strpos(${bookShares.publishedDoc}::text, ${`"asset:${assetId}"`}) > 0`));
    const bytes = a && await pgAssetStorage(db).get(assetId);
    if (!a || !bytes) throw notFound();
    return reply.header('Cache-Control', 'private, max-age=300').type(a.mime).send(bytes); // short: turning sharing off bites within minutes
  });
}
