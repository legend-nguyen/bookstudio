import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import * as schema from './schema';

/** Neon drops idle/suspended connections: worth exactly one retry on a fresh connection. */
export const isConnectionError = (e: unknown) => {
  const err = e as { code?: string; message?: string } | null;
  return ['ECONNRESET', 'EPIPE', 'ETIMEDOUT', '57P01'].includes(err?.code ?? '') || /terminat|connection timeout/i.test(err?.message ?? '');
};
export async function retryOnce<T>(fn: () => Promise<T>): Promise<T> {
  try { return await fn(); } catch (e) { if (!isConnectionError(e)) throw e; return fn(); }
}

export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
export type RunTx = <T>(fn: (t: Tx) => Promise<T>) => Promise<T>;

export function createDb(url: string): { pool: pg.Pool; db: Db; tx: RunTx } {
  // pooled Neon URL = transaction-mode pgbouncer: no session state, no named prepared statements (drizzle uses unnamed ones)
  const pool = new pg.Pool({ connectionString: url, max: 5, idleTimeoutMillis: 10_000, connectionTimeoutMillis: 10_000 });
  pool.on('error', err => console.warn('[db] idle client error:', err.message)); // else a dropped idle connection crashes the process
  const query = pool.query.bind(pool) as (...a: unknown[]) => Promise<unknown>;
  pool.query = ((...a: unknown[]) => retryOnce(() => query(...a))) as typeof pool.query;
  const db: Db = drizzle(pool, { schema });
  /** db.transaction, retried once as a whole on a connection error (pool.connect() bypasses the pool.query retry). */
  const tx: RunTx = fn => retryOnce(() => db.transaction(fn));
  return { pool, db, tx };
}
