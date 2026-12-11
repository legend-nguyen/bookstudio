import { createHmac, randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { LIKE_COOKIE, MAX_ENTRIES, decodeLikes, encodeLikes, setLike, type Likes } from '../src/likes/cookie';

const SECRET = 'x'.repeat(32);
const jar = (n: number, flag: 1 | 2 = 1): Likes => new Map(Array.from({ length: n }, () => [randomUUID(), flag]));

describe('bs_liked cookie', () => {
  it('round-trips ids and flags in order', () => {
    const likes = jar(3); setLike(likes, randomUUID(), 2);
    expect(decodeLikes(encodeLikes(likes, SECRET), SECRET)).toEqual(likes);
    expect([...decodeLikes(encodeLikes(new Map(), SECRET), SECRET)!]).toEqual([]);
  });

  it('keeps the newest 150 entries under 3.5 KB', () => {
    const likes = jar(MAX_ENTRIES + 20), value = encodeLikes(likes, SECRET);
    expect(`${LIKE_COOKIE}=${value}`.length).toBeLessThan(3500);
    expect([...decodeLikes(value, SECRET)!.keys()]).toEqual([...likes.keys()].slice(-MAX_ENTRIES));
  });

  it('re-adding an id makes it the newest', () => {
    const likes = jar(2), [first] = likes.keys();
    setLike(likes, first!, 2);
    expect([...likes.keys()].at(-1)).toBe(first);
  });

  it('rejects a bad signature, another secret, another version and garbage', () => {
    const value = encodeLikes(jar(2), SECRET), [p, s] = value.split('.') as [string, string];
    const payload = Buffer.from(p, 'base64url'); payload[1]! ^= 1;
    const version2 = Buffer.from(p, 'base64url'); version2[0] = 2;
    for (const bad of [
      `${payload.toString('base64url')}.${s}`, encodeLikes(jar(2), 'y'.repeat(32)), `${version2.toString('base64url')}.${createHmac('sha256', SECRET).update(version2).digest('base64url')}`, // validly signed, unknown version
      p, `${value}.x`, '', undefined, 'not a cookie',
    ]) expect(decodeLikes(bad, SECRET)).toBeNull();
  });
});
