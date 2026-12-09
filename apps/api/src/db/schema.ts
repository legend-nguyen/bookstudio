import { sql } from 'drizzle-orm';
import {
  bigserial, boolean, char, customType, index, integer, jsonb, pgEnum, pgTable, text, timestamp, unique, uuid,
} from 'drizzle-orm/pg-core';
import type { Doc } from '@bs/shared';

const citext = customType<{ data: string }>({ dataType: () => 'citext' });
const bytea = customType<{ data: Buffer }>({ dataType: () => 'bytea' });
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
  sha256: char('sha256', { length: 64 }).notNull(),
  mime: text('mime').notNull(),
  bytes: integer('bytes').notNull(),
  width: integer('width'),
  height: integer('height'),
  createdAt: createdAt(),
}, t => [unique('assets_owner_sha256_uq').on(t.ownerId, t.sha256)]);

export const assetBlobs = pgTable('asset_blobs', {
  assetId: uuid('asset_id').primaryKey().references(() => assets.id, { onDelete: 'cascade' }),
  data: bytea('data').notNull(),
});

export const bookShares = pgTable('book_shares', {
  bookId: uuid('book_id').primaryKey().references(() => books.id, { onDelete: 'cascade' }),
  token: text('token').notNull().unique(),
  enabled: boolean('enabled').notNull().default(false),
  autoUpdate: boolean('auto_update').notNull().default(false),
  publishedDoc: jsonb('published_doc').$type<Doc>(),
  publishedVersion: integer('published_version'),
  publishedAt: tstz('published_at'),
  createdAt: createdAt(),
  updatedAt: tstz('updated_at').notNull().defaultNow(),
});

/** Every table, children first — used by tests to TRUNCATE. */
export const ALL_TABLES = ['book_shares', 'asset_blobs', 'assets', 'book_revisions', 'books', 'sessions', 'users'] as const;
