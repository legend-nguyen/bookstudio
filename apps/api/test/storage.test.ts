// The real S3 implementation: signing is pure (no network); the live part runs only with S3_TEST_BUCKET (a separate bucket).
import { describe, expect, it } from 'vitest';
import { s3Config, s3Storage, type S3Config } from '../src/storage';
import { config } from './helpers';

const fake: S3Config = { S3_PROVIDER: 'b2', S3_ENDPOINT: 'https://s3.us-west-004.backblazeb2.com', S3_REGION: 'us-west-004', S3_BUCKET: 'bucket', S3_ACCESS_KEY_ID: 'id', S3_SECRET_ACCESS_KEY: 'secret' };

describe('S3 signing', () => {
  const s = s3Storage(fake), at = Date.UTC(2026, 11, 12, 10, 0, 0);
  it('GET URLs are signed per UTC hour: memoized within an hour, re-signed on the next, valid 2 h', async () => {
    const p1 = s.presignGet('audio/u/x.mp3', at + 60_000), p2 = s.presignGet('audio/u/x.mp3', at + 59 * 60_000);
    expect(p1).toBe(p2); // same in-hour promise: zero repeat SigV4 work across viewers
    const [a, b, c] = await Promise.all([p1, p2, s.presignGet('audio/u/x.mp3', at + 61 * 60_000)]);
    expect(a.url).toBe(b.url);
    expect(c.url).not.toBe(a.url);
    const q = new URL(a.url).searchParams;
    expect(q.get('X-Amz-Date')).toBe('20261212T100000Z');
    expect(q.get('X-Amz-Expires')).toBe('7200');
    expect(a.expiresAt.toISOString()).toBe('2026-12-12T12:00:00.000Z');
    expect(new URL(a.url).host).toBe('bucket.s3.us-west-004.backblazeb2.com'); // virtual-hosted, not path style
  });
  it('PUT URLs sign Content-Type, Content-Length and Cache-Control, with no checksum the browser cannot send', async () => {
    const q = new URL(await s.presignPut('audio/u/x.mp3', { type: 'audio/mpeg', bytes: 1234 })).searchParams;
    expect(q.get('X-Amz-SignedHeaders')!.split(';')).toEqual(expect.arrayContaining(['cache-control', 'content-length', 'content-type', 'host']));
    expect(q.get('X-Amz-Expires')).toBe('600');
    expect([...q.keys()].filter(k => /checksum/i.test(k))).toEqual([]);
  });
});

const testBucket = process.env.S3_TEST_BUCKET, live = s3Config(config);
describe.skipIf(!testBucket || !live)('S3 live (S3_TEST_BUCKET)', () => {
  it('presigned PUT → HEAD → Range read → presigned GET → list → delete', async () => {
    const s = s3Storage({ ...live!, S3_BUCKET: testBucket! }), key = `audio/test/${Date.now()}.mp3`, body = new Uint8Array(70_000).fill(7);
    body.set([0x49, 0x44, 0x33]);
    const put = await fetch(await s.presignPut(key, { type: 'audio/mpeg', bytes: body.length }), { method: 'PUT', body, headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private, max-age=31536000, immutable' } });
    expect(put.status).toBe(200);
    try {
      expect(await s.head(key)).toEqual({ bytes: body.length, type: 'audio/mpeg' });
      expect((await s.read(key, 65536)).length).toBe(65536);
      const got = await fetch((await s.presignGet(key)).url, { headers: { Range: 'bytes=0-9' } });
      expect(got.status).toBe(206);
      expect(got.headers.get('cache-control')).toBe('private, max-age=31536000, immutable');
      const keys: string[] = []; for await (const k of s.list('audio/test/')) keys.push(k);
      expect(keys).toContain(key);
    } finally { await s.delete([key]); }
    expect(await s.head(key)).toBeNull();
  });
});
