// Phase 20b: visitors' voice wishes — ownership and limits, the CHECK, URL access, the clip leaving with its letter, "Đưa vào sách".
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { eq, sql } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { gcAssets } from '../src/assets';
import { audioTracks, bookMessages, books } from '../src/db/schema';
import { config, signIn, truncate, type Caller, type TestApp } from './helpers';
import { memoryStorage } from './memStorage';

type Doc = { pages: { elements: Record<string, unknown>[] }[] } & Record<string, unknown>;
const fixture = () => JSON.parse(readFileSync(new URL('../../../fixtures/playroom-default.json', import.meta.url), 'utf8')) as Doc;
const MP3 = 'audio/mpeg', PEAKS = Array(64).fill(400);
const mp3 = (seed: number, n = 4096) => { const b = new Uint8Array(n); b.set([0x49, 0x44, 0x33, 4, 0]); b[n - 1] = seed; b[n - 2] = seed >> 8; return b; };

let app: TestApp, mem: ReturnType<typeof memoryStorage>, seq = 0;
beforeEach(async () => { mem = memoryStorage(); app = await buildApp(config, { storage: mem.storage }); await truncate(app); });
afterEach(() => app.close());

/** A ready clip of the caller: start → PUT → complete. */
async function clip(call: Caller, o: object = {}) {
  const b = mp3(++seq);
  const r = await call({ method: 'POST', url: '/api/audio/uploads', payload: { sha256: createHash('sha256').update(b).digest('hex'), bytes: b.length, mime: MP3, durationMs: 20_000, title: 'Lời chúc', kind: 'voice', peaks: PEAKS, rightsConfirmed: true, ...o } });
  expect(r.statusCode, r.body).toBe(201);
  mem.put(r.json().uploadUrl, b, MP3);
  expect((await call({ method: 'POST', url: `/api/audio/${r.json().id}/complete` })).statusCode).toBe(200);
  return r.json().id as string;
}
async function sharedBook(share: object = { guestbookEnabled: true, guestbookAutoApprove: true }) {
  const owner = await signIn(app, 'owner' + ++seq);
  const id = (await owner.call({ method: 'POST', url: '/api/books', payload: { doc: fixture() } })).json().id as string;
  const token = (await owner.call({ method: 'PUT', url: `/api/books/${id}/share`, payload: { enabled: true, ...share } })).json().url.split('/s/')[1] as string;
  return { id, token, owner };
}
const send = (c: Caller, token: string, payload: object) => c({ method: 'POST', url: `/api/s/${token}/messages`, payload: { body: '', allowPublic: true, ...payload } });
const code = (r: { statusCode: number; json(): { error?: { code: string } } }) => [r.statusCode, r.json().error?.code];
const rows = async () => (await app.db.select({ id: audioTracks.id }).from(audioTracks)).map(r => r.id);
const voiceKeys = () => [...mem.objects.keys()].filter(k => k.startsWith('voice/'));

describe('sending', () => {
  it('the sender\'s own ready voice clip, ≤ 60 s, once; words optional with it, required without', async () => {
    const { token, owner } = await sharedBook(), u = await signIn(app, 'v'), other = await signIn(app, 'w');
    const v = await clip(u.call);
    expect(code(await send(u.call, token, {}))).toEqual([422, 'invalid']);
    expect(code(await send(u.call, token, { voiceId: await clip(other.call) }))).toEqual([422, 'bad_voice']); // someone else's
    expect(code(await send(u.call, token, { voiceId: await clip(u.call, { kind: 'music', title: 'Bài' }) }))).toEqual([422, 'bad_voice']);
    expect(code(await send(u.call, token, { voiceId: await clip(u.call, { durationMs: 60_001 }) }))).toEqual([413, 'voice_too_long']);
    const ok = await send(u.call, token, { voiceId: v });
    expect(ok.statusCode).toBe(201);
    expect(code(await send(u.call, token, { voiceId: v, body: 'lần nữa' }))).toEqual([409, 'voice_used']);
    expect(code(await send(owner.call, token, { voiceId: v }))).toEqual([403, 'owner']);
    // the CHECK holds without the route too
    await expect(app.db.execute(sql`insert into ${bookMessages} (book_id, sender_id, body) select book_id, sender_id, '' from ${bookMessages} limit 1`)).rejects.toThrow();
  });

  it('3 voice wishes per sender per hour', async () => {
    const { token } = await sharedBook(), u = await signIn(app, 'v');
    for (let i = 0; i < 3; i++) expect((await send(u.call, token, { voiceId: await clip(u.call) })).statusCode).toBe(201);
    expect(code(await send(u.call, token, { voiceId: await clip(u.call) }))).toEqual([429, 'too_many']);
    expect((await send(u.call, token, { body: 'chỉ chữ' })).statusCode).toBe(201); // words still go
  });
});

