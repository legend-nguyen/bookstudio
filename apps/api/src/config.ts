import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const url = z.url();
const S3_KEYS = ['S3_PROVIDER', 'S3_ENDPOINT', 'S3_REGION', 'S3_BUCKET', 'S3_ACCESS_KEY_ID', 'S3_SECRET_ACCESS_KEY'] as const;
const ConfigSchema = z.object({
  DATABASE_URL: url,
  DATABASE_URL_UNPOOLED: url.optional(),
  DATABASE_URL_TEST: url.optional(),
  GOOGLE_CLIENT_ID: z.string().min(1),
  GOOGLE_CLIENT_SECRET: z.string().min(1),
  APP_ORIGIN: url.transform(s => new URL(s).origin),
  LIKE_COOKIE_SECRET: z.string().min(32), // HMAC key of the anonymous-likes cookie
  COOKIE_SECURE: z.enum(['true', 'false']).default('false').transform(s => s === 'true'),
  // Phase 14b music uploads: any S3-compatible bucket (private). All six or none — without them the audio routes answer 503.
  CRON_SECRET: z.string().min(16).optional(), // Vercel Cron's bearer token for /api/cron/gc; unset = the route is 404
  IMAGE_QUOTA_MB: z.coerce.number().int().positive().default(300), // phase 15a: per-account images in the bucket (full + thumb, pending included)
  S3_PROVIDER: z.enum(['b2', 'r2', 's3']).optional(),
  S3_ENDPOINT: url.optional(), // https://s3.<region>.backblazeb2.com · https://<account>.r2.cloudflarestorage.com · https://s3.<region>.amazonaws.com
  S3_REGION: z.string().min(1).optional(), // 'auto' for r2
  S3_BUCKET: z.string().min(1).optional(),
  S3_ACCESS_KEY_ID: z.string().min(1).optional(),
  S3_SECRET_ACCESS_KEY: z.string().min(1).optional(),
}).refine(c => { const n = S3_KEYS.filter(k => c[k] !== undefined).length; return n === 0 || n === S3_KEYS.length; }, { message: 'S3_*: điền đủ cả 6 biến hoặc bỏ trống tất cả' });
export type Config = z.output<typeof ConfigSchema>;

/** Repo-root .env; real environment variables win (loadEnvFile never overrides them). */
export const ENV_FILE = fileURLToPath(new URL('../../../.env', import.meta.url));
export function loadEnv() { if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE); }

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const r = ConfigSchema.safeParse(env);
  if (!r.success) throw new Error('Invalid .env:\n' + z.prettifyError(r.error));
  return r.data;
}
