import { timingSafeEqual } from 'node:crypto';
import cookie from '@fastify/cookie';
import rateLimit from '@fastify/rate-limit';
import { Google } from 'arctic';
import { sql } from 'drizzle-orm';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import { hasZodFastifySchemaValidationErrors, serializerCompiler, validatorCompiler, type ZodTypeProvider } from 'fastify-type-provider-zod';
import { gcAssets, imageRoutes } from './assets';
import { audioRoutes, gcAudio } from './audio';
import { authRoutes, type GoogleClient } from './auth/routes';
import { bookRoutes } from './books';
import { shareRoutes } from './shares';
import { gcVideos, videoRoutes } from './videos';
import { loadSessionUser, type SessionUser } from './auth/sessions';
import type { Config } from './config';
import { createDb, type Db, type RunTx } from './db';
import { HttpError, httpError } from './errors';
import { s3Config, s3Storage, type BucketStorage } from './storage';

declare module 'fastify' {
  interface FastifyInstance { db: Db; tx: RunTx; config: Config; storage: BucketStorage | null; requireUser: (req: FastifyRequest, reply: FastifyReply) => Promise<void> }
  interface FastifyRequest { user: SessionUser | null }
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** `storage`: tests pass an in-memory bucket; by default the S3 bucket from .env, or null (audio routes answer 503). */
export async function buildApp(config: Config, opts: { google?: GoogleClient; logger?: boolean; storage?: BucketStorage | null; site?: { indexHtml?: string; ogDefault?: Uint8Array } } = {}) {
  // Vercel sits in front and overwrites x-forwarded-for; without this req.ip (rate limits, likes) is the proxy, shared by everyone
  const app = Fastify({ logger: opts.logger ?? false, trustProxy: true }).withTypeProvider<ZodTypeProvider>();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);

  const { pool, db, tx } = createDb(config.DATABASE_URL);
  const s3 = s3Config(config), storage = opts.storage !== undefined ? opts.storage : s3 && s3Storage(s3);
  app.decorate('db', db).decorate('tx', tx).decorate('config', config).decorate('storage', storage).decorateRequest('user', null);
  app.addHook('onClose', () => pool.end());

  await app.register(cookie);
  await app.register(rateLimit, { global: false }); // opted into per route (auth, uploads, import)

  // CSRF guard: every mutating request must come from our own origin
  app.addHook('onRequest', async req => {
    if (!SAFE_METHODS.has(req.method) && req.headers.origin !== config.APP_ORIGIN) throw httpError(403, 'bad_origin', 'Yêu cầu không hợp lệ.');
  });

  app.setErrorHandler((err: Error & { statusCode?: number; code?: string }, req, reply) => {
    if (hasZodFastifySchemaValidationErrors(err)) return reply.code(400).send({ error: { code: 'bad_request', message: err.message } });
    const status = err.statusCode ?? 500, hide = !(err instanceof HttpError) && status >= 500;
    if (hide) req.log.error(err);
    const code = hide ? 'internal' : err.code ?? (status === 429 ? 'rate_limited' : 'error');
    return reply.code(status).send({ error: { code, message: hide ? 'Lỗi máy chủ.' : err.message } });
  });
  app.setNotFoundHandler((_req, reply) => reply.code(404).send({ error: { code: 'not_found', message: 'Không tìm thấy.' } }));

  app.decorate('requireUser', async (req: FastifyRequest, reply: FastifyReply) => {
    req.user = await loadSessionUser(db, req, reply, config.COOKIE_SECURE);
    if (!req.user) throw httpError(401, 'unauthorized', 'Chưa đăng nhập.');
  });

  // also the frontend's boot-time warm-up for a scaled-to-zero Neon compute
  app.get('/api/health', async (req, reply) => {
    try { await db.execute(sql`select 1`); return { ok: true, db: 'up' }; }
    catch (e) { req.log.error(e); return reply.code(503).send({ ok: false, db: 'down' }); }
  });

  // daily (scripts/vercel-output.mjs crons): the same as npm run assets:gc + audio:gc; Vercel sends `Authorization: Bearer <CRON_SECRET>`
  app.get('/api/cron/gc', async req => {
    const want = Buffer.from(`Bearer ${config.CRON_SECRET}`), got = Buffer.from(req.headers.authorization ?? '');
    if (!config.CRON_SECRET || got.length !== want.length || !timingSafeEqual(got, want)) throw httpError(404, 'not_found', 'Không tìm thấy.');
    return { images: await gcAssets(db, storage), audio: storage && await gcAudio(db, storage), videos: storage && await gcVideos(db, storage) };
  });

  authRoutes(app, opts.google ?? new Google(config.GOOGLE_CLIENT_ID, config.GOOGLE_CLIENT_SECRET, `${config.APP_ORIGIN}/api/auth/google/callback`));
  bookRoutes(app);
  imageRoutes(app);
  audioRoutes(app);
  videoRoutes(app);
  shareRoutes(app, opts.site);
  return app;
}
export type App = Awaited<ReturnType<typeof buildApp>>;
