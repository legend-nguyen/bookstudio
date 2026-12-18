// Phase 16: share-link passwords (argon2id, node:crypto — Node ≥ 24.7) and the two signed visitor cookies:
// bs_unlock_<8 hex> (one per protected link) and bs_viewed (view dedupe). Nothing about visitors is stored server-side.
import { argon2, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const kdf = promisify(argon2);
const M = 19456, T = 2, P = 1; // OWASP's argon2id minimum (19 MiB, 2 passes)
const PHC = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([A-Za-z0-9+/]+)\$([A-Za-z0-9+/]+)$/;
const b64 = (b: Buffer) => b.toString('base64').replace(/=+$/, '');
const derive = (pw: string, nonce: Buffer, m: number, t: number, p: number, tagLength: number) =>
  kdf('argon2id', { message: Buffer.from(pw.normalize('NFC')), nonce, memory: m, passes: t, parallelism: p, tagLength });

export async function hashPassword(pw: string) {
  const salt = randomBytes(16), tag = await derive(pw, salt, M, T, P, 32);
  return `$argon2id$v=19$m=${M},t=${T},p=${P}$${b64(salt)}$${b64(tag)}`;
}
export async function verifyPassword(phc: string, pw: string) {
  const r = PHC.exec(phc);
  if (!r) return false;
  const want = Buffer.from(r[5]!, 'base64'), got = await derive(pw, Buffer.from(r[4]!, 'base64'), +r[1]!, +r[2]!, +r[3]!, want.length);
  return timingSafeEqual(got, want);
}

export const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');
/** One cookie per link, so unlocking a second book never replaces the first. */
export const unlockCookie = (token: string) => `bs_unlock_${tokenHash(token).slice(0, 8)}`;
export const VIEW_COOKIE = 'bs_viewed';

// the purpose is part of the MAC: a cookie of one kind never verifies as another (they share LIKE_COOKIE_SECRET)
const mac = (secret: string, purpose: string, payload: Buffer) => createHmac('sha256', secret).update(purpose + '\0').update(payload).digest();
const seal = (secret: string, purpose: string, payload: Buffer) => payload.toString('base64url') + '.' + mac(secret, purpose, payload).toString('base64url');
function open(secret: string, purpose: string, value: string | undefined) {
  const [p, s, ...rest] = (value ?? '').split('.');
  if (!p || !s || rest.length) return null;
  const payload = Buffer.from(p, 'base64url'), sig = Buffer.from(s, 'base64url'), want = mac(secret, purpose, payload);
  return sig.length === want.length && timingSafeEqual(sig, want) ? payload : null;
}

export interface Unlock { tokenHash: string; passwordVersion: number; exp: number } // exp: ms since epoch
export const encodeUnlock = (u: Unlock, secret: string) => seal(secret, 'unlock', Buffer.from(JSON.stringify(u)));
/** Valid only for this token (a rotated link has another hash), this password version and before exp. */
export function unlockValid(value: string | undefined, secret: string, token: string, passwordVersion: number, now = Date.now()) {
  const p = open(secret, 'unlock', value);
  if (!p) return false;
  try {
    const u = JSON.parse(p.toString()) as Partial<Unlock>;
    return u.tokenHash === tokenHash(token) && u.passwordVersion === passwordVersion && typeof u.exp === 'number' && u.exp > now;
  } catch { return false; }
}

/* bs_viewed: entries of 16-byte book uuid + 3-byte hour stamp (hours since epoch), oldest first; ≤ 150 → ~3.9 KB */
export const MAX_VIEWED = 150;
const ENTRY = 19, HOUR = 3_600_000;
export type Viewed = Map<string, number>; // book id → hour stamp
export const hourNow = (now = Date.now()) => Math.floor(now / HOUR);
const toUuid = (h: string) => `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;

export function encodeViewed(v: Viewed, secret: string, hour = hourNow()) {
  const entries = [...v].filter(([, h]) => hour - h < 24).slice(-MAX_VIEWED), payload = Buffer.alloc(entries.length * ENTRY);
  entries.forEach(([id, h], i) => { Buffer.from(id.replace(/-/g, ''), 'hex').copy(payload, i * ENTRY); payload.writeUIntBE(h, i * ENTRY + 16, 3); });
  return seal(secret, 'viewed', payload);
}
export function decodeViewed(value: string | undefined, secret: string): Viewed {
  const p = open(secret, 'viewed', value), v: Viewed = new Map();
  if (p && p.length % ENTRY === 0) for (let o = 0; o < p.length; o += ENTRY) v.set(toUuid(p.toString('hex', o, o + 16)), p.readUIntBE(o + 16, 3));
  return v;
}
/** True (and the entry refreshed as the newest) when this browser has not counted this book in the last 24 h. */
export function takeView(v: Viewed, bookId: string, hour = hourNow()) {
  const h = v.get(bookId);
  if (h !== undefined && hour - h < 24) return false;
  v.delete(bookId); v.set(bookId, hour);
  return true;
}
