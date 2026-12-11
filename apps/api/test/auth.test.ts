import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createSession, hashToken } from '../src/auth/sessions';
import { sessions, users } from '../src/db/schema';
import { ORIGIN, config, fakeJwt, testApp, truncate, type TestApp } from './helpers';

const DAY = 86_400_000;
const claims = (over: object = {}) => ({
  iss: 'https://accounts.google.com', aud: config.GOOGLE_CLIENT_ID, exp: Math.floor(Date.now() / 1000) + 3600,
  sub: 'g-123', email: 'an@example.com', email_verified: true, name: 'An', picture: 'https://x/a.png', ...over,
});
let idClaims: object = claims();
const google = {
  createAuthorizationURL: (state: string, _v: string, scopes: string[]) => new URL(`https://accounts.google.com/o/oauth2/v2/auth?state=${state}&scope=${scopes.join('+')}`),
  validateAuthorizationCode: async (code: string) => { if (code !== 'good') throw new Error('invalid_grant'); return { idToken: () => fakeJwt(idClaims) }; },
};

let app: TestApp;
beforeAll(async () => { app = await testApp(google); });
afterAll(() => app.close());
beforeEach(async () => { idClaims = claims(); await truncate(app); });

const newUser = async () => (await app.db.insert(users).values({ googleSub: 's1', email: 'u@example.com', name: 'U' }).returning())[0]!;
const me = (token?: string) => app.inject({ url: '/api/me', cookies: token ? { bs_session: token } : {} });

describe('health', () => {
  it('runs select 1', async () => {
    const res = await app.inject('/api/health');
    expect(res.json()).toEqual({ ok: true, db: 'up' });
  });
});

describe('sessions + /api/me', () => {
  it('401 without cookie, or with an unknown token', async () => {
    for (const res of [await me(), await me('nope')]) {
      expect(res.statusCode).toBe(401);
      expect(res.json()).toEqual({ error: { code: 'unauthorized', message: expect.any(String) } });
    }
  });

  it('stores only sha256(token) and returns the user', async () => {
    const u = await newUser();
    const { token } = await createSession(app.db, u.id, 'vitest');
    const [row] = await app.db.select().from(sessions);
    expect(row!.id).toBe(hashToken(token));
    expect(row!.id).not.toBe(token);
    const res = await me(token);
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ id: u.id, email: 'u@example.com', name: 'U', avatarUrl: null });
  });

  it('rejects and deletes an expired session', async () => {
    const u = await newUser();
    const { token } = await createSession(app.db, u.id, null, new Date(Date.now() - 1000));
    expect((await me(token)).statusCode).toBe(401);
    expect(await app.db.select().from(sessions)).toHaveLength(0);
  });

  it('slides expiry only when < 15 days remain', async () => {
    const u = await newUser();
    const fresh = await createSession(app.db, u.id, null, new Date(Date.now() + 20 * DAY));
    const res1 = await me(fresh.token);
    expect(res1.cookies.find(c => c.name === 'bs_session')).toBeUndefined();

    const old = await createSession(app.db, u.id, null, new Date(Date.now() + 10 * DAY));
    const res2 = await me(old.token);
    expect(res2.statusCode).toBe(200);
    expect(res2.cookies.find(c => c.name === 'bs_session')?.value).toBe(old.token);
    const [row] = await app.db.select().from(sessions).where(eq(sessions.id, hashToken(old.token)));
    expect(row!.expiresAt.getTime()).toBeGreaterThan(Date.now() + 29 * DAY);
  });
});

describe('logout + Origin guard', () => {
  it('deletes the session and clears the cookie', async () => {
    const { token } = await createSession(app.db, (await newUser()).id, null);
    const res = await app.inject({ method: 'POST', url: '/api/auth/logout', headers: { origin: ORIGIN }, cookies: { bs_session: token } });
    expect(res.statusCode).toBe(204);
    expect(res.cookies.find(c => c.name === 'bs_session')?.value).toBe('');
    expect(await app.db.select().from(sessions)).toHaveLength(0);
    expect((await me(token)).statusCode).toBe(401);
  });

  it('rejects non-GET requests without our Origin', async () => {
    const { token } = await createSession(app.db, (await newUser()).id, null);
    for (const headers of [{}, { origin: 'https://evil.example' }]) {
      const res = await app.inject({ method: 'POST', url: '/api/auth/logout', headers, cookies: { bs_session: token } });
      expect(res.statusCode).toBe(403);
      expect(res.json().error.code).toBe('bad_origin');
    }
    expect(await app.db.select().from(sessions)).toHaveLength(1);
  });
});

