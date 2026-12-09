import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import { loadEnv } from '../src/config';

/** Neon pooled and direct hosts differ only by "-pooler": compare endpoints, not raw strings. */
const endpoint = (u?: string) => (u ? new URL(u).hostname.replace('-pooler', '') : '');

export default async function setup() {
  loadEnv();
  const url = process.env.DATABASE_URL_TEST;
  if (!url) throw new Error('DATABASE_URL_TEST is not set: API tests need the Neon "test" branch (see .env.example).');
  if (url === process.env.DATABASE_URL || [process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED].some(u => endpoint(u) === endpoint(url)))
    throw new Error('Refusing to run: DATABASE_URL_TEST points at the main database. Use the Neon "test" branch.');
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try { await migrate(drizzle(client), { migrationsFolder: fileURLToPath(new URL('../drizzle', import.meta.url)) }); }
  finally { await client.end(); }
}
