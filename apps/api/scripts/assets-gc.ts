// npm run assets:gc — deletes assets no book, revision or published share of their owner references (direct URL).
import { gcAssets } from '../src/assets';
import { loadEnv } from '../src/config';
import { createDb } from '../src/db';

loadEnv();
const url = process.env.DATABASE_URL_UNPOOLED;
if (!url) throw new Error('DATABASE_URL_UNPOOLED is not set (see .env.example)');
const { pool, db } = createDb(url);
try { console.log(`assets:gc — deleted ${await gcAssets(db)} unreferenced asset(s)`); }
finally { await pool.end(); }
