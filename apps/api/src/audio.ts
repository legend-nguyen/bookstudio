// Phase 14b: the account's uploaded music (and phase 20a voice notes: kind 'voice', own quota; the recorder's checkbox confirms rights at upload). Metadata in audio_tracks (Postgres); the bytes in the bucket (storage.ts),
// uploaded and fetched by the browser itself through presigned URLs.
import { AUDIO_EXT, limitsOf, mapTracks, quotaError, sniffAudio, trackLimitError, trackRefs, trackUsage, type AudioMime, type Doc, type TrackRef } from '@bs/shared';
import { and, desc, eq, inArray, isNotNull, isNull, lt, ne, or, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { z } from 'zod';
import type { App } from './app';
import { notFound, Params, UUID } from './books';
import type { Db, Tx } from './db';
import { audioTracks, bookMessages, books, bookShares } from './db/schema';
import { httpError } from './errors';
import { AUDIO_CACHE, sweepOrphans, type BucketStorage } from './storage';
import { lockOwner } from './assets';
import { deleteLetters } from './letters';

const SNIFF = 64 * 1024;
const MIMES = Object.keys(AUDIO_EXT) as [AudioMime, ...AudioMime[]];
const ref = (id: string): TrackRef => `audio:${id}`;
type Row = typeof audioTracks.$inferSelect;
const view = (a: Row) => ({ ref: ref(a.id), id: a.id, title: a.title, artist: a.artist, durationMs: a.durationMs, bytes: a.bytes, gainDb: a.gainDb, rightsConfirmed: !!a.rightsConfirmedAt, status: a.status, kind: a.kind, peaks: a.peaks });
/** Playable from a share link: rights confirmed (music: the library checkbox; voice: the recorder's, at upload; `kind` is the client's word). */
export const shareable = () => isNotNull(audioTracks.rightsConfirmedAt);

/** Ids of the doc's 'audio:' refs. */
export const audioIds = (doc: Doc) => [...trackRefs(doc)].flatMap(r => (r.startsWith('audio:') ? [r.slice(6)] : []));
/** Clips of the voice wishes (phase 20b) a book may show: letters to it whose sender allowed them in public. `book` may be a column. */
export const wishClips = (book: string | SQL | AnyPgColumn) => sql`${audioTracks.id} in (select ${bookMessages.voiceId} from ${bookMessages} where ${bookMessages.bookId} = ${book} and ${bookMessages.allowPublic})`;
/** Which of `ids` are ready tracks of `owner` (also shareable when `confirmed`), or with `bookId` voice wishes to that book. `owner` may be a subquery. */
export async function readyTracks(db: Db | Tx, owner: string | SQL, ids: string[], confirmed = false, bookId?: string) {
  if (!ids.length) return new Set<string>();
  const rows = await db.select({ id: audioTracks.id }).from(audioTracks).where(and(
    bookId ? or(eq(audioTracks.ownerId, owner), wishClips(bookId)) : eq(audioTracks.ownerId, owner), inArray(audioTracks.id, ids), eq(audioTracks.status, 'ready'), confirmed ? shareable() : undefined));
  return new Set(rows.map(r => r.id));
}
/** A voice wish's clip goes with its letter (rows already deleted, so the FK no longer points at it), unless the sender also uses it
 *  in one of their own books (draft or published copy): then it stays in their library. Returns the bucket keys to delete. */
export async function dropClips(t: Db | Tx, ids: (string | null)[]) {
  const v = ids.filter((i): i is string => !!i);
  if (!v.length) return [];
  const needle = sql`'"audio:' || ${audioTracks.id}::text || '"'`;
  const inUse = sql`exists(select 1 from ${books} b left join ${bookShares} s on s.book_id = b.id where b.owner_id = ${audioTracks.ownerId}
    and (strpos(b.doc::text, ${needle}) > 0 or strpos(coalesce(s.published_doc::text, ''), ${needle}) > 0))`;
  return (await t.delete(audioTracks).where(and(inArray(audioTracks.id, v), sql`not ${inUse}`)).returning({ k: audioTracks.storageKey })).map(r => r.k);
}
/** Letters (and their clips) of books about to be hard-deleted: the FK cascade would leave the senders' clips behind. Returns the bucket keys. */
export async function dropBookLetters(t: Db | Tx, bookIds: SQL) {
  const rows = await t.delete(bookMessages).where(sql`${bookMessages.bookId} in (${bookIds})`).returning({ v: bookMessages.voiceId });
  return dropClips(t, rows.map(r => r.v));
}
/** The doc without 'audio:' refs outside `keep` and, when `local`, without the guest's 'local:' refs. Same object when nothing goes. */
export const keepTracks = (doc: Doc, keep: Set<string>, local = false) =>
  mapTracks(doc, r => (r.startsWith('audio:') ? (keep.has(r.slice(6)) ? r : null) : local && r.startsWith('local:') ? null : r));

const usage = (t: Db | Tx, where: SQL | undefined) => t.select({ count: sql<number>`count(*)`.mapWith(Number), bytes: sql<number>`coalesce(sum(${audioTracks.bytes}), 0)`.mapWith(Number) })
  .from(audioTracks).where(where).then(r => r[0]!);

/** npm run audio:gc — 'pending' rows older than 1 h (their presigned PUT expired long ago) and objects under audio/ and voice/ that no row names. */
export async function gcAudio(db: Db, storage: BucketStorage) {
  const stale = await db.delete(audioTracks).where(and(eq(audioTracks.status, 'pending'), lt(audioTracks.createdAt, sql`now() - interval '1 hour'`)))
    .returning({ key: audioTracks.storageKey });
  await storage.delete(stale.map(r => r.key));
  const named = async (b: string[]) => (await db.select({ k: audioTracks.storageKey }).from(audioTracks).where(inArray(audioTracks.storageKey, b))).map(r => r.k);
  const orphans = await sweepOrphans(storage, 'audio/', named) + await sweepOrphans(storage, 'voice/', named);
  return { pending: stale.length, orphans };
}

const title = z.string().trim().min(1).max(120), artist = z.string().trim().max(120).nullish().transform(s => s || null);
const Kind = z.enum(['music', 'voice']).default('music');
const UploadBody = z.object({ sha256: z.string().regex(/^[0-9a-f]{64}$/), bytes: z.number().int().positive(), mime: z.enum(MIMES), durationMs: z.number().int().positive(), title, artist,
  kind: Kind, peaks: z.array(z.number().int().min(0).max(1000)).length(64).optional(), rightsConfirmed: z.boolean().optional() });
const PatchBody = z.object({ title: title.optional(), artist: artist.optional(), gainDb: z.number().min(-24).max(24).nullable().optional(), rightsConfirmed: z.boolean().optional() });

export function audioRoutes(app: App) {
  const { db, tx, storage } = app;
  const auth = { onRequest: app.requireUser };
  const bucket = () => { if (!storage) throw httpError(503, 'storage_off', 'Máy chủ chưa được cấu hình kho lưu nhạc.'); return storage; };
  const mine = (userId: string, id: string) => { if (!UUID.test(id)) throw notFound(); return and(eq(audioTracks.id, id), eq(audioTracks.ownerId, userId)); };
  const one = async (userId: string, id: string) => { const [a] = await db.select().from(audioTracks).where(mine(userId, id)); if (!a) throw notFound(); return a; };

  app.get('/api/audio', { ...auth, schema: { querystring: z.object({ kind: Kind }) } }, async req => {
    const owner = and(eq(audioTracks.ownerId, req.user!.id), eq(audioTracks.kind, req.query.kind));
    return {
      tracks: (await db.select().from(audioTracks).where(and(owner, eq(audioTracks.status, 'ready'))).orderBy(desc(audioTracks.createdAt))).map(view),
      used: await usage(db, owner), // pending uploads count too
      limits: limitsOf(req.query.kind).account,
    };
  });

  app.post('/api/audio/uploads', { ...auth, config: { rateLimit: { max: 30, timeWindow: '1 minute' } }, schema: { body: UploadBody } }, async (req, reply) => {
    const b = req.body, userId = req.user!.id, s = bucket();
    const tooBig = trackLimitError(b.bytes, b.durationMs, b.kind);
    if (tooBig) throw httpError(413, 'track_too_large', tooBig);
    const r = await tx(async t => {
      await lockOwner(t, userId);
      const [dup] = await t.select().from(audioTracks).where(and(eq(audioTracks.ownerId, userId), eq(audioTracks.sha256, b.sha256)));
      // shortcut: the same bytes uploaded once as music and once as voice share one row (the first kind wins); fine for real recordings
      if (dup?.status === 'ready') {
        if (b.rightsConfirmed && !dup.rightsConfirmedAt) await t.update(audioTracks).set({ rightsConfirmedAt: sql`now()` }).where(eq(audioTracks.id, dup.id));
        return { id: dup.id, existing: true as const };
      }
      const quota = quotaError(await usage(t, and(eq(audioTracks.ownerId, userId), eq(audioTracks.kind, b.kind), dup ? ne(audioTracks.id, dup.id) : undefined)), b.bytes, limitsOf(b.kind).account, b.kind === 'voice' ? 'lời nhắn' : 'bài');
      if (quota) throw httpError(413, 'audio_quota', quota);
      const row = { mime: b.mime, bytes: b.bytes, durationMs: b.durationMs, title: b.title, artist: b.artist, kind: b.kind, peaks: b.peaks ?? null, rightsConfirmedAt: b.rightsConfirmed ? sql`now()` : null,
        storageKey: `${b.kind === 'voice' ? 'voice' : 'audio'}/${userId}/${b.sha256}.${AUDIO_EXT[b.mime]}` };
      if (dup) { await t.update(audioTracks).set(row).where(eq(audioTracks.id, dup.id)); return { id: dup.id, key: row.storageKey }; } // an unfinished earlier try
      const [a] = await t.insert(audioTracks).values({ ownerId: userId, sha256: b.sha256, ...row }).returning({ id: audioTracks.id });
      return { id: a!.id, key: row.storageKey };
    });
    if ('existing' in r) return r;
    // the browser must send exactly these headers (Content-Length is set from the file): they are in the signature
    return reply.code(201).send({ id: r.id, uploadUrl: await s.presignPut(r.key, { type: b.mime, bytes: b.bytes }), headers: { 'Content-Type': b.mime, 'Cache-Control': AUDIO_CACHE } });
  });

  // the bucket is the only witness of what was uploaded: size and type from HEAD, container from the first 64 KB
  app.post('/api/audio/:id/complete', { ...auth, schema: { params: Params } }, async req => {
    const a = await one(req.user!.id, req.params.id), s = bucket();
    if (a.status === 'ready') return view(a);
    const h = await s.head(a.storageKey);
    const ok = !!h && h.bytes === a.bytes && h.type === a.mime && sniffAudio(await s.read(a.storageKey, SNIFF)) === a.mime;
    if (!ok) {
      await db.delete(audioTracks).where(eq(audioTracks.id, a.id));
      if (h) await s.delete([a.storageKey]);
      throw httpError(422, 'bad_upload', h ? 'Tệp đã tải lên không khớp với bài nhạc (kích thước hoặc định dạng).' : 'Máy chủ chưa nhận được tệp nhạc, hãy thử lại.');
    }
    const [r] = await db.update(audioTracks).set({ status: 'ready' }).where(eq(audioTracks.id, a.id)).returning();
    return view(r!);
  });

  // the owner's tracks, and the voice wishes their books show (a visitor's clip, played in the editor)
  app.get('/api/audio/:id/url', { ...auth, schema: { params: Params } }, async (req, reply) => {
    if (!UUID.test(req.params.id)) throw notFound();
    const uid = req.user!.id, s = bucket();
    const [a] = await db.select().from(audioTracks).where(and(eq(audioTracks.id, req.params.id), or(eq(audioTracks.ownerId, uid),
      wishClips(sql`any(select ${books.id} from ${books} where ${books.ownerId} = ${uid} and ${books.deletedAt} is null)`))));
    if (a?.status !== 'ready') throw notFound();
    reply.header('Cache-Control', 'no-store');
    return { ...(await s.presignGet(a.storageKey)), title: a.title, artist: a.artist, gainDb: a.gainDb };
  });

  app.patch('/api/audio/:id', { ...auth, schema: { params: Params, body: PatchBody } }, async req => {
    const { rightsConfirmed, ...set } = req.body;
    const [a] = await db.update(audioTracks).set({ ...set, ...(rightsConfirmed === undefined ? {} : { rightsConfirmedAt: rightsConfirmed ? sql`coalesce(${audioTracks.rightsConfirmedAt}, now())` : null }) })
      .where(mine(req.user!.id, req.params.id)).returning();
    if (!a) throw notFound();
    return view(a);
  });

  /** Books (and pages) of the owner that play this track: the delete confirmation lists them. */
  app.get('/api/audio/:id/usage', { ...auth, schema: { params: Params } }, async req => {
    const a = await one(req.user!.id, req.params.id);
    const rows = await db.select({ id: books.id, title: books.title, doc: books.doc }).from(books)
      .where(and(eq(books.ownerId, a.ownerId), isNull(books.deletedAt), sql`strpos(${books.doc}::text, ${`"${ref(a.id)}"`}) > 0`));
    return rows.map(b => ({ bookId: b.id, title: b.title ?? '', where: trackUsage(b.doc, ref(a.id)) })).filter(b => b.where.length);
  });

  // the ref leaves every book of the owner (draft and published copy) in the same transaction; the object goes after it
  app.delete('/api/audio/:id', { ...auth, schema: { params: Params } }, async (req, reply) => {
    const userId = req.user!.id;
    const key = await tx(async t => {
      const [a] = await t.select().from(audioTracks).where(mine(userId, req.params.id)).for('update');
      if (!a) throw notFound();
      const needle = `"${ref(a.id)}"`, drop = (d: Doc) => mapTracks(d, r => (r === ref(a.id) ? null : r));
      const hit = await t.select({ id: books.id, doc: books.doc, version: books.version, pub: bookShares.publishedDoc }).from(books)
        .leftJoin(bookShares, eq(bookShares.bookId, books.id))
        .where(and(eq(books.ownerId, userId), sql`(strpos(${books.doc}::text, ${needle}) > 0 or strpos(coalesce(${bookShares.publishedDoc}::text, ''), ${needle}) > 0)`))
        .for('update', { of: books });
      for (const b of hit) {
        const doc = drop(b.doc), pub = b.pub && drop(b.pub);
        if (doc !== b.doc) await t.update(books).set({ doc, version: b.version + 1, updatedAt: sql`now()` }).where(eq(books.id, b.id));
        if (pub !== b.pub) await t.update(bookShares).set({ publishedDoc: pub, updatedAt: sql`now()` }).where(eq(bookShares.bookId, b.id));
      }
      await deleteLetters(t, eq(bookMessages.voiceId, a.id)); // a voice wish sent with it: its body may be empty, so the letter goes too
      await t.delete(audioTracks).where(eq(audioTracks.id, a.id));
      return a.storageKey;
    });
    await storage?.delete([key]).catch((e: unknown) => req.log.warn({ err: e }, 'audio object left for audio:gc'));
    return reply.code(204).send();
  });
}
