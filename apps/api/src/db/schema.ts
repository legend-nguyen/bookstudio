import { sql } from 'drizzle-orm';
import {
  bigint, bigserial, boolean, char, check, customType, index, integer, jsonb, pgEnum, pgTable, primaryKey, real, smallint, text, timestamp, unique, uniqueIndex, uuid, varchar,
  type AnyPgColumn,
} from 'drizzle-orm/pg-core';
import type { Doc } from '@bs/shared';

const citext = customType<{ data: string }>({ dataType: () => 'citext' });
const tstz = (name: string) => timestamp(name, { withTimezone: true });
const pk = () => uuid('id').primaryKey().defaultRandom();
const createdAt = () => tstz('created_at').notNull().defaultNow();

export const users = pgTable('users', {
  id: pk(),
  googleSub: text('google_sub').notNull().unique(),
  email: citext('email').notNull(),
  name: text('name'),
  avatarUrl: text('avatar_url'),
  createdAt: createdAt(),
  lastLoginAt: tstz('last_login_at').notNull().defaultNow(),
});

export const sessions = pgTable('sessions', {
  id: text('id').primaryKey(), // sha256(token) hex — the raw token only ever lives in the cookie
  userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  expiresAt: tstz('expires_at').notNull(),
  createdAt: createdAt(),
  userAgent: text('user_agent'),
}, t => [index('sessions_user_id_idx').on(t.userId)]);

export const books = pgTable('books', {
  id: pk(),
  ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: text('title'),
  themeKey: text('theme_key'),
  doc: jsonb('doc').$type<Doc>().notNull(),
  version: integer('version').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: tstz('updated_at').notNull().defaultNow(),
  deletedAt: tstz('deleted_at'),
}, t => [index('books_owner_updated_idx').on(t.ownerId, t.updatedAt.desc()).where(sql`${t.deletedAt} is null`)]);

export const revisionReason = pgEnum('revision_reason', ['autosave', 'import', 'restore', 'conflict']);

export const bookRevisions = pgTable('book_revisions', {
  id: bigserial('id', { mode: 'number' }).primaryKey(),
  bookId: uuid('book_id').notNull().references(() => books.id, { onDelete: 'cascade' }),
  version: integer('version').notNull(),
  doc: jsonb('doc').$type<Doc>().notNull(),
  reason: revisionReason('reason').notNull(),
  createdAt: createdAt(),
}, t => [index('book_revisions_book_created_idx').on(t.bookId, t.createdAt.desc())]);

export const assets = pgTable('assets', {
  id: pk(),
  ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  sha256: char('sha256', { length: 64 }).notNull(), // of the stored bytes (the WebP for bucket images)
  mime: text('mime').notNull(),
  bytes: integer('bytes').notNull(),
  width: integer('width'),
  height: integer('height'),
  createdAt: createdAt(),
  // Phase 15a: bytes in the bucket (images/<ownerId>/<id>/full.webp, thumb.webp); always set since 15b (nullable from the asset_blobs era)
  storageKey: text('storage_key').unique(),
  thumbKey: text('thumb_key'), // null = the full image serves as its own thumb
  thumbBytes: integer('thumb_bytes'),
  sourceSha256: char('source_sha256', { length: 64 }), // of the ORIGINAL file the browser normalized: re-dropping it skips the upload
  format: text('format').notNull().default('webp'),
  status: text('status', { enum: ['pending', 'ready'] }).notNull().default('ready'),
}, t => [
  unique('assets_owner_sha256_uq').on(t.ownerId, t.sha256),
  uniqueIndex('assets_owner_source_sha256_uq').on(t.ownerId, t.sourceSha256).where(sql`${t.sourceSha256} is not null`),
  check('assets_status_check', sql`${t.status} in ('pending', 'ready')`),
]);


