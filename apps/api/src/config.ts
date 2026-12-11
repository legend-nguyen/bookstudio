import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const url = z.url();
const ConfigSchema = z.object({
  DATABASE_URL: url,
  DATABASE_URL_UNPOOLED: url.optional(),
  DATABASE_URL_TEST: url.optional(),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  APP_ORIGIN: url.transform(s => new URL(s).origin),
  LIKE_COOKIE_SECRET: z.string().min(32), // HMAC key of the anonymous-likes cookie
  COOKIE_SECURE: z.enum(['true', 'false']).default('false').transform(s => s === 'true'),
});
export type Config = z.output<typeof ConfigSchema>;

/** Repo-root .env; real environment variables win (loadEnvFile never overrides them). */
export const ENV_FILE = fileURLToPath(new URL('../../../.env', import.meta.url));
export function loadEnv() { if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE); }

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const r = ConfigSchema.safeParse(env);
  if (!r.success) throw new Error('Invalid .env:\n' + z.prettifyError(r.error));
  return r.data;
}
