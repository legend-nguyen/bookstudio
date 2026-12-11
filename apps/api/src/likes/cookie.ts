// bs_liked: the anonymous likes of one browser, signed so it cannot be forged. Nothing about visitors is stored server-side.
// value = base64url(payload) "." base64url(HMAC-SHA256(secret, payload)); payload = version byte + 17-byte entries
// (16-byte book uuid + flag), oldest first.
import { createHmac, timingSafeEqual } from 'node:crypto';

export const LIKE_COOKIE = 'bs_liked';
export const MAX_ENTRIES = 150; // 1 + 150 × 17 bytes → ~3.4 KB of cookie
/** 1 = an anonymous like counted for this browser; 2 = this browser's like belongs to an account. */
export type Flag = 1 | 2;
/** book id → flag, in insertion order (first = oldest). */
export type Likes = Map<string, Flag>;

const VERSION = 1, ENTRY = 17;
const sign = (secret: string, payload: Buffer) => createHmac('sha256', secret).update(payload).digest();
const verify = (secret: string, payload: Buffer, sig: Buffer) => { const want = sign(secret, payload); return sig.length === want.length && timingSafeEqual(sig, want); };
const toUuid = (h: string) => `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;

/** Re-adding an id makes it the newest; beyond 150 entries the oldest are dropped. */
export const setLike = (likes: Likes, bookId: string, flag: Flag) => { likes.delete(bookId); likes.set(bookId, flag); };

export function encodeLikes(likes: Likes, secret: string): string {
  const entries = [...likes].slice(-MAX_ENTRIES), payload = Buffer.alloc(1 + entries.length * ENTRY);
  payload[0] = VERSION;
  entries.forEach(([id, flag], i) => { Buffer.from(id.replace(/-/g, ''), 'hex').copy(payload, 1 + i * ENTRY); payload[1 + i * ENTRY + 16] = flag; });
  return payload.toString('base64url') + '.' + sign(secret, payload).toString('base64url');
}

/** null when missing, malformed, wrongly signed or of another version: the caller treats it as empty and replaces it. */
export function decodeLikes(value: string | undefined, secret: string): Likes | null {
  const [p, s, ...rest] = (value ?? '').split('.');
  if (!p || !s || rest.length) return null;
  const payload = Buffer.from(p, 'base64url');
  if (!verify(secret, payload, Buffer.from(s, 'base64url')) || payload[0] !== VERSION || (payload.length - 1) % ENTRY) return null;
  const likes: Likes = new Map();
  for (let o = 1; o < payload.length; o += ENTRY) {
    const flag = payload[o + 16];
    if (flag === 1 || flag === 2) likes.set(toUuid(payload.toString('hex', o, o + 16)), flag);
  }
  return likes;
}
