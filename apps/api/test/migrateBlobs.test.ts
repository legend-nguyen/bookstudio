import { createHash } from 'node:crypto';
import { sql } from 'drizzle-orm';
import sharp from 'sharp';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { assets } from '../src/db/schema';
import { formatReport, migrateBlobs } from '../scripts/migrateBlobs';
import { signIn, testApp, truncate, type TestApp } from './helpers';
import { memoryStorage } from './memStorage';

let app: TestApp, mem: ReturnType<typeof memoryStorage>, owner: string;
const logs: string[] = [], log = (s: string) => logs.push(s);
const run = (apply: boolean, storage = mem.storage) => migrateBlobs(app.db, storage, { apply, batch: 2 }, log);
// the table 15b drops: recreated here so the script stays tested after the drop migration
const LEGACY = sql`create table if not exists asset_blobs (asset_id uuid primary key references assets(id) on delete cascade, data bytea not null)`;

beforeAll(async () => { app = await testApp(); await app.db.execute(LEGACY); });
afterAll(async () => { await app.db.execute(sql`drop table if exists asset_blobs`); await app.close(); });
beforeEach(async () => { await truncate(app); await app.db.execute(sql`truncate asset_blobs`); mem = memoryStorage(); logs.length = 0; owner = (await signIn(app, 'mig')).id; });

/** A pre-15a asset: original bytes in asset_blobs, no storage_key. */
async function legacy(bytes: Buffer, mime: string, w: number, h: number) {
  const [a] = await app.db.insert(assets).values({ ownerId: owner, sha256: createHash('sha256').update(bytes).digest('hex'), mime, bytes: bytes.length, width: w, height: h, format: mime.slice(6) }).returning();
  await app.db.execute(sql`insert into asset_blobs (asset_id, data) values (${a!.id}, ${bytes})`);
  return a!.id;
}
const raw = (w: number, h: number, alpha = 255) => sharp({ create: { width: w, height: h, channels: 4, background: { r: 200, g: 40, b: 40, alpha: alpha / 255 } } });
const jpegRotated = () => raw(400, 200).jpeg().withMetadata({ orientation: 6 }).toBuffer(); // stored 400×200, displayed 200×400
const blobCount = async () => Number((await app.db.execute<{ n: string }>(sql`select count(*) as n from asset_blobs`)).rows[0]!.n);
const row = async (id: string) => (await app.db.select().from(assets).where(sql`${assets.id} = ${id}`))[0]!;

describe('assets:migrate-to-bucket', () => {
  it('JPEG with EXIF rotation, transparent PNG, GIF → WebP full + thumb in the bucket, same ids, blobs deleted', async () => {
    const jpg = await legacy(await jpegRotated(), 'image/jpeg', 400, 200);
    const png = await legacy(await raw(2400, 1200, 0).png().toBuffer(), 'image/png', 2400, 1200);
    const gif = await legacy(await raw(64, 48).gif().toBuffer(), 'image/gif', 64, 48);
    const r = await run(true);
    expect(r).toMatchObject({ migrated: 3, skipped: 0, failed: 0 });
    expect(await blobCount()).toBe(0);

    const j = await row(jpg);
    expect(j).toMatchObject({ width: 200, height: 400, mime: 'image/webp', format: 'webp', status: 'ready', storageKey: `images/${owner}/${jpg}/full.webp`, thumbKey: `images/${owner}/${jpg}/thumb.webp` });
    const full = mem.objects.get(j.storageKey!)!;
    expect(full.type).toBe('image/webp');
    expect(j.sha256).toBe(createHash('sha256').update(full.bytes).digest('hex'));
    const m = await sharp(full.bytes).metadata();
    expect([m.format, m.width, m.height, m.orientation, m.exif]).toEqual(['webp', 200, 400, undefined, undefined]); // upright, EXIF stripped
    expect((await sharp(mem.objects.get(j.thumbKey!)!.bytes).metadata()).height).toBe(320);

    const p = await row(png);
    expect(p).toMatchObject({ width: 1600, height: 800 }); // fit 1600
    expect((await sharp(mem.objects.get(p.storageKey!)!.bytes).metadata()).hasAlpha).toBe(true);
    expect(await row(gif)).toMatchObject({ width: 64, height: 48 }); // no upscale

    const bytes = [...mem.objects.values()].reduce((n, o) => n + o.bytes.length, 0);
    expect(r.bytesAfter).toBe(bytes);
    expect(formatReport(r, true)).toContain('migrated 3, skipped 0, failed 0');
    expect(await run(true)).toMatchObject({ migrated: 0, skipped: 0, failed: 0 }); // idempotent
  });

  it('dry run converts but changes nothing; reports the same numbers --apply then does', async () => {
    const ids = [await legacy(await jpegRotated(), 'image/jpeg', 400, 200), await legacy(await raw(50, 50).png().toBuffer(), 'image/png', 50, 50)];
    const before = await Promise.all(ids.map(row));
    const dry = await run(false);
    expect(dry).toMatchObject({ migrated: 2, failed: 0 });
    expect(dry.bytesAfter).toBeGreaterThan(0);
    expect(mem.objects.size).toBe(0);
    expect(await blobCount()).toBe(2);
    expect(await Promise.all(ids.map(row))).toEqual(before);
    expect(await run(true)).toEqual(dry);
  });

  it('resumes after a crash mid-batch; a row without a blob is skipped; a bad blob fails without aborting', async () => {
    const ids: string[] = [];
    for (let i = 0; i < 5; i++) ids.push(await legacy(await raw(30 + i, 20).png().toBuffer(), 'image/png', 30 + i, 20));
    const [orphan] = await app.db.insert(assets).values({ ownerId: owner, sha256: 'f'.repeat(64), mime: 'image/png', bytes: 1 }).returning();
    let puts = 0;
    const flaky = { ...mem.storage, put: (k: string, b: Uint8Array, t: string) => { if (++puts > 5) throw new Error('network down'); return mem.storage.put(k, b, t); } };
    const first = await run(true, flaky); // 2 full assets, the 3rd PUTs its full then dies on the thumb
    expect(first).toMatchObject({ migrated: 2, failed: 3, skipped: 1 });
    expect(logs.some(l => l.startsWith('FAILED') && l.includes('network down'))).toBe(true);
    expect(await blobCount()).toBe(3);

    const second = await run(true);
    expect(second).toMatchObject({ migrated: 3, failed: 0, skipped: 1 });
    expect(await blobCount()).toBe(0);
    for (const id of ids) expect((await row(id)).storageKey).toBe(`images/${owner}/${id}/full.webp`);
    expect((await row(orphan!.id)).storageKey).toBeNull();

    await legacy(Buffer.from('not an image'), 'image/png', 1, 1);
    expect(await run(true)).toMatchObject({ migrated: 0, failed: 1, skipped: 1 });
  });

  it('--apply without a bucket refuses; dry run works without one', async () => {
    await legacy(await raw(10, 10).png().toBuffer(), 'image/png', 10, 10);
    await expect(migrateBlobs(app.db, null, { apply: true, batch: 20 }, log)).rejects.toThrow(/S3_/);
    expect(await migrateBlobs(app.db, null, { apply: false, batch: 20 }, log)).toMatchObject({ migrated: 1 });
  });
});
