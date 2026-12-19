// Phase 14b: audio bytes live in a PRIVATE S3-compatible bucket (Backblaze B2 now; R2 or AWS S3 by changing .env only).
// The browser PUTs and GETs through presigned URLs, so the bytes never pass through this server: it only signs,
// checks (HEAD + the first 64 KB) and deletes.
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { Config } from './config';

/** Objects are content-addressed (sha256 in the key), so they never change. */
export const AUDIO_CACHE = 'private, max-age=31536000, immutable';
const HOUR = 3_600_000;

export interface BucketStorage {
  /** URL the browser PUTs the file to within 10 min; the signature covers Content-Type, Content-Length and Cache-Control. */
  presignPut(key: string, o: { type: string; bytes: number }): Promise<string>;
  /** GET URL signed as of the start of the current UTC hour, valid 2 h: the same URL all hour, so the browser's HTTP cache is reused. */
  presignGet(key: string, now?: number): Promise<{ url: string; expiresAt: Date }>;
  head(key: string): Promise<{ bytes: number; type: string } | null>;
  /** The first `n` bytes (a Range request). */
  read(key: string, n: number): Promise<Uint8Array>;
  delete(keys: string[]): Promise<void>;
  /** Keys under `prefix`; with `before` (epoch ms) only objects last modified before it. */
  list(prefix: string, before?: number): AsyncIterable<string>;
}

export type S3Config = Required<Pick<Config, 'S3_PROVIDER' | 'S3_ENDPOINT' | 'S3_REGION' | 'S3_BUCKET' | 'S3_ACCESS_KEY_ID' | 'S3_SECRET_ACCESS_KEY'>>;
export const s3Config = (c: Config): S3Config | null => (c.S3_BUCKET ? c as S3Config : null);

export const s3Client = (c: S3Config) => new S3Client({
  endpoint: c.S3_ENDPOINT, region: c.S3_REGION, forcePathStyle: false,
  credentials: { accessKeyId: c.S3_ACCESS_KEY_ID, secretAccessKey: c.S3_SECRET_ACCESS_KEY },
  // the SDK's default CRC32 checksums would sign the checksum of an empty body into presigned PUTs (browser uploads then fail)
  requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED',
});
const status = (e: unknown) => (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;

export function s3Storage(c: S3Config): BucketStorage {
  const client = s3Client(c), Bucket = c.S3_BUCKET;
  const signed = new Map<string, Promise<{ url: string; expiresAt: Date }>>();
  let signedHour = -1;
  return {
    presignPut: (Key, o) => getSignedUrl(client, new PutObjectCommand({ Bucket, Key, ContentType: o.type, ContentLength: o.bytes, CacheControl: AUDIO_CACHE }),
      { expiresIn: 600, signableHeaders: new Set(['content-type', 'content-length', 'cache-control']) }),
    presignGet(Key, now = Date.now()) {
      const hour = now - (now % HOUR);
      if (hour !== signedHour) { signed.clear(); signedHour = hour; }
      else if (signed.size > 10_000) signed.clear();
      let p = signed.get(Key);
      if (!p) {
        const signingDate = new Date(hour), expiresAt = new Date(hour + 2 * HOUR);
        p = getSignedUrl(client, new GetObjectCommand({ Bucket, Key }), { expiresIn: 7200, signingDate })
          .then(url => ({ url, expiresAt }), e => { signed.delete(Key); throw e; });
        signed.set(Key, p);
      }
      return p;
    },
    async head(Key) {
      try { const r = await client.send(new HeadObjectCommand({ Bucket, Key })); return { bytes: r.ContentLength ?? 0, type: r.ContentType ?? '' }; }
      catch (e) { if (status(e) === 404) return null; throw e; }
    },
    async read(Key, n) {
      const r = await client.send(new GetObjectCommand({ Bucket, Key, Range: `bytes=0-${n - 1}` }));
      return r.Body ? r.Body.transformToByteArray() : new Uint8Array();
    },
    // one DeleteObject per key: DeleteObjects needs Content-MD5, which the SDK no longer sends and B2/R2 may require
    async delete(keys) { // 20 at a time: one by one, deleting an account's ~2000 objects outlasts the function timeout
      for (let i = 0; i < keys.length; i += 20) await Promise.all(keys.slice(i, i + 20).map(Key => client.send(new DeleteObjectCommand({ Bucket, Key }))));
    },
    async *list(Prefix, before = Infinity) {
      let ContinuationToken: string | undefined;
      do {
        const r = await client.send(new ListObjectsV2Command({ Bucket, Prefix, ContinuationToken }));
        for (const o of r.Contents ?? []) if (o.Key && +(o.LastModified ?? 0) < before) yield o.Key;
        ContinuationToken = r.NextContinuationToken;
      } while (ContinuationToken);
    },
  };
}

/** Account deletion: every object under `prefix` (before the rows go: then nothing names them any more). */
export async function deleteUnder(storage: BucketStorage, prefix: string) {
  const keys: string[] = [];
  for await (const k of storage.list(prefix)) keys.push(k);
  await storage.delete(keys);
}

/** Daily gc: deletes the objects under `prefix` (last modified before `before`) whose key `known` does not return; 500 keys per lookup. */
export async function sweepOrphans(storage: BucketStorage, prefix: string, known: (keys: string[]) => Promise<(string | null)[]>, before?: number) {
  let n = 0; const batch: string[] = [];
  const sweep = async () => {
    const k = new Set(await known(batch)), gone = batch.filter(x => !k.has(x));
    await storage.delete(gone); n += gone.length; batch.length = 0;
  };
  for await (const k of storage.list(prefix, before)) { batch.push(k); if (batch.length === 500) await sweep(); }
  if (batch.length) await sweep();
  return n;
}
