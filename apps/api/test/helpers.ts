import type { InjectOptions } from 'fastify';
import { sql } from 'drizzle-orm';
import { buildApp } from '../src/app';
import type { GoogleClient } from '../src/auth/routes';
import { loadConfig, loadEnv } from '../src/config';
import { ALL_TABLES } from '../src/db/schema';

loadEnv();
export const config = loadConfig({ ...process.env, DATABASE_URL: process.env.DATABASE_URL_TEST });
export const ORIGIN = config.APP_ORIGIN;

// no bucket unless a test passes one (memStorage): never the real S3 from .env
export const testApp = (google?: GoogleClient) => buildApp(config, { storage: null, ...(google ? { google } : {}) });
export type TestApp = Awaited<ReturnType<typeof testApp>>;
export const truncate = (app: TestApp) => app.db.execute(sql.raw(`truncate ${ALL_TABLES.join(', ')} cascade`));

/** Unsigned JWT — the server only decodes the payload (token comes straight from Google over TLS). */
export const fakeJwt = (claims: object) => ['{"alg":"none"}', JSON.stringify(claims), ''].map(s => Buffer.from(s).toString('base64url')).join('.');

/** A signed-in user: every request carries its session cookie and our Origin. */
export async function signIn(app: TestApp, sub: string) {
  const { createSession } = await import('../src/auth/sessions');
  const { users } = await import('../src/db/schema');
  const [u] = await app.db.insert(users).values({ googleSub: sub, email: `${sub}@example.com`, name: sub }).returning();
  const { token } = await createSession(app.db, u!.id, null);
  const call = (o: InjectOptions) => app.inject({ ...o, cookies: { bs_session: token }, headers: { origin: ORIGIN, ...o.headers } });
  return { id: u!.id, call, token };
}
export type Caller = Awaited<ReturnType<typeof signIn>>['call'];
