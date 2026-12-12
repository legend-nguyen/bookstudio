import { ASSET_REF, DATA_URL, DocSchema, letterRefs, mapStrings, withoutLetters, type Doc } from '@bs/shared';
import { and, desc, eq, gt, inArray, isNull, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import type { App } from './app';
import { MAX_IMAGE, pgAssetStorage, storeAsset } from './assets';
import { audioIds, keepTracks, readyTracks } from './audio';
import type { Db, Tx } from './db';
import { assets, bookMessages, bookRevisions, books, bookShares, bookStats } from './db/schema';
import { httpError } from './errors';
import { publish } from './shares';

const MAX_DOC = 2 * 1024 * 1024, KEEP_REVISIONS = 50;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const notFound = () => httpError(404, 'not_found', 'Không tìm thấy.');
export const Params = z.object({ id: z.string() });
const DocBody = z.object({ doc: z.unknown() });

const parse = (raw: unknown): Doc => {
  const r = DocSchema.safeParse(raw);
  if (!r.success) throw httpError(400, 'bad_doc', 'Tài liệu không hợp lệ: ' + z.prettifyError(r.error).slice(0, 500));
  return r.data;
};

/** A doc as it may be stored: valid, ≤ 2 MB, no data: URLs, and every asset ref is one of the owner's assets. */
async function storableDoc(db: Db, ownerId: string, raw: unknown): Promise<Doc> {
  const doc = parse(raw);
  if (Object.keys(doc.assets).length) throw httpError(400, 'bad_doc', 'doc.assets phải rỗng: ảnh được lưu riêng.');
  if (Buffer.byteLength(JSON.stringify(doc)) > MAX_DOC) throw httpError(413, 'doc_too_large', 'Sách lớn hơn 2 MB.');
  const refs = new Set<string>(); let inline = false;
  mapStrings(doc, s => { if (DATA_URL.test(s)) inline = true; else if (ASSET_REF.test(s)) refs.add(s.slice(6)); return s; });
  if (inline) throw httpError(400, 'data_url', 'Ảnh nhúng (data: URL) không được lưu trong sách.');
  const ids = [...refs];
  const known = ids.length && ids.every(i => UUID.test(i))
    ? await db.select({ id: assets.id }).from(assets).where(and(eq(assets.ownerId, ownerId), inArray(assets.id, ids))) : [];
  if (known.length !== ids.length) throw httpError(400, 'unknown_asset', 'Sách tham chiếu tới ảnh không tồn tại.');
  const tracks = audioIds(doc); // 'local:' refs may stay: a guest book keeps them until its songs are moved to the account
  if ((await readyTracks(db, ownerId, tracks)).size !== tracks.length) throw httpError(400, 'unknown_track', 'Sách tham chiếu tới bài nhạc không tồn tại.');
  return doc;
}
export const meta = (doc: Doc) => ({ title: doc.cover.title || doc.site.title, themeKey: doc.theme });

/** Keeps the newest 50 revisions of a book. */
const prune = (t: Tx, bookId: string) => t.execute(sql`delete from ${bookRevisions} where book_id = ${bookId} and id not in
  (select id from ${bookRevisions} where book_id = ${bookId} order by created_at desc, id desc limit ${KEEP_REVISIONS})`);

/** Writes the next version of a locked book: an 'autosave' revision at most every 5 minutes, republished if the share auto-updates. */
export async function saveDoc(t: Tx, bookId: string, version: number, doc: Doc) {
  const [b] = await t.update(books).set({ doc, ...meta(doc), version: version + 1, updatedAt: sql`now()` })
    .where(eq(books.id, bookId)).returning({ version: books.version, updatedAt: books.updatedAt });
  const recent = await t.select({ id: bookRevisions.id }).from(bookRevisions)
    .where(and(eq(bookRevisions.bookId, bookId), gt(bookRevisions.createdAt, sql`now() - interval '5 minutes'`))).limit(1);
  if (!recent.length) {
    await t.insert(bookRevisions).values({ bookId, version: b!.version, doc, reason: 'autosave' });
    await prune(t, bookId);
  }
  await publish(t, bookId, doc, b!.version, true);
  return b!;
}

/** Letters the doc shows that are not letters of this book with allowPublic (deleted, foreign, private or malformed). */
async function badLetterRefs(t: Tx, bookId: string, doc: Doc) {
  const refs = letterRefs(doc), ids = [...refs].filter(r => /^\d{1,15}$/.test(r)).map(Number);
  const ok = ids.length ? await t.select({ id: bookMessages.id }).from(bookMessages)
    .where(and(eq(bookMessages.bookId, bookId), eq(bookMessages.allowPublic, true), inArray(bookMessages.id, ids))) : [];
  for (const { id } of ok) refs.delete(String(id));
  return refs;
}

function decodeDataUrl(s: string): Buffer {
  const m = /^data:[^,]*?(;base64)?,(.*)$/s.exec(s);
  if (!m) throw httpError(400, 'bad_doc', 'data: URL không hợp lệ.');
  return m[1] ? Buffer.from(m[2]!, 'base64') : Buffer.from(decodeURIComponent(m[2]!));
}

/** Owned, live book; any other id (foreign, deleted, malformed) is a 404. */
export const owned = (userId: string, id: string) => {
  if (!UUID.test(id)) throw notFound();
  return and(eq(books.id, id), eq(books.ownerId, userId), isNull(books.deletedAt));
};

export function bookRoutes(app: App) {
  const { db, tx } = app;
  const auth = { onRequest: app.requireUser }; // before the body is read: anonymous uploads never get parsed
  const docLimit = { ...auth, bodyLimit: MAX_DOC + 64 * 1024 };
  const create = (ownerId: string, src: Doc, reason?: 'import') => tx(async t => {
    const doc = withoutLetters(src, letterRefs(src)) ?? src; // a new book has no letters yet
    const [b] = await t.insert(books).values({ ownerId, doc, ...meta(doc) }).returning({ id: books.id, version: books.version });
    await t.insert(bookStats).values({ bookId: b!.id });
    if (reason) await t.insert(bookRevisions).values({ bookId: b!.id, version: b!.version, doc, reason });
    return { id: b!.id };
  });

  const stat = (c: AnyPgColumn) => sql<number>`coalesce(${c}, 0)`.mapWith(Number);
  const counts = { likeCount: stat(bookStats.likeCount), unreadCount: stat(bookStats.unreadCount), pendingCount: stat(bookStats.pendingCount) };
  app.get('/api/books', auth, async req => db.select({ id: books.id, title: books.title, themeKey: books.themeKey, version: books.version, updatedAt: books.updatedAt, shared: sql<boolean>`coalesce(${bookShares.enabled}, false)`, ...counts })
    .from(books).leftJoin(bookShares, eq(bookShares.bookId, books.id)).leftJoin(bookStats, eq(bookStats.bookId, books.id)).where(and(eq(books.ownerId, req.user!.id), isNull(books.deletedAt))).orderBy(desc(books.updatedAt)));

  // the client sends the theme's default doc: defaultDoc() lives with the themes in apps/web
  app.post('/api/books', { ...docLimit, schema: { body: DocBody } }, async (req, reply) =>
    reply.code(201).send(await create(req.user!.id, await storableDoc(db, req.user!.id, req.body.doc))));

  app.get('/api/books/:id', { ...auth, schema: { params: Params } }, async req => {
    const [b] = await db.select({ id: books.id, version: books.version, doc: books.doc, updatedAt: books.updatedAt, ...counts })
      .from(books).leftJoin(bookStats, eq(bookStats.bookId, books.id)).where(owned(req.user!.id, req.params.id));
    if (!b) throw notFound();
    return b;
  });

  app.put('/api/books/:id', { ...docLimit, schema: { params: Params, body: DocBody } }, async (req, reply) => {
    const ifMatch = Number(String(req.headers['if-match'] ?? '').replace(/^W\/|"/g, '') || NaN);
    if (!Number.isInteger(ifMatch)) throw httpError(428, 'version_required', 'Thiếu header If-Match: <version>.');
    const where = owned(req.user!.id, req.params.id), doc = await storableDoc(db, req.user!.id, req.body.doc);
    const r = await tx(async t => {
      const [cur] = await t.select().from(books).where(where).for('update');
      if (!cur) throw notFound();
      if (cur.version !== ifMatch) return { conflict: { version: cur.version, doc: cur.doc, updatedAt: cur.updatedAt } };
      // under the book lock: a letter deleted meanwhile is either rejected here or stripped after this commits
      if ((await badLetterRefs(t, cur.id, doc)).size) throw httpError(400, 'bad_msg_ref', 'Sách tham chiếu tới thư không tồn tại hoặc không được phép công khai.');
      return { saved: await saveDoc(t, cur.id, cur.version, doc) };
    });
    return r.conflict ? reply.code(409).send(r.conflict) : r.saved;
  });

  app.delete('/api/books/:id', { ...auth, schema: { params: Params } }, async (req, reply) => {
    const r = await db.update(books).set({ deletedAt: sql`now()` }).where(owned(req.user!.id, req.params.id)).returning({ id: books.id });
    if (!r.length) throw notFound();
    return reply.code(204).send();
  });

  app.get('/api/books/:id/revisions', { ...auth, schema: { params: Params } }, async req => {
    const [b] = await db.select({ id: books.id }).from(books).where(owned(req.user!.id, req.params.id));
    if (!b) throw notFound();
    return db.select({ id: bookRevisions.id, version: bookRevisions.version, reason: bookRevisions.reason, createdAt: bookRevisions.createdAt })
      .from(bookRevisions).where(eq(bookRevisions.bookId, b.id)).orderBy(desc(bookRevisions.createdAt), desc(bookRevisions.id));
  });

  // the losing side of a save conflict, kept so neither copy is lost
  app.post('/api/books/:id/revisions', { ...docLimit, schema: { params: Params, body: DocBody } }, async (req, reply) => {
    const where = owned(req.user!.id, req.params.id), doc = await storableDoc(db, req.user!.id, req.body.doc);
    const r = await tx(async t => {
      const [cur] = await t.select({ id: books.id, version: books.version }).from(books).where(where);
      if (!cur) throw notFound();
      const [rev] = await t.insert(bookRevisions).values({ bookId: cur.id, version: cur.version, doc, reason: 'conflict' }).returning({ id: bookRevisions.id });
      await prune(t, cur.id);
      return rev!;
    });
    return reply.code(201).send(r);
  });

  app.post('/api/books/:id/revisions/:revId/restore', { ...auth, schema: { params: Params.extend({ revId: z.string() }) } }, async req => {
    const where = owned(req.user!.id, req.params.id), revId = /^\d{1,15}$/.test(req.params.revId) ? Number(req.params.revId) : null;
    if (revId === null) throw notFound();
    return tx(async t => {
      const [cur] = await t.select().from(books).where(where).for('update');
      const [rev] = cur ? await t.select().from(bookRevisions).where(and(eq(bookRevisions.id, revId), eq(bookRevisions.bookId, cur.id))) : [];
      if (!cur || !rev) throw notFound();
      const doc = withoutLetters(rev.doc, await badLetterRefs(t, cur.id, rev.doc)) ?? rev.doc; // deleted letters stay deleted
      await t.insert(bookRevisions).values({ bookId: cur.id, version: cur.version, doc: cur.doc, reason: 'restore' });
      const [b] = await t.update(books).set({ doc, ...meta(doc), version: cur.version + 1, updatedAt: sql`now()` })
        .where(eq(books.id, cur.id)).returning({ id: books.id, version: books.version, doc: books.doc, updatedAt: books.updatedAt });
      await prune(t, cur.id);
      await publish(t, cur.id, doc, b!.version, true);
      return b!;
    });
  });

  /* ---------- assets ---------- */
  app.post('/api/assets', { ...auth, config: { rateLimit: { max: 60, timeWindow: '1 minute' } } }, async req => {
    const file = await req.file({ limits: { fileSize: MAX_IMAGE, files: 1 } });
    if (!file) throw httpError(400, 'no_file', 'Thiếu tệp ảnh.');
    return { id: await storeAsset(tx, req.user!.id, await file.toBuffer()) };
  });

  app.get('/api/assets/:id', { ...auth, schema: { params: Params } }, async (req, reply) => {
    if (!UUID.test(req.params.id)) throw notFound();
    const [a] = await db.select({ mime: assets.mime, sha256: assets.sha256 }).from(assets).where(and(eq(assets.id, req.params.id), eq(assets.ownerId, req.user!.id)));
    if (!a) throw notFound();
    const etag = `"${a.sha256}"`;
    reply.header('ETag', etag).header('Cache-Control', 'private, max-age=31536000, immutable');
    if (req.headers['if-none-match'] === etag) return reply.code(304).send();
    const bytes = await pgAssetStorage(db).get(req.params.id);
    if (!bytes) throw notFound();
    return reply.type(a.mime).send(bytes);
  });

  /* ---------- import of a guest/legacy export (images inlined as data URLs) ---------- */
  app.post('/api/import', {
    ...auth, bodyLimit: 64 * 1024 * 1024, config: { rateLimit: { max: 10, timeWindow: '1 minute' } }, schema: { body: DocBody },
  }, async (req, reply) => {
    const userId = req.user!.id, src = parse(req.body.doc), ids = new Map<string, string>(); // data URL → asset id
    const inline: string[] = [];
    mapStrings({ ...src, assets: Object.values(src.assets) }, s => { if (DATA_URL.test(s)) inline.push(s); return s; });
    for (const url of inline) if (!ids.has(url)) ids.set(url, await storeAsset(tx, userId, decodeDataUrl(url)));
    const ref = (url: string | undefined) => (url && ids.has(url) ? 'asset:' + ids.get(url) : '');
    // 'asset:<key>' → the image stored for doc.assets[key] (dangling refs become an empty frame); inline data URLs too
    const mapped = mapStrings({ ...src, assets: {} }, s => ASSET_REF.test(s) ? ref(src.assets[s.slice(6)]) : DATA_URL.test(s) ? ref(s) : s) as Doc;
    const doc = keepTracks(mapped, await readyTracks(db, userId, audioIds(mapped))); // another account's songs are not exported: their refs go
    return reply.code(201).send(await create(userId, await storableDoc(db, userId, doc), 'import'));
  });
}