describe('Google callback (client mocked)', () => {
  const start = async () => {
    const res = await app.inject('/api/auth/google');
    expect(res.statusCode).toBe(302);
    const state = new URL(res.headers.location as string).searchParams.get('state')!;
    const cookies = Object.fromEntries(res.cookies.map(c => [c.name, c.value]));
    expect(cookies.bs_oauth_state).toBe(`${state} /`); // no returnTo → /
    expect(cookies.bs_oauth_verifier).toBeTruthy();
    return { state, cookies };
  };
  const callback = (q: string, cookies: Record<string, string>) => app.inject({ url: `/api/auth/google/callback?${q}`, cookies });

  it('logs in, upserts by google_sub and /api/me returns the user', async () => {
    for (const name of ['An', 'An Nguyễn']) {
      idClaims = claims({ name });
      const { state, cookies } = await start();
      const res = await callback(`code=good&state=${state}`, cookies);
      expect(res.statusCode).toBe(200);
      expect(res.body).toContain("BroadcastChannel('bs-auth')");
      const session = res.cookies.find(c => c.name === 'bs_session')!;
      expect(session.httpOnly).toBe(true);
      expect(session.sameSite).toBe('Lax');
      expect((await me(session.value)).json()).toMatchObject({ email: 'an@example.com', name, avatarUrl: 'https://x/a.png' });
    }
    expect(await app.db.select().from(users)).toHaveLength(1);
  });

  it('rejects a wrong or missing state', async () => {
    const { cookies } = await start();
    expect((await callback('code=good&state=forged', cookies)).statusCode).toBe(400);
    expect((await callback('code=good&state=x', {})).statusCode).toBe(400);
  });

  it('returnTo: same-origin paths ride in the state cookie to the page after login; anything else is /', async () => {
    const cases = [['/s/abc?x=1#y', '/s/abc?x=1#y'], ['/</script>', '/</script>'], ['//evil.com', '/'], ['/\\evil.com', '/'],
      ['https://evil.com/x', '/'], [`${ORIGIN}/x`, '/'], ['javascript:alert(1)', '/'], ['evil', '/'], ['/a b', '/'], ['', '/']];
    for (const [returnTo, to] of cases) {
      const res = await app.inject({ url: '/api/auth/google', query: { returnTo: returnTo! } });
      const state = new URL(res.headers.location as string).searchParams.get('state')!;
      const cookies = Object.fromEntries(res.cookies.map(c => [c.name, c.value]));
      expect(cookies.bs_oauth_state, returnTo).toBe(`${state} ${to}`);
      const page = await callback(`code=good&state=${state}`, cookies);
      expect(page.body, returnTo).toContain(`location.replace(${JSON.stringify(to).replace(/</g, '\\u003c')})`);
    }
  });

  it('rejects unverified emails, bad audience, expired tokens and failed exchanges', async () => {
    const cases: [object, string, number, string][] = [
      [claims({ email_verified: false }), 'good', 403, 'email_unverified'],
      [claims({ aud: 'someone-else' }), 'good', 400, 'oauth_failed'],
      [claims({ exp: 1 }), 'good', 400, 'oauth_failed'],
      [claims(), 'bad', 400, 'oauth_failed'],
    ];
    for (const [c, code, status, err] of cases) {
      idClaims = c;
      const { state, cookies } = await start();
      const res = await callback(`code=${code}&state=${state}`, cookies);
      expect(res.statusCode).toBe(status);
      expect(res.json().error.code).toBe(err);
    }
    expect(await app.db.select().from(users)).toHaveLength(0);
  });
});
