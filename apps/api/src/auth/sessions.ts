import { createHash, randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { Db } from '../db';
import { sessions, users } from '../db/schema';

export const SESSION_COOKIE = 'bs_session';
const DAY = 86_400_000, TTL = 30 * DAY, SLIDE_BELOW = 15 * DAY;

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

/** New session; returns the raw token (only its hash is stored). */
export async function createSession(db: Db, userId: string, userAgent: string | null, expiresAt = new Date(Date.now() + TTL)) {
  const token = randomBytes(32).toString('base64url');
  await db.insert(sessions).values({ id: hashToken(token), userId, expiresAt, userAgent });
  return { token, expiresAt };
}

export function setSessionCookie(reply: FastifyReply, secure: boolean, token: string, expiresAt: Date) {
  reply.setCookie(SESSION_COOKIE, token, { path: '/', httpOnly: true, sameSite: 'lax', secure, expires: expiresAt });
}

export type SessionUser = { id: string; email: string; name: string | null; avatarUrl: string | null };

/** Resolves the cookie to a user (null if missing/unknown/expired); slides expiry when < 15 days remain. */
// one lookup per request: requireUser, the share gate's owner check and the like/letter routes all ask
const seen = new WeakMap<FastifyRequest, Promise<SessionUser | null>>();
export function loadSessionUser(db: Db, req: FastifyRequest, reply: FastifyReply, secure: boolean): Promise<SessionUser | null> {
  let p = seen.get(req);
  if (!p) seen.set(req, p = lookup(db, req, reply, secure));
  return p;
}
async function lookup(db: Db, req: FastifyRequest, reply: FastifyReply, secure: boolean): Promise<SessionUser | null> {
  const token = req.cookies[SESSION_COOKIE];
  if (!token) return null;
  const id = hashToken(token);
  const [row] = await db.select({ expiresAt: sessions.expiresAt, id: users.id, email: users.email, name: users.name, avatarUrl: users.avatarUrl })
    .from(sessions).innerJoin(users, eq(users.id, sessions.userId)).where(eq(sessions.id, id));
  if (!row) return null;
  const left = row.expiresAt.getTime() - Date.now();
  if (left <= 0) { await db.delete(sessions).where(eq(sessions.id, id)); return null; }
  if (left < SLIDE_BELOW) {
    const expiresAt = new Date(Date.now() + TTL);
    await db.update(sessions).set({ expiresAt }).where(eq(sessions.id, id));
    setSessionCookie(reply, secure, token, expiresAt);
  }
  const { expiresAt: _, ...user } = row;
  return user;
}