export const bookShares = pgTable('book_shares', {
  bookId: uuid('book_id').primaryKey().references(() => books.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  enabled: boolean('enabled').notNull().default(false),
  autoUpdate: boolean('auto_update').notNull().default(false),
  guestbookEnabled: boolean('guestbook_enabled').notNull().default(false),
  guestbookAutoApprove: boolean('guestbook_auto_approve').notNull().default(false),
  publishedDoc: jsonb('published_doc').$type<Doc>(),
  publishedVersion: integer('published_version'),
  publishedAt: tstz('published_at'),
  // Phase 16: argon2id PHC string; bumping password_version voids every unlock cookie. expires_at null = never.
  passwordHash: text('password_hash'),
  passwordVersion: integer('password_version').notNull().default(0),
  expiresAt: tstz('expires_at'),
  // phase 17: link-preview JPEG in the bucket (shares/<owner>/<book>/og-<ogVersion>.jpg), made by the owner's browser; ogHash = the cover+title it shows
  ogKey: text('og_key'), ogVersion: integer('og_version'), ogHash: text('og_hash'),
  createdAt: createdAt(),
  updatedAt: tstz('updated_at').notNull().defaultNow(),
});

/** Wrong share passwords per (book, IP) in the last window: in Postgres so every serverless instance sees the same count. */
export const shareUnlockFails = pgTable('share_unlock_fails', {
  bookId: uuid('book_id').notNull().references(() => books.id, { onDelete: 'cascade' }),
  ip: text('ip').notNull(),
  fails: integer('fails').notNull().default(0),
  since: tstz('since').notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.bookId, t.ip] })]);

/* Phase 10a likes: a counter per book and one array per account — never a row per like.
 * Phase 13a letter counters: changed in the same transaction as every letter write (letters.ts); npm run stats:maintain recounts. */
export const bookStats = pgTable('book_stats', {
  bookId: uuid('book_id').primaryKey().references(() => books.id, { onDelete: 'cascade' }),
  likeCount: integer('like_count').notNull().default(0),
  messageCount: integer('message_count').notNull().default(0),
  unreadCount: integer('unread_count').notNull().default(0),
  pendingCount: integer('pending_count').notNull().default(0),
  publicCount: integer('public_count').notNull().default(0),
  viewCount: bigint('view_count', { mode: 'number' }).notNull().default(0), // phase 16: one per browser per 24 h, never a row per view
  lastViewedAt: tstz('last_viewed_at'),
  updatedAt: tstz('updated_at').notNull().defaultNow(),
}, t => [
  check('book_stats_like_count_check', sql`${t.likeCount} >= 0`),
  check('book_stats_letter_counts_check', sql`${t.messageCount} >= 0 and ${t.unreadCount} >= 0 and ${t.pendingCount} >= 0 and ${t.publicCount} >= 0`),
]);

/** Kept out of users so the session lookup never loads the array. Ids of deleted books linger until npm run stats:maintain. */
export const userLikeSets = pgTable('user_like_sets', {
  userId: uuid('user_id').primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  bookIds: uuid('book_ids').array().notNull().default(sql`'{}'`),
}, t => [check('user_like_sets_book_ids_check', sql`cardinality(${t.bookIds}) <= 5000`)]);