describe('listening', () => {
  it('owner and sender in the mailbox; anyone on a public letter while the link is open; nothing else', async () => {
    const { id, token, owner } = await sharedBook(), u = await signIn(app, 'v'), stranger = await signIn(app, 'x');
    const pub = (await send(u.call, token, { voiceId: await clip(u.call), body: 'Chúc mừng' })).json().id as number;
    const priv = (await send(u.call, token, { voiceId: await clip(u.call), allowPublic: false })).json().id as number;
    const mine = (i: number, c: Caller) => c({ url: `/api/messages/${i}/voice-url` });
    expect((await mine(priv, owner.call)).json().url).toMatch(/^https:\/\/bucket\.test\/voice\//);
    expect((await mine(priv, u.call)).statusCode).toBe(200);
    expect((await mine(priv, stranger.call)).statusCode).toBe(404);

    const gb = (await app.inject({ url: `/api/s/${token}/guestbook` })).json();
    expect(gb.items).toHaveLength(1);
    expect(gb.items[0]).toMatchObject({ id: pub, body: 'Chúc mừng', voice: { durationMs: 20_000, peaks: PEAKS } });
    const box = (await owner.call({ url: `/api/books/${id}/messages` })).json().items;
    expect(box.map((l: { voice: { id: string } | null }) => !!l.voice?.id)).toEqual([true, true]);
    const anon = (i: number) => app.inject({ url: `/api/s/${token}/messages/${i}/voice-url` });
    expect((await anon(pub)).statusCode).toBe(200);
    expect((await anon(priv)).statusCode).toBe(404);
    await owner.call({ method: 'POST', url: `/api/messages/${pub}/unpublish` });
    expect((await anon(pub)).statusCode).toBe(404);
    await owner.call({ method: 'POST', url: `/api/messages/${pub}/approve` });
    await owner.call({ method: 'PUT', url: `/api/books/${id}/share`, payload: { password: '1234' } });
    expect(code(await anon(pub))).toEqual([401, 'password_required']);
    await owner.call({ method: 'PUT', url: `/api/books/${id}/share`, payload: { password: null, expiresAt: '2001-01-01T00:00:00Z' } });
    expect((await anon(pub)).statusCode).toBe(410);
  });
});

describe('the clip leaves with its letter', () => {
  it('sender delete, owner delete, block + delete, deleting the clip itself', async () => {
    const { token, owner } = await sharedBook(), u = await signIn(app, 'v');
    const wish = async () => (await send(u.call, token, { voiceId: await clip(u.call) })).json().id as number;
    const a = await wish(), b = await wish();
    expect(await rows()).toHaveLength(2); expect(voiceKeys()).toHaveLength(2);
    expect((await u.call({ method: 'DELETE', url: `/api/messages/${a}` })).statusCode).toBe(204);
    expect((await owner.call({ method: 'DELETE', url: `/api/messages/${b}` })).statusCode).toBe(204);
    expect(await rows()).toEqual([]); expect(voiceKeys()).toEqual([]);

    const c = await wish(), [vc] = await rows();
    expect((await u.call({ method: 'DELETE', url: `/api/audio/${vc}` })).statusCode).toBe(204); // from the sender's voice library
    expect(await app.db.select().from(bookMessages).where(eq(bookMessages.id, c))).toEqual([]);

    await wish();
    expect((await owner.call({ method: 'POST', url: '/api/blocks', payload: { userId: u.id, deleteTheirLetters: true } })).statusCode).toBe(204);
    expect(await rows()).toEqual([]); expect(voiceKeys()).toEqual([]);
  });

  it('a clip the sender also uses in their own book stays in their library when the letter goes', async () => {
    const { token, owner } = await sharedBook(), u = await signIn(app, 'v'), v = await clip(u.call);
    const doc = fixture(); doc.pages[0]!.elements.push({ id: 'mine', type: 'voice', x: 0, y: 0, w: 340, h: 96, src: `audio:${v}`, style: 'bubble', color: '#F4C84A' } as never);
    expect((await u.call({ method: 'POST', url: '/api/books', payload: { doc } })).statusCode).toBe(201);
    const letter = (await send(u.call, token, { voiceId: v })).json().id as number;
    expect((await owner.call({ method: 'DELETE', url: `/api/messages/${letter}` })).statusCode).toBe(204);
    expect(await rows()).toEqual([v]); expect(voiceKeys()).toHaveLength(1);
  });

  it('the book going for good (gc, or its owner\'s account) takes the visitors\' clips', async () => {
    const one = await sharedBook(), two = await sharedBook(), u = await signIn(app, 'v');
    await send(u.call, one.token, { voiceId: await clip(u.call) });
    await send(u.call, two.token, { voiceId: await clip(u.call) });
    await one.owner.call({ method: 'DELETE', url: `/api/books/${one.id}` });
    await gcAssets(app.db, mem.storage);
    expect(await rows()).toHaveLength(1);
    expect((await two.owner.call({ method: 'DELETE', url: '/api/me' })).statusCode).toBe(204);
    expect(await rows()).toEqual([]); expect(voiceKeys()).toEqual([]);
  });
});

describe('"Đưa vào sách"', () => {
  it('a voice element of a public-allowed wish saves, publishes and plays; deleting the letter takes it out everywhere', async () => {
    const { id, token, owner } = await sharedBook({ guestbookEnabled: true, guestbookAutoApprove: true, autoUpdate: true }), u = await signIn(app, 'v');
    const v = await clip(u.call), letter = (await send(u.call, token, { voiceId: v })).json().id as number;
    const privV = await clip(u.call); await send(u.call, token, { voiceId: privV, allowPublic: false });
    const el = (src: string, msgRef?: string) => ({ id: 'v-' + src.slice(-4), type: 'voice', x: 10, y: 10, w: 340, h: 96, src, style: 'bubble', color: '#F4C84A', label: 'Lời chúc của v', ...(msgRef ? { msgRef } : {}) });
    const put = async (els: object[]) => {
      const cur = (await owner.call({ url: `/api/books/${id}` })).json(), doc = fixture();
      doc.pages[0]!.elements.push(...els as Record<string, unknown>[]);
      return owner.call({ method: 'PUT', url: `/api/books/${id}`, payload: { doc }, headers: { 'if-match': String(cur.version) } });
    };
    expect(code(await put([el(`audio:${v}`, '999')]))).toEqual([400, 'bad_msg_ref']);
    expect((await put([el(`audio:${v}`, String(letter)), el(`audio:${privV}`)])).statusCode).toBe(200);
    const saved = JSON.stringify((await owner.call({ url: `/api/books/${id}` })).json().doc);
    expect(saved).toContain(`"audio:${v}"`); expect(saved).not.toContain(privV); // a private letter's clip is not the book's to show
    expect((await owner.call({ url: `/api/audio/${v}/url` })).statusCode).toBe(200); // the editor plays it
    expect((await app.inject({ url: `/api/s/${token}/audio/${v}/url` })).statusCode).toBe(200); // the published copy too

    expect((await u.call({ method: 'DELETE', url: `/api/messages/${letter}` })).statusCode).toBe(204);
    const [b] = await app.db.select({ doc: books.doc }).from(books).where(eq(books.id, id));
    expect(JSON.stringify(b!.doc)).not.toContain(v);
    expect((await app.inject({ url: `/api/s/${token}/audio/${v}/url` })).statusCode).toBe(404);
    expect(voiceKeys()).toHaveLength(1); // only the private wish's clip is left
  });
});
