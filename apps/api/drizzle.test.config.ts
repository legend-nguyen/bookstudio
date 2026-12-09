import { defineConfig } from 'drizzle-kit';
import { base } from './drizzle.config';

export default defineConfig({ ...base, dbCredentials: { url: process.env.DATABASE_URL_TEST ?? '' } });
