// npm run assets:migrate-to-bucket [-- --apply] [--batch 20] [--owner <uuid>] — Phase 15b, dry run by default (direct URL).
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { loadConfig, loadEnv } from '../src/config';
import { createDb } from '../src/db';
import { s3Config, s3Storage } from '../src/storage';
import { formatReport, migrateBlobs } from './migrateBlobs';

const { values: v } = parseArgs({ options: { apply: { type: 'boolean', default: false }, 'dry-run': { type: 'boolean' }, batch: { type: 'string', default: '20' }, owner: { type: 'string' } } });
const apply = v.apply && !v['dry-run'], batch = z.coerce.number().int().min(1).max(500).parse(v.batch), owner = z.uuid().optional().parse(v.owner);

loadEnv();
const url = process.env.DATABASE_URL_UNPOOLED, s3 = s3Config(loadConfig());
if (!url) throw new Error('DATABASE_URL_UNPOOLED is not set (see .env.example)');
const { pool, db } = createDb(url);
try { console.log(formatReport(await migrateBlobs(db, s3 && s3Storage(s3), { apply, batch, owner }), apply)); }
finally { await pool.end(); }
