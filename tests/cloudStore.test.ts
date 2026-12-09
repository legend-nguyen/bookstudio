// CloudDocStore sync rules against a fake fetch (no IndexedDB in node: the cache writes fail quietly, as in a private window).
import { readFileSync } from 'node:fs';
import { parseDoc, type Doc } from '@bs/shared';
import { afterEach, expect, it, vi } from 'vitest';
import { CloudDocStore, type ConflictChoice } from '../apps/web/src/store/CloudDocStore';

const base = parseDoc(JSON.parse(readFileSync(new URL('../fixtures/playroom-default.json', import.meta.url), 'utf8')));
const titled = (title: string): Doc => ({ ...base, cover: { ...base.cover, title } });
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

async function setup(choice: ConflictChoice = 'local') {
  vi.stubGlobal('addEventListener', () => {}); vi.stubGlobal('removeEventListener', () => {});
  const calls: { url: string; method: string; ifMatch?: string; title?: string; assets?: object }[] = [], replies: (Response | Error)[] = [json(200, { version: 3, doc: titled('server v3') })];
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const body = typeof init.body === 'string' ? JSON.parse(init.body) as { doc?: Doc } : undefined;
    calls.push({ url, method: init.method ?? 'GET', ifMatch: (init.headers as Record<string, string>)['if-match'], title: body?.doc?.cover.title, assets: body?.doc?.assets });
    const r = replies.shift() ?? new TypeError('fetch failed');
    if (r instanceof Error) throw r;
    return r;
  });
  const status: string[] = [], applied: Doc[] = [], asked: number[] = [];
  const store = new CloudDocStore('u', 'b', async () => { asked.push(1); return choice; });
  expect((await store.load()).cover.title).toBe('server v3');
  store.attach({ setSaveStatus: (s: string) => status.push(s), applyDoc: (d: Doc) => applied.push(d) } as never);
  calls.length = 0;
  return { store, calls, replies, status, applied, asked };
}

it('offline: keeps the edit, reports "offline", retries with backoff and the same base version', async () => {
  vi.useFakeTimers();
  const { store, calls, replies, status } = await setup();
  replies.push(new TypeError('fetch failed'));
  const saved = store.save(titled('mine'));
  await vi.advanceTimersByTimeAsync(0);
  expect(status).toEqual(['offline']); expect(store.dirty).toBe(true);
  replies.push(json(200, { version: 4 }));
  await vi.advanceTimersByTimeAsync(2000);
  await saved;
  expect(calls.map(c => [c.method, c.ifMatch, c.title])).toEqual([['PUT', '3', 'mine'], ['PUT', '3', 'mine']]);
  expect(store.dirty).toBe(false);
});

it('409 + "Giữ bản trên máy này": server copy kept as a conflict revision, then saved over it', async () => {
  const { store, calls, replies, asked } = await setup('local');
  replies.push(json(409, { version: 5, doc: titled('other tab') }), json(201, { id: 1 }), json(200, { version: 6 }));
  await store.save(titled('mine'));
  expect(asked).toHaveLength(1);
  expect(calls.map(c => [c.method, c.url, c.ifMatch, c.title])).toEqual([
    ['PUT', '/api/books/b', '3', 'mine'], ['POST', '/api/books/b/revisions', undefined, 'other tab'], ['PUT', '/api/books/b', '5', 'mine'],
  ]);
  expect(store.dirty).toBe(false);
});

it('409 + "Dùng bản trên máy chủ": my copy kept as a conflict revision, the server copy is shown', async () => {
  const { store, calls, replies, applied } = await setup('server');
  replies.push(json(409, { version: 5, doc: titled('other tab') }), json(201, { id: 1 }));
  await store.save(titled('mine'));
  expect(calls.map(c => [c.method, c.title])).toEqual([['PUT', 'mine'], ['POST', 'mine']]);
  expect(applied.map(d => d.cover.title)).toEqual(['other tab']);
  // the next edit is based on the server version
  replies.push(json(200, { version: 6 }));
  await store.save(titled('next'));
  expect(calls.at(-1)).toMatchObject({ method: 'PUT', ifMatch: '5' });
});

it('a rejected doc is not retried; the save fails', async () => {
  const { store, replies, calls } = await setup();
  replies.push(json(400, { error: { code: 'bad_doc', message: 'Tài liệu không hợp lệ' } }));
  await expect(store.save(titled('mine'))).rejects.toThrow('Tài liệu không hợp lệ');
  expect(calls).toHaveLength(1); expect(store.dirty).toBe(true);
});

it('asset refs map to /api/assets; data URLs never reach a saved doc', async () => {
  const { store, calls, replies } = await setup();
  expect(store.assetUrl('asset:x')).toBe('/api/assets/x');
  replies.push(json(200, { version: 4 }));
  await store.save({ ...base, assets: { a: 'data:image/png;base64,AA' } });
  expect(calls[0]!.assets).toEqual({});
});
