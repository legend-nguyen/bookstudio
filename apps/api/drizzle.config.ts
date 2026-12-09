import { existsSync } from 'node:fs';
import { defineConfig } from 'drizzle-kit';

// npm -w runs this with cwd = apps/api; the .env lives at the repo root
if (existsSync('../../.env')) process.loadEnvFile('../../.env');

export const base = { dialect: 'postgresql', schema: './src/db/schema.ts', out: './drizzle' } as const;
// direct (unpooled) connection: migrations need a real session, not the transaction-mode pooler
export default defineConfig({ ...base, dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED ?? '' } });
