// npm run audio:gc — 'pending' uploads older than 1 h and bucket objects under audio/, voice/ and video/ that no row names (direct URL).
import { gcAudio } from '../src/audio';
import { gcVideos } from '../src/videos';
import { loadConfig, loadEnv } from '../src/config';
import { createDb } from '../src/db';
import { s3Config, s3Storage } from '../src/storage';

loadEnv();
const url = process.env.DATABASE_URL_UNPOOLED, s3 = s3Config(loadConfig());
if (!url) throw new Error('DATABASE_URL_UNPOOLED is not set (see .env.example)');
if (!s3) throw new Error('S3_* is not set (see .env.example)');
const { pool, db } = createDb(url);
try {
  const r = await gcAudio(db, s3Storage(s3)), v = await gcVideos(db, s3Storage(s3));
  console.log(`audio:gc — deleted ${r.pending + v.pending} stale pending upload(s), ${r.orphans + v.orphans} orphan object(s)`);
}
finally { await pool.end(); }
