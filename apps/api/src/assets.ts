// Phase 15a: images live in the bucket (images/<ownerId>/<assetId>/full.webp + thumb.webp), normalized to WebP by the
// browser and PUT straight to presigned URLs; Postgres keeps metadata only (15b moved the old asset_blobs bytes there too).
import { randomUUID } from 'node:crypto';
import { ASSET_REF, mapStrings, type Doc } from '@bs/shared';
import { and, eq, inArray, isNotNull, lt, ne, or, sql, type SQL } from 'drizzle-orm';
import { imageSize } from 'image-size';
import { z } from 'zod';
import type { App } from './app';
import { dropBookLetters } from './audio';
import { notFound, Params, UUID } from './books';
import type { Db, Tx } from './db';
import { assets, bookShares, books, sessions, shareUnlockFails, users } from './db/schema';
import { httpError } from './errors';
import { AUDIO_CACHE as IMMUTABLE, sweepOrphans, type BucketStorage } from './storage';

export const MAX_IMAGE = 15 * 1024 * 1024;
const SNIFF = 64 * 1024, MAX_EDGE = 1600, WEBP = 'image/webp';
const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', webp: WEBP, gif: 'image/gif' };
export const imageKey = (ownerId: string, id: string, size: 'full' | 'thumb', ext = 'webp') => `images/${ownerId}/${id}/${size}.${ext}`;

/** Type from magic bytes (image-size), never from the client's Content-Type or file name. */
export function sniffImage(bytes: Uint8Array) {
  let r: ReturnType<typeof imageSize> | null = null;
  try { r = imageSize(bytes); } catch { /* not an image it knows */ }
  const mime = r?.type && MIME[r.type];
  if (!r || !mime) throw httpError(415, 'unsupported_image', 'Chỉ nhận ảnh PNG, JPEG, WebP hoặc GIF.');
  return { mime, width: r.width, height: r.height };
}
const webpSize = (b: Uint8Array) => { try { const m = sniffImage(b); return m.mime === WEBP ? m : null; } catch { return null; } };

/** Parallel uploads of one owner see each other in the quota (row lock on the user, held until the tx ends). */
export const lockOwner = (t: Tx, ownerId: string) => t.execute(sql`select 1 from ${users} where id = ${ownerId} for update`);
/** 413 when `extra` more bytes would pass the owner's quota (full + thumb, pending included; `except` = a row being replaced). */
async function assertQuota(t: Tx, ownerId: string, quotaMb: number, extra: number, except?: string) {
  const [r] = await t.select({ n: sql<number>`coalesce(sum(${assets.bytes} + coalesce(${assets.thumbBytes}, 0)), 0)`.mapWith(Number) })
    .from(assets).where(and(eq(assets.ownerId, ownerId), except ? ne(assets.id, except) : undefined));
  if (r!.n + extra > quotaMb * 1024 * 1024) throw httpError(413, 'image_quota', `Đã dùng hết ${quotaMb} MB dành cho ảnh. Hãy xoá bớt ảnh không dùng.`);
}

/** Ids of the doc's 'asset:<uuid>' refs. */
export function assetIds(doc: Doc) {
  const ids = new Set<string>();
  mapStrings(doc, s => { if (ASSET_REF.test(s) && UUID.test(s.slice(6))) ids.add(s.slice(6)); return s; });
  return [...ids];
}

export type AssetUrls = Record<string, { full: string; thumb: string; expiresAt: Date }>;
/** Signed GET URLs of the ready images among `ids` owned by `owner` (may be a subquery). Hour-bucket signing keeps the URLs stable. */
export async function assetUrls(db: Db | Tx, storage: BucketStorage | null, owner: string | SQL, ids: string[]): Promise<AssetUrls> {
  const out: AssetUrls = {};
  if (!storage || !ids.length) return out;
  const rows = await db.select({ id: assets.id, full: assets.storageKey, thumb: assets.thumbKey }).from(assets)
    .where(and(eq(assets.ownerId, owner), inArray(assets.id, ids), eq(assets.status, 'ready'), isNotNull(assets.storageKey)));
  await Promise.all(rows.map(async r => {
    const [f, t] = await Promise.all([storage.presignGet(r.full!), r.thumb ? storage.presignGet(r.thumb) : null]);
    out[r.id] = { full: f.url, thumb: t ? t.url : f.url, expiresAt: f.expiresAt };
  }));
  return out;
}

