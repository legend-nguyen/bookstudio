import { createHash } from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { imageSize } from 'image-size';
import type { Db, RunTx, Tx } from './db';
import { assetBlobs, assets } from './db/schema';
import { httpError } from './errors';

/** Where image bytes live. Postgres bytea now; an S3/R2 implementation can replace it without touching routes. */
export interface AssetStorage {
  put(id: string, bytes: Buffer): Promise<void>;
  get(id: string): Promise<Buffer | null>;
  delete(id: string): Promise<void>;
}
export const pgAssetStorage = (db: Db | Tx): AssetStorage => ({
  async put(assetId, data) { await db.insert(assetBlobs).values({ assetId, data }); },
  async get(id) { const [r] = await db.select({ data: assetBlobs.data }).from(assetBlobs).where(eq(assetBlobs.assetId, id)); return r?.data ?? null; },
  async delete(id) { await db.delete(assetBlobs).where(eq(assetBlobs.assetId, id)); },
});

export const MAX_IMAGE = 15 * 1024 * 1024;
const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };

/** Type from magic bytes (image-size), never from the client's Content-Type or file name. */
export function sniffImage(bytes: Uint8Array) {
  let r: ReturnType<typeof imageSize> | null = null;
  try { r = imageSize(bytes); } catch { /* not an image it knows */ }
  const mime = r?.type && MIME[r.type];
  if (!r || !mime) throw httpError(415, 'unsupported_image', 'Chỉ nhận ảnh PNG, JPEG, WebP hoặc GIF.');
  return { mime, width: r.width, height: r.height };
}

/** Stores an image for its owner, deduped by sha256 per user; returns the asset id. */
export async function storeAsset(tx: RunTx, ownerId: string, bytes: Buffer): Promise<string> {
  if (bytes.length > MAX_IMAGE) throw httpError(413, 'image_too_large', 'Ảnh lớn hơn 15 MB.');
  const meta = sniffImage(bytes), sha256 = createHash('sha256').update(bytes).digest('hex');
  return tx(async t => {
    const [row] = await t.insert(assets).values({ ownerId, sha256, bytes: bytes.length, ...meta }).onConflictDoNothing().returning({ id: assets.id });
    if (row) { await pgAssetStorage(t).put(row.id, bytes); return row.id; }
    const [existing] = await t.select({ id: assets.id }).from(assets).where(and(eq(assets.ownerId, ownerId), eq(assets.sha256, sha256)));
    return existing!.id;
  });
}

/** Deletes assets that no book, revision or published share of their owner references (1-day grace for uploads
 *  whose book has not been saved yet). Blobs go with them through the FK cascade.
 *  shortcut: relies on the asset_blobs cascade, call AssetStorage.delete per id once blobs move out of Postgres. */
export async function gcAssets(db: Db) {
  const ref = (col: string) => sql.raw(`strpos(${col}::text, 'asset:' || a.id::text) > 0`);
  const r = await db.execute(sql`
    delete from assets a where a.created_at < now() - interval '1 day'
      and not exists (select 1 from books b where b.owner_id = a.owner_id and ${ref('b.doc')})
      and not exists (select 1 from book_revisions r join books b on b.id = r.book_id where b.owner_id = a.owner_id and ${ref('r.doc')})
      and not exists (select 1 from book_shares s join books b on b.id = s.book_id where b.owner_id = a.owner_id and ${ref('s.published_doc')})
    returning a.id`);
  return r.rowCount ?? 0;
}
