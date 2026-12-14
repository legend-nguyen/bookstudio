// npm run assets:gc — stale pending uploads, unreferenced images and orphan objects under images/ (direct URL).
import { gcAssets } from '../src/assets';
import { loadConfig, loadEnv } from '../src/config';
import { createDb } from '../src/db';
import { s3Config, s3Storage } from '../src/storage';

loadEnv();
const url = process.env.DATABASE_URL_UNPOOLED, s3 = s3Config(loadConfig());
if (!url) throw new Error('DATABASE_URL_UNPOOLED is not set (see .env.example)');
if (!s3) console.warn('S3_* is not set: only rows are deleted, bucket objects stay');
const { pool, db } = createDb(url);
try { const r = await gcAssets(db, s3 && s3Storage(s3)); console.log(`assets:gc — deleted ${r.pending} stale pending upload(s), ${r.unused} unreferenced image(s), ${r.orphans} orphan object(s)`); }
finally { await pool.end(); }
