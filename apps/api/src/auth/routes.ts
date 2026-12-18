import { generateCodeVerifier, generateState } from 'arctic';
import { eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { App } from '../app';
import { httpError } from '../errors';
import { dropBookLetters } from '../audio';
import { bookMessages, books, bookStats, sessions, userLikeSets, users } from '../db/schema';
import { deleteLetters } from '../letters';
import { deleteUnder } from '../storage';
import { SESSION_COOKIE, createSession, hashToken, loadSessionUser, setSessionCookie } from './sessions';

/** The part of arctic's `Google` we use — tests inject a fake. */
export interface GoogleClient {
  createAuthorizationURL(state: string, codeVerifier: string, scopes: string[]): URL;
  validateAuthorizationCode(code: string, codeVerifier: string): Promise<{ idToken(): string }>;
}

const STATE = 'bs_oauth_state', VERIFIER = 'bs_oauth_verifier', OAUTH_PATH = '/api/auth';
const authLimit = { rateLimit: { max: 20, timeWindow: '1 minute' } };
// Login runs in a popup: tell the opening tab (BroadcastChannel — Google's COOP cuts window.opener) and close;
// if this was a full-page login (popup blocked), close() is a no-op and we go to returnTo.
const donePage = (to: string) => `<!doctype html><meta charset="utf-8"><title>Đăng nhập</title><script>new BroadcastChannel('bs-auth').postMessage('login');close();setTimeout(()=>location.replace(${JSON.stringify(to).replace(/</g, '\\u003c')}),300)</script>`;

/** A same-origin path ("/…", not "//…" or "/\\…", which browsers read as another host); anything else is "/". */
export function safeReturnTo(p: unknown, origin: string) {
  if (typeof p !== 'string' || p.length > 1000 || !/^\/(?![/\\])/.test(p) || /[\\\s\p{Cc}]/u.test(p)) return '/';
  return new URL(p, origin).origin === origin ? p : '/';
}

const IdTokenClaims = z.object({
  iss: z.enum(['https://accounts.google.com', 'accounts.google.com']),
  aud: z.string(), exp: z.number(), sub: z.string().min(1),
  email: z.email(), email_verified: z.boolean().optional(),
  name: z.string().optional(), picture: z.string().optional(),
});

/** id_token straight from Google's token endpoint over TLS: OIDC Core §3.1.3.7 lets TLS stand in for the signature check;
 *  the claims (iss, aud, exp) are still verified here. */
export function parseIdToken(idToken: string, clientId: string, now = Date.now()) {
  const c = IdTokenClaims.parse(JSON.parse(Buffer.from(idToken.split('.')[1] ?? '', 'base64url').toString('utf8')));
  if (c.aud !== clientId) throw new Error('id_token aud mismatch');
  if (c.exp * 1000 <= now) throw new Error('id_token expired');
  return c;
}

export function authRoutes(app: App, google: GoogleClient) {
  const { db, config } = app;
  const tmpCookie = { path: OAUTH_PATH, httpOnly: true, sameSite: 'lax', secure: config.COOKIE_SECURE, maxAge: 600 } as const;

  app.get('/api/auth/google', { config: authLimit, schema: { querystring: z.object({ returnTo: z.string().optional() }) } }, async (req, reply) => {
    const state = generateState(), verifier = generateCodeVerifier();
    // state cookie = "<state> <returnTo>": arctic's state is base64url, so the first space splits them
    reply.setCookie(STATE, `${state} ${safeReturnTo(req.query.returnTo, config.APP_ORIGIN)}`, tmpCookie).setCookie(VERIFIER, verifier, tmpCookie);
    return reply.redirect(google.createAuthorizationURL(state, verifier, ['openid', 'email', 'profile']).toString());
  });

  app.get('/api/auth/google/callback', {
    config: authLimit,
    schema: { querystring: z.object({ code: z.string().optional(), state: z.string().optional(), error: z.string().optional() }) },
  }, async (req, reply) => {
    const { code, state } = req.query, [saved, returnTo] = (req.cookies[STATE] ?? '').split(/ (.*)/s), verifier = req.cookies[VERIFIER];
    reply.clearCookie(STATE, { path: OAUTH_PATH }).clearCookie(VERIFIER, { path: OAUTH_PATH });
    if (!code || !state || !saved || !verifier || state !== saved) throw httpError(400, 'bad_oauth_state', 'Phiên đăng nhập không hợp lệ, hãy thử lại.');

    let claims: z.output<typeof IdTokenClaims>;
    try { claims = parseIdToken((await google.validateAuthorizationCode(code, verifier)).idToken(), config.GOOGLE_CLIENT_ID); }
    catch (e) { req.log.warn({ err: e }, 'google code exchange failed'); throw httpError(400, 'oauth_failed', 'Không đăng nhập được với Google.'); }
    if (claims.email_verified !== true) throw httpError(403, 'email_unverified', 'Email Google chưa được xác minh.');

    const profile = { email: claims.email, name: claims.name ?? null, avatarUrl: claims.picture ?? null };
    const [user] = await db.insert(users).values({ googleSub: claims.sub, ...profile })
      .onConflictDoUpdate({ target: users.googleSub, set: { ...profile, lastLoginAt: sql`now()` } })
      .returning({ id: users.id });
    const { token, expiresAt } = await createSession(db, user!.id, req.headers['user-agent'] ?? null);
    setSessionCookie(reply, config.COOKIE_SECURE, token, expiresAt);
    return reply.type('text/html; charset=utf-8').header('cache-control', 'no-store').send(donePage(safeReturnTo(returnTo, config.APP_ORIGIN)));
  });

  app.post('/api/auth/logout', async (req, reply) => {
    const token = req.cookies[SESSION_COOKIE];
    if (token) await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
    return reply.clearCookie(SESSION_COOKIE, { path: '/' }).code(204).send();
  });

  // signed out = 204, not 401: every guest page load asks, and browsers log any 4xx to the console
  app.get('/api/me', async (req, reply) => await loadSessionUser(db, req, reply, config.COOKIE_SECURE) ?? reply.code(204).send());

  // account deletion: FK cascades remove sessions, books, revisions, shares, stats, likes, assets and their blobs, audio_tracks
  app.delete('/api/me', { onRequest: app.requireUser }, async (req, reply) => {
    const id = req.user!.id;
    if (app.storage) { await deleteUnder(app.storage, `audio/${id}/`); await deleteUnder(app.storage, `voice/${id}/`); await deleteUnder(app.storage, `images/${id}/`); await deleteUnder(app.storage, `video/${id}/`); await deleteUnder(app.storage, `shares/${id}/`); } // the bucket first: once the rows are gone nothing names these objects (audio:gc would still find them)
    const keys = await app.tx(async t => {
      // their likes leave the counters with them; ids of deleted books simply match no row
      await t.update(bookStats).set({ likeCount: sql`greatest(${bookStats.likeCount} - 1, 0)`, updatedAt: sql`now()` })
        .where(sql`${bookStats.bookId} in (select unnest(${userLikeSets.bookIds}) from ${userLikeSets} where ${userLikeSets.userId} = ${id})`);
      await deleteLetters(t, eq(bookMessages.senderId, id)); // fixes other books' counters and strips their bubbles first; their clips are under voice/<id>/
      const keys = await dropBookLetters(t, sql`select ${books.id} from ${books} where ${books.ownerId} = ${id}`); // visitors' voice wishes to their books
      await t.delete(users).where(eq(users.id, id));
      return keys;
    });
    if (app.storage) await app.storage.delete(keys).catch((e: unknown) => req.log.warn({ err: e }, 'voice wishes left for audio:gc'));
    return reply.clearCookie(SESSION_COOKIE, { path: '/' }).code(204).send();
  });
}
