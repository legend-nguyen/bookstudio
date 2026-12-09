import { buildApp } from './app';
import { loadConfig, loadEnv } from './config';

loadEnv();
const app = await buildApp(loadConfig(), { logger: true });
await app.listen({ port: 3000, host: '127.0.0.1' });
