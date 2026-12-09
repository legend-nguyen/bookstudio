// Prints the server version and the public tables via the DIRECT url (DATABASE_URL_UNPOOLED).
import { existsSync } from 'node:fs';
import pg from 'pg';

const env = new URL('../../../.env', import.meta.url);
if (existsSync(env)) process.loadEnvFile(env);
const url = process.env.DATABASE_URL_UNPOOLED;
if (!url) { console.error('DATABASE_URL_UNPOOLED is not set (see .env.example)'); process.exit(1); }

const client = new pg.Client({ connectionString: url });
await client.connect();
try {
  const { rows: [v] } = await client.query('show server_version');
  const { rows } = await client.query(`select table_name from information_schema.tables where table_schema = 'public' order by 1`);
  console.log(`PostgreSQL ${v.server_version} @ ${new URL(url).host}`);
  console.log(rows.length ? rows.map(r => '  ' + r.table_name).join('\n') : '  (no tables — run npm run db:migrate)');
} finally { await client.end(); }