/* Phase 13a letters & guestbook. 'pending'/'public' only for letters whose sender allowed it. Phase 20b: a voice wish may have an empty body. */
export const bookMessages = pgTable('book_messages', {
  id: bigint('id', { mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
  bookId: uuid('book_id').notNull().references(() => books.id, { onDelete: 'cascade' }),
  senderId: uuid('sender_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  body: text('body').notNull(),
  allowPublic: boolean('allow_public').notNull().default(false),
  visibility: text('visibility', { enum: ['private', 'pending', 'public'] }).notNull().default('private'),
  createdAt: createdAt(),
  readAt: tstz('read_at'),
  // phase 20b voice wish: the sender's clip (kind 'voice'); deleted with the letter (letters.ts), one letter per clip
  voiceId: uuid('voice_id').references((): AnyPgColumn => audioTracks.id, { onDelete: 'set null' }),
}, t => [
  check('book_messages_body_check', sql`char_length(${t.body}) between 1 and 500 or (${t.voiceId} is not null and char_length(${t.body}) <= 500)`),
  uniqueIndex('book_messages_voice_uq').on(t.voiceId),
  check('book_messages_visibility_check', sql`${t.visibility} in ('private', 'pending', 'public') and (${t.visibility} = 'private' or ${t.allowPublic})`),
  index('book_messages_book_created_idx').on(t.bookId, t.createdAt.desc(), t.id.desc()),
  index('book_messages_public_idx').on(t.bookId, t.createdAt.desc(), t.id.desc()).where(sql`${t.visibility} = 'public'`),
  index('book_messages_unread_idx').on(t.bookId).where(sql`${t.readAt} is null`),
  index('book_messages_sender_created_idx').on(t.senderId, t.createdAt.desc()),
]);

export const userBlocks = pgTable('user_blocks', {
  ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  blockedId: uuid('blocked_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  createdAt: createdAt(),
}, t => [primaryKey({ columns: [t.ownerId, t.blockedId] })]);

/* Phase 14b uploaded music (and phase 20a voice notes, kind 'voice', under voice/<ownerId>/): metadata only — the bytes live in the S3 bucket under storage_key, never in Postgres. */
export const audioTracks = pgTable('audio_tracks', {
  id: pk(),
  ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  storageKey: text('storage_key').notNull().unique(), // audio/<ownerId>/<sha256>.<ext>
  sha256: char('sha256', { length: 64 }).notNull(),
  mime: text('mime').notNull(),
  bytes: integer('bytes').notNull(),
  durationMs: integer('duration_ms').notNull(),
  title: varchar('title', { length: 120 }).notNull(),
  artist: varchar('artist', { length: 120 }),
  gainDb: real('gain_db'),
  status: text('status', { enum: ['pending', 'ready'] }).notNull().default('pending'),
  rightsConfirmedAt: tstz('rights_confirmed_at'),
  kind: text('kind', { enum: ['music', 'voice'] }).notNull().default('music'),
  peaks: smallint('peaks').array(), // 64 values 0–1000, voice only
  createdAt: createdAt(),
}, t => [
  check('audio_tracks_status_check', sql`${t.status} in ('pending', 'ready')`),
  check('audio_tracks_kind_check', sql`${t.kind} in ('music', 'voice')`),
  unique('audio_tracks_owner_sha256_uq').on(t.ownerId, t.sha256),
  index('audio_tracks_owner_created_idx').on(t.ownerId, t.createdAt.desc()),
]);

/* Phase 21a video clips: converted to MP4 in the browser, bytes in the bucket under storage_key (video/<ownerId>/<id>.mp4), never in Postgres.
 * The poster is an ordinary image asset; assets gc keeps the posters a clip names. */
export const videoClips = pgTable('video_clips', {
  id: pk(),
  ownerId: uuid('owner_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  storageKey: text('storage_key').notNull().unique(),
  sha256: char('sha256', { length: 64 }).notNull(), // of the uploaded MP4
  sourceSha256: char('source_sha256', { length: 64 }).notNull(), // of the file the browser trimmed and converted
  bytes: integer('bytes').notNull(),
  durationMs: integer('duration_ms').notNull(),
  width: integer('width').notNull(),
  height: integer('height').notNull(),
  hasAudio: boolean('has_audio').notNull(),
  posterAssetId: uuid('poster_asset_id').references(() => assets.id, { onDelete: 'set null' }),
  status: text('status', { enum: ['pending', 'ready'] }).notNull().default('pending'),
  rightsConfirmedAt: tstz('rights_confirmed_at'),
  createdAt: createdAt(),
}, t => [
  check('video_clips_status_check', sql`${t.status} in ('pending', 'ready')`),
  unique('video_clips_owner_sha256_uq').on(t.ownerId, t.sha256),
  index('video_clips_owner_created_idx').on(t.ownerId, t.createdAt.desc()),
]);

/** Every table, children first — used by tests to TRUNCATE. */
export const ALL_TABLES = ['video_clips', 'audio_tracks', 'book_messages', 'user_blocks', 'book_stats', 'user_like_sets', 'share_unlock_fails', 'book_shares', 'assets', 'book_revisions', 'books', 'sessions', 'users'] as const;
