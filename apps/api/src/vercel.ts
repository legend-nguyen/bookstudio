// Vercel Function entry (bundled by scripts/vercel-output.mjs): the same Fastify app as server.ts, built once per warm instance.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { buildApp } from './app';
import { loadConfig } from './config';

// defaults from Vercel's system env (set vars win): the production domain as APP_ORIGIN (Google's redirect_uri + CSRF origin), HTTPS cookies
const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
const env = { ...(host && { APP_ORIGIN: 'https://' + host }), COOKIE_SECURE: 'true', ...process.env };
let app: ReturnType<typeof buildApp> | undefined;
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    const a = await (app ??= Promise.resolve().then(() => buildApp(loadConfig(env))).then(async a => { await a.ready(); return a; }).catch(e => { app = undefined; throw e; }));
    a.server.emit('request', req, res);
  } catch (e) {
    console.error('api init failed', e); // full error → Vercel runtime logs
    // config errors list only variable names + rules (never values), so the deployer sees which env var to fix
    const msg = e instanceof Error && e.message.startsWith('Invalid .env') ? e.message.replace('.env', 'Vercel environment variables') : 'Lỗi máy chủ.';
    res.writeHead(500, { 'content-type': 'application/json; charset=utf-8' }).end(JSON.stringify({ error: { code: 'init_failed', message: msg } }));
  }
}