/** Fallback for one image (an <img> before the map has it): a short-lived redirect to the signed URL.
 *  `Cache-Control` short: turning sharing off bites within minutes. */
export async function sendAsset(app: App, reply: import('fastify').FastifyReply, a: typeof assets.$inferSelect, size?: 'full' | 'thumb') {
  reply.header('Cache-Control', 'private, max-age=300');
  if (!a.storageKey || !app.storage || a.status !== 'ready') throw notFound();
  return reply.redirect((await app.storage.presignGet(size === 'thumb' && a.thumbKey ? a.thumbKey : a.storageKey)).url, 302);
}

const keysOf = (rows: { k: string | null; t: string | null }[]) => rows.flatMap(r => [r.k, r.t].filter((k): k is string => !!k));
const ref = (col: string) => sql.raw(`strpos(${col}::text, 'asset:' || a.id::text) > 0`);

/** Deletes the ready images matching `where` (alias `a`) that no live book, revision or published share of their owner
 *  references and no video clip has as its poster, then their bucket objects (a failed bucket delete leaves orphans for the daily gc sweep). */
async function deleteUnused(db: Db, storage: BucketStorage | null, where: SQL) {
  // each candidate owner's docs are cast to text once (not once per asset); compared as text so a malformed match can't fail a ::uuid cast
  const r = await db.execute<{ k: string | null; t: string | null }>(sql`
    with owners as (select distinct a.owner_id from assets a where a.status = 'ready' and ${where}),
    live as (select b.id, b.owner_id, b.doc from books b where b.deleted_at is null and b.owner_id in (select owner_id from owners)),
    docs as (select owner_id o, doc::text d from live
      union all select l.owner_id, r.doc::text from book_revisions r join live l on l.id = r.book_id
      union all select l.owner_id, s.published_doc::text from book_shares s join live l on l.id = s.book_id),
    used as materialized (select distinct o, m.x[1] id from docs cross join lateral regexp_matches(d, 'asset:([0-9a-f-]{36})', 'g') as m(x))
    delete from assets a where a.status = 'ready' and ${where}
      and not exists (select 1 from used u where u.o = a.owner_id and u.id = a.id::text)
      and not exists (select 1 from video_clips v where v.poster_asset_id = a.id)
    returning a.storage_key as k, a.thumb_key as t`);
  if (storage) await storage.delete(keysOf(r.rows));
  return r.rowCount ?? 0;
}

/** A deleted book (DELETE /api/books/:id, already soft-deleted): its images right away, unless another live book still uses them. */
export const deleteBookImages = (db: Db, storage: BucketStorage | null, ownerId: string, bookId: string) => deleteUnused(db, storage, sql`a.owner_id = ${ownerId} and (
  exists (select 1 from books b where b.id = ${bookId} and ${ref('b.doc')})
  or exists (select 1 from book_revisions r where r.book_id = ${bookId} and ${ref('r.doc')})
  or exists (select 1 from book_shares s where s.book_id = ${bookId} and ${ref('s.published_doc')}))`);

/** These images of the owner (a deleted clip's poster), unless a book, revision, share or clip still uses them. */
export const deleteImages = (db: Db, storage: BucketStorage | null, ownerId: string, ids: string[]) =>
  deleteUnused(db, storage, sql`a.owner_id = ${ownerId} and a.id in (${sql.join(ids.map(i => sql`${i}::uuid`), sql`, `)})`);

/** npm run assets:gc + the daily cron — 'pending' uploads older than 1 h; ready images older than 1 day that no live book,
 *  revision or published share of their owner references; objects under images/ that no row names. */
