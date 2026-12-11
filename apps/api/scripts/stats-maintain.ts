// npm run stats:maintain — drops ids of books that no longer exist from every account's like set and recounts the
// letter counters of book_stats (direct URL).
import { loadEnv } from '../src/config';
import { createDb } from '../src/db';
import { recountLetters } from '../src/letters';
import { pruneLikeSets } from '../src/likes/likes';

loadEnv();
const url = process.env.DATABASE_URL_UNPOOLED;
if (!url) throw new Error('DATABASE_URL_UNPOOLED is not set (see .env.example)');
const { pool, db } = createDb(url);
try {
  console.log(`stats:maintain — cleaned ${await pruneLikeSets(db)} like set(s)`);
  console.log(`stats:maintain — fixed the letter counters of ${await recountLetters(db)} book(s)`);
} finally { await pool.end(); }
