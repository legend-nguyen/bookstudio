// Phase 15b: moves pre-15a images (Postgres asset_blobs bytea) to the bucket as WebP full + thumb. Asset ids never change.
// Raw SQL because asset_blobs is no longer in the drizzle schema once it is dropped; sharp is a devDependency (scripts only).
import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';
import sharp from 'sharp';
import { imageKey } from '../src/assets';
import type { Db } from '../src/db';
import type { BucketStorage } from '../src/storage';

export interface MigrateOptions { apply: boolean; batch: number; owner?: string }
export interface MigrateReport { migrated: number; skipped: number; failed: number; bytesBefore: number; bytesAfter: number }
const WEBP = 'image/webp';

/** EXIF rotation applied, fit inside `edge` (no upscale), metadata stripped (sharp's default), GIF = first frame. */
const toWebp = (bytes: Buffer, edge: number, quality: number) =>
  sharp(bytes).rotate().resize({ width: edge, height: edge, fit: 'inside', withoutEnlargement: true }).webp({ quality }).toBuffer({ resolveWithObject: true });

type Row = { id: string; owner_id: string; created_at: string; data: Buffer | null };

/** Idempotent + resumable: only rows still without storage_key are picked; the PUTs overwrite the same keys. */
export async function migrateBlobs(db: Db, storage: BucketStorage | null, o: MigrateOptions, log: (s: string) => void = console.log): Promise<MigrateReport> {
  const r: MigrateReport = { migrated: 0, skipped: 0, failed: 0, bytesBefore: 0, bytesAfter: 0 };
  const { rows: [t] } = await db.execute<{ t: string | null }>(sql`select to_regclass('asset_blobs')::text as t`);
  if (!t?.t) { log('asset_blobs does not exist: nothing to migrate'); return r; }
  if (o.apply && !storage) throw new Error('S3_* is not set: --apply needs the bucket');
  // keyset (created_at, id) so failed/dry-run rows are not picked again; created_at as text keeps the microseconds
  let after = { at: '-infinity', id: '00000000-0000-0000-0000-000000000000' };
  for (;;) {
    const { rows } = await db.execute<Row>(sql`select a.id, a.owner_id, a.created_at::text as created_at, b.data from assets a left join asset_blobs b on b.asset_id = a.id
      where a.storage_key is null and (a.created_at, a.id) > (${after.at}::timestamptz, ${after.id}::uuid) ${o.owner ? sql`and a.owner_id = ${o.owner}::uuid` : sql``}
      order by a.created_at, a.id limit ${o.batch}`);
    if (!rows.length) return r;
    after = { at: rows.at(-1)!.created_at, id: rows.at(-1)!.id };
    for (const a of rows) {
      if (!a.data) { r.skipped++; log(`skip ${a.id}: no asset_blobs row`); continue; }
      try {
        const [full, thumb] = [await toWebp(a.data, 1600, 85), await toWebp(a.data, 320, 80)];
        const fullKey = imageKey(a.owner_id, a.id, 'full'), thumbKey = imageKey(a.owner_id, a.id, 'thumb');
        if (o.apply) {
          await storage!.put(fullKey, full.data, WEBP); await storage!.put(thumbKey, thumb.data, WEBP);
          const [hf, ht] = [await storage!.head(fullKey), await storage!.head(thumbKey)];
          if (hf?.bytes !== full.data.length || ht?.bytes !== thumb.data.length) throw new Error('HEAD after PUT does not match');
          await db.transaction(async tx => {
            await tx.execute(sql`update assets set storage_key = ${fullKey}, thumb_key = ${thumbKey}, bytes = ${full.data.length}, thumb_bytes = ${thumb.data.length},
              width = ${full.info.width}, height = ${full.info.height}, sha256 = ${createHash('sha256').update(full.data).digest('hex')}, mime = ${WEBP}, format = 'webp', status = 'ready'
              where id = ${a.id}`);
            await tx.execute(sql`delete from asset_blobs where asset_id = ${a.id}`);
          });
        }
        r.migrated++; r.bytesBefore += a.data.length; r.bytesAfter += full.data.length + thumb.data.length;
        log(`${o.apply ? 'migrated' : 'would migrate'} ${a.id}: ${a.data.length} → ${full.data.length} + ${thumb.data.length} bytes (${full.info.width}×${full.info.height})`);
      } catch (e) { r.failed++; log(`FAILED ${a.id}: ${e instanceof Error ? e.message : String(e)}`); }
    }
  }
}

export const formatReport = (r: MigrateReport, apply: boolean) => [
  `assets:migrate-to-bucket ${apply ? '(applied)' : '(dry run: nothing changed, sizes are what --apply would write)'}`,
  `  migrated ${r.migrated}, skipped ${r.skipped}, failed ${r.failed}`,
  `  bytes ${r.bytesBefore} → ${r.bytesAfter} (full + thumb), savings ${r.bytesBefore ? ((1 - r.bytesAfter / r.bytesBefore) * 100).toFixed(1) : '0.0'}%`,
].join('\n');
