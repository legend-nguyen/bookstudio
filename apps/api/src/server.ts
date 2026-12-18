import { readFileSync } from 'node:fs';
import { buildApp } from './app';
import { loadConfig, loadEnv } from './config';

loadEnv();
// dev: Vite serves /s/* itself (no meta); /og/* is proxied here and needs the generic image
const app = await buildApp(loadConfig(), { logger: true, site: { ogDefault: readFileSync(new URL('../../web/public/og-default.jpg', import.meta.url)) } });
await app.listen({ port: 3000, host: '127.0.0.1' });
