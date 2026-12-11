// Vercel Function entry (bundled by scripts/vercel-output.mjs): the same Fastify app as server.ts, built once per warm instance.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { buildApp } from './app';
import { loadConfig } from './config';

let app: ReturnType<typeof buildApp> | undefined;
export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const a = await (app ??= buildApp(loadConfig()).then(async a => { await a.ready(); return a; }).catch(e => { app = undefined; throw e; }));
  a.server.emit('request', req, res);
}
