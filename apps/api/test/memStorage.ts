import type { BucketStorage } from '../src/storage';

/** In-memory bucket for the API tests; `put` is what the browser's PUT to a presigned URL does. `at` = LastModified (ms). */
export function memoryStorage() {
  const objects = new Map<string, { bytes: Uint8Array; type: string; at?: number }>();
  const keyOf = (url: string) => decodeURIComponent(new URL(url).pathname.slice(1));
  const storage: BucketStorage = {
    async presignPut(key, o) { return `https://bucket.test/${key}?type=${encodeURIComponent(o.type)}&bytes=${o.bytes}`; },
    async presignGet(key, now = Date.now()) { const h = now - (now % 3_600_000); return { url: `https://bucket.test/${key}?h=${h}`, expiresAt: new Date(h + 7_200_000) }; },
    async put(key, bytes, type) { objects.set(key, { bytes, type, at: Date.now() }); },
    async head(key) { const o = objects.get(key); return o ? { bytes: o.bytes.length, type: o.type } : null; },
    async read(key, n) { return objects.get(key)?.bytes.slice(0, n) ?? new Uint8Array(); },
    async delete(keys) { keys.forEach(k => objects.delete(k)); },
    async *list(prefix, before = Infinity) { for (const [k, o] of [...objects]) if (k.startsWith(prefix) && (o.at ?? 0) < before) yield k; },
  };
  return { storage, objects, keyOf, put: (url: string, bytes: Uint8Array, type: string) => objects.set(keyOf(url), { bytes, type, at: Date.now() }) };
}