export async function gcAssets(db: Db, storage: BucketStorage | null) {
  const cols = { k: assets.storageKey, t: assets.thumbKey };
  // books deleted in 'Sách của tôi' go for good (revisions, shares, stats, letters by FK cascade); their images were already
  // dropped by DELETE /api/books/:id, or are swept as unused right below
  const wishes = await dropBookLetters(db, sql`select ${books.id} from ${books} where ${books.deletedAt} is not null`); // visitors' voice clips do not cascade with them
  await db.delete(books).where(isNotNull(books.deletedAt));
  if (storage) await storage.delete(wishes);
  await db.delete(sessions).where(lt(sessions.expiresAt, sql`now()`)); // else every sign-in leaves a row forever
  await db.delete(shareUnlockFails).where(lt(shareUnlockFails.since, sql`now() - interval '1 day'`)); // wrong password tries, long out of their window
  const pending = await db.delete(assets).where(and(eq(assets.status, 'pending'), lt(assets.createdAt, sql`now() - interval '1 hour'`))).returning(cols);
  // 50 owners per statement: one statement would hold every owner's docs as text at once, and a timeout would undo all of it.
  // shortcut: still reads every image owner's docs each night, fine to a few thousand books; past that, only re-check owners whose books changed since the last run
  const old = sql`a.created_at < now() - interval '1 day'`, owners = (await db.execute<{ o: string }>(sql`select distinct owner_id o from assets a where a.status = 'ready' and ${old}`)).rows.map(r => r.o);
  let unused = 0;
  for (let i = 0; i < owners.length; i += 50) unused += await deleteUnused(db, storage, sql`${old} and a.owner_id in (${sql.join(owners.slice(i, i + 50).map(o => sql`${o}`), sql`, `)})`);
  let orphans = 0;
  if (storage) {
    await storage.delete(keysOf(pending));
    // objects under 1 h old are skipped: a presigned PUT may land before a row that is still being written
    orphans = await sweepOrphans(storage, 'images/', async b => keysOf(await db.select(cols).from(assets).where(or(inArray(assets.storageKey, b), inArray(assets.thumbKey, b)))), Date.now() - 3_600_000);
    // link-preview JPEGs (phase 17) no share points at any more: replaced, failed checks, hard-deleted books
    orphans += await sweepOrphans(storage, 'shares/', async b => (await db.select({ k: bookShares.ogKey }).from(bookShares).where(inArray(bookShares.ogKey, b))).map(r => r.k), Date.now() - 3_600_000);
  }
  return { pending: pending.length, unused, orphans };
}

const hex64 = z.string().regex(/^[0-9a-f]{64}$/), edge = z.number().int().min(1).max(MAX_EDGE), size = z.number().int().positive().max(MAX_IMAGE);
const UploadBody = z.object({ sourceSha256: hex64, sha256: hex64, bytes: size, thumbBytes: size, width: edge, height: edge });
const UrlsBody = z.object({ ids: z.array(z.string()).max(1000) });
export const SizeQuery = z.object({ size: z.enum(['full', 'thumb']).optional() });

export function imageRoutes(app: App) {
  const { db, tx, storage, config } = app;
  const auth = { onRequest: app.requireUser };
  const bucket = () => { if (!storage) throw httpError(503, 'storage_off', 'Máy chủ chưa được cấu hình kho lưu ảnh.'); return storage; };
  const mine = (userId: string, id: string) => { if (!UUID.test(id)) throw notFound(); return and(eq(assets.id, id), eq(assets.ownerId, userId)); };
  const one = async (userId: string, id: string) => { const [a] = await db.select().from(assets).where(mine(userId, id)); if (!a) throw notFound(); return a; };
  const urlsOf = async (userId: string, id: string) => (await assetUrls(db, storage, userId, [id]))[id];

  app.post('/api/assets/uploads', { ...auth, config: { rateLimit: { max: 120, timeWindow: '1 minute' } }, schema: { body: UploadBody } }, async (req, reply) => {
    const b = req.body, userId = req.user!.id, s = bucket();
    const r = await tx(async t => {
      await lockOwner(t, userId);
      const dups = await t.select().from(assets).where(and(eq(assets.ownerId, userId), or(eq(assets.sourceSha256, b.sourceSha256), eq(assets.sha256, b.sha256))));
      const ready = dups.find(d => d.status === 'ready'), dup = dups[0];
      if (ready) return { id: ready.id, existing: true as const };
      await assertQuota(t, userId, config.IMAGE_QUOTA_MB, b.bytes + b.thumbBytes, dup?.id);
      const id = dup?.id ?? randomUUID();
      const row = { sha256: b.sha256, sourceSha256: b.sourceSha256, mime: WEBP, format: 'webp', bytes: b.bytes, thumbBytes: b.thumbBytes, width: b.width, height: b.height,
        storageKey: imageKey(userId, id, 'full'), thumbKey: imageKey(userId, id, 'thumb'), status: 'pending' as const };
      if (dup) await t.update(assets).set(row).where(eq(assets.id, dup.id)); // an unfinished earlier try
      else await t.insert(assets).values({ id, ownerId: userId, ...row });
      return { id, full: row.storageKey, thumb: row.thumbKey };
    });
    if ('existing' in r) return { ...r, urls: await urlsOf(userId, r.id) };
    // the browser must send exactly these headers (Content-Length is set from the blob): they are in the signature
    return reply.code(201).send({
      id: r.id, fullUrl: await s.presignPut(r.full, { type: WEBP, bytes: b.bytes }), thumbUrl: await s.presignPut(r.thumb, { type: WEBP, bytes: b.thumbBytes }),
      headers: { 'Content-Type': WEBP, 'Cache-Control': IMMUTABLE },
    });
  });

  // the bucket is the only witness of what was uploaded: sizes and type from HEAD, RIFF/WEBP + dimensions from the first 64 KB
  app.post('/api/assets/:id/complete', { ...auth, schema: { params: Params } }, async req => {
    const a = await one(req.user!.id, req.params.id), s = bucket();
    if (a.status === 'ready') return { id: a.id, urls: await urlsOf(a.ownerId, a.id) };
    const [hf, ht] = await Promise.all([s.head(a.storageKey!), s.head(a.thumbKey!)]);
    let ok = hf?.bytes === a.bytes && hf.type === WEBP && ht?.bytes === a.thumbBytes && ht.type === WEBP;
    if (ok) {
      const [full, thumb] = await Promise.all([webpSize(await s.read(a.storageKey!, SNIFF)), webpSize(await s.read(a.thumbKey!, SNIFF))]);
      ok = !!thumb && full?.width === a.width && full.height === a.height;
    }
    if (!ok) {
      await db.delete(assets).where(eq(assets.id, a.id));
      await s.delete([a.storageKey!, a.thumbKey!]);
      throw httpError(422, 'bad_upload', hf ? 'Ảnh đã tải lên không khớp (kích thước hoặc định dạng).' : 'Máy chủ chưa nhận được ảnh, hãy thử lại.');
    }
    await db.update(assets).set({ status: 'ready' }).where(eq(assets.id, a.id));
    return { id: a.id, urls: await urlsOf(a.ownerId, a.id) };
  });

  // new images and the client's refresh 5 min before expiresAt: one call for all of them
  app.post('/api/assets/urls', { ...auth, config: { rateLimit: { max: 60, timeWindow: '1 minute' } }, schema: { body: UrlsBody } }, async (req, reply) => {
    reply.header('Cache-Control', 'no-store');
    return assetUrls(db, storage, req.user!.id, req.body.ids.filter(i => UUID.test(i)));
  });

  app.get('/api/assets/:id', { ...auth, schema: { params: Params, querystring: SizeQuery } }, async (req, reply) =>
    sendAsset(app, reply, await one(req.user!.id, req.params.id), req.query.size));
}
