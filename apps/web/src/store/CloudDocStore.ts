// Logged-in persistence: the server copy (PUT with If-Match) plus a per-user IndexedDB cache (`user:<id>:book:<id>`)
// that holds unsent edits until the server has them. Images live on the server as `asset:<uuid>`.
import { ASSET_REF, DATA_URL, deepClone, mapStrings, mapTracks, parseDoc, type Doc, type DocStore, type LikeState, type TrackRef } from '@bs/shared';
import { userTracks } from '../core/audio/tracks';
import type { Engine } from '../core/engine';
import { ApiError, api } from './api';
import { cloudAudio, localSource, saveCloudGain, saveLocalGain, signedSource } from './audioLibrary';
import { fileToDataURL, IndexedDbDocStore, tx } from './IndexedDbDocStore';

interface Cached { doc: Doc; base: number; dirty: boolean }
interface Remote { version: number; doc: Doc; likeCount?: number; unreadCount?: number; pendingCount?: number }
/** The owner's letters waiting: unread, and public ones waiting for approval. */
export interface LetterCounts { unread: number; pending: number }
export type ConflictChoice = 'local' | 'server';
const BACKOFF = [2e3, 5e3, 15e3, 30e3, 60e3];

const blobToDataUrl = (b: Blob) => new Promise<string>((res, rej) => {
  const fr = new FileReader(); fr.onload = () => res(fr.result as string); fr.onerror = () => rej(fr.error ?? new Error('FileReader')); fr.readAsDataURL(b);
});
const fetchBlob = async (url: string) => { const r = await fetch(url); if (!r.ok) throw new ApiError(r.status, 'asset', 'Không tải được ảnh.'); return r.blob(); };

export class CloudDocStore implements DocStore {
  private engine: Engine | null = null;
  private base = 0;                 // server version the next PUT is based on
  private latest: Doc | null = null; private seq = 0; private sent = 0;
  private running = false; private closed = false; private tries = 0; private retry: ReturnType<typeof setTimeout> | undefined;
  private waiters: [() => void, (e: unknown) => void][] = [];
  private refs = new Set<string>();
  private afterAttach: (() => Promise<void>) | null = null;

  private gotLikes: (n: number) => void = () => {};
  private likeCount = new Promise<number>(res => { this.gotLikes = res; });

  /** From every GET of the book (load, refresh); null until the first answer. */
  letters: LetterCounts | null = null;
  private letterSubs = new Set<() => void>();

  constructor(readonly userId: string, readonly bookId: string, private ask: () => Promise<ConflictChoice>) { addEventListener('online', this.flush); addEventListener('visibilitychange', this.onVisible); }
  /** The owner's view: the count only, from the GET /api/books/:id this store makes anyway (pending until the server answers once). */
  async getLike(): Promise<LikeState> { return { count: await this.likeCount, liked: false, canToggle: false, reason: 'owner' }; }
  onLetters(f: () => void) { this.letterSubs.add(f); return () => { this.letterSubs.delete(f); }; }
  setLetters(c: LetterCounts) { this.letters = c; this.letterSubs.forEach(f => f()); }
  private got(r: Remote) { this.gotLikes(r.likeCount ?? 0); this.setLetters({ unread: r.unreadCount ?? 0, pending: r.pendingCount ?? 0 }); }
  // no polling (Neon scales to zero): the counts and a newer server copy come when the tab is looked at again
  private onVisible = () => { if (document.visibilityState === 'visible' && this.engine && !this.closed) void this.refresh(); };
  private get key() { return `user:${this.userId}:book:${this.bookId}`; }
  /** Edits not yet on the server. */
  get dirty() { return this.seq !== this.sent; }

  /** The cached copy right away when there is one (synced in attach()), else the server copy. */
  async load(): Promise<Doc> {
    const c = await tx<Cached | undefined>('readonly', s => s.get(this.key)).catch(() => undefined);
    if (c) {
      const doc = parseDoc(c.doc); this.base = c.base; this.track(doc);
      // edits from an earlier offline session; refresh too so the owner's like count arrives (it never adopts while dirty)
      if (c.dirty) { this.latest = doc; this.seq++; this.afterAttach = () => { void this.refresh(); return this.flush(); }; }
      else this.afterAttach = this.refresh;
      return doc;
    }
    const r = await api<Remote>(`/api/books/${this.bookId}`), doc = parseDoc(r.doc);
    this.got(r);
    this.base = r.version; this.track(doc); await this.cache(doc, r.version, false);
    return doc;
  }
  /** Called once the engine has booted: remote copies and save status go through it from now on. */
  attach(engine: Engine) { this.engine = engine; void this.afterAttach?.(); this.afterAttach = null; }
  /** Stops syncing (logout / account deletion): nothing is written after this. */
  close() { this.closed = true; clearTimeout(this.retry); removeEventListener('online', this.flush); removeEventListener('visibilitychange', this.onVisible); }

  /** Server copy + counts (load, tab visible again, mailbox opened). */
  refresh = async () => {
    const r = await api<Remote>(`/api/books/${this.bookId}`).catch(() => null); // offline: keep showing the cache
    if (r) this.got(r);
    if (r && r.version > this.base && !this.dirty) this.adopt(r.doc, r.version);
  };
  /** Shows a server copy (newer version, restore, conflict "use server"): no save, pending edits dropped. */
  adopt(doc: Doc, version: number) {
    this.base = version; this.sent = this.seq; this.latest = null; this.track(doc);
    void this.cache(doc, version, false);
    this.engine?.applyDoc(parseDoc(doc));
    this.settle();
  }

  save(doc: Doc): Promise<void> {
    if (this.closed) return Promise.resolve();
    this.latest = { ...deepClone(doc), assets: {} }; this.seq++;
    void this.cache(this.latest, this.base, true); // first on this device, so nothing is lost offline
    return new Promise((res, rej) => { this.waiters.push([res, rej]); void this.flush(); });
  }

  private flush = async () => {
    if (this.running || this.closed || !this.engine) return;
    this.running = true; clearTimeout(this.retry);
    try {
      while (this.seq !== this.sent) {
        const seq = this.seq, doc = this.latest!;
        const r = await api<{ version: number }>(`/api/books/${this.bookId}`, { method: 'PUT', headers: { 'if-match': String(this.base) }, body: { doc } })
          .catch((e: unknown) => e instanceof ApiError && e.status === 409 ? this.conflict(e.body as Remote, doc) : Promise.reject(e));
        if (!r) continue;
        this.base = r.version; this.sent = seq; this.tries = 0;
        if (seq === this.seq) await this.cache(doc, r.version, false);
      }
      this.settle();
    } catch (e) {
      // retrying cannot fix a rejected doc or an expired session; the edits stay in the cache
      if (e instanceof ApiError && e.status < 500 && e.status !== 408 && e.status !== 429) { this.settle(e); return; }
      this.engine.setSaveStatus(e instanceof ApiError ? 'error' : 'offline');
      this.retry = setTimeout(this.flush, BACKOFF[Math.min(this.tries++, BACKOFF.length - 1)]);
    } finally { this.running = false; }
  };
  /** 409: the user picks a side; the other copy is kept as a 'conflict' revision. Returns null so the loop goes on. */
  private async conflict(server: Remote, mine: Doc): Promise<null> {
    const keepMine = await this.ask() === 'local';
    await api(`/api/books/${this.bookId}/revisions`, { method: 'POST', body: { doc: keepMine ? server.doc : mine } });
    if (keepMine) this.base = server.version; else this.adopt(server.doc, server.version);
    return null;
  }
  private settle(err?: unknown) {
    const w = this.waiters; this.waiters = [];
    w.forEach(([res, rej]) => (err ? rej(err) : res()));
    if (!w.length) this.engine?.setSaveStatus(err ? 'error' : 'saved');
  }
  private cache(doc: Doc, base: number, dirty: boolean) {
    return this.closed ? Promise.resolve() : tx('readwrite', s => s.put({ doc, base, dirty } satisfies Cached, this.key)).catch(() => undefined);
  }
  private track(doc: unknown) { mapStrings(doc, s => (ASSET_REF.test(s) && this.refs.add(s), s)); }

  async clear() { await tx('readwrite', s => s.delete(this.key)); }
  async putAsset(file: Blob) {
    if (!navigator.onLine) throw new ApiError(0, 'offline', 'Đang ngoại tuyến – chưa tải ảnh lên được.');
    const form = new FormData(); form.append('file', await fetchBlob((await fileToDataURL(file)).src)); // same downscale as guest mode
    const ref = 'asset:' + (await api<{ id: string }>('/api/assets', { method: 'POST', body: form })).id;
    this.refs.add(ref); return ref;
  }
  assetUrl(ref: string) { return ref.startsWith('asset:') ? '/api/assets/' + ref.slice(6) : ref; }
  listAssets() { return [...this.refs]; }
  // the server file goes with `npm run assets:gc` once nothing references it
  removeAsset(ref: string) { this.refs.delete(ref); }
  /** Legacy export format: every image re-embedded as a data URL in `assets`. */
  async exportDoc(doc: Doc): Promise<Doc> {
    const assets: Record<string, string> = {}, refs = new Set<string>();
    mapStrings(doc, s => (ASSET_REF.test(s) && refs.add(s), s));
    for (const ref of refs) assets[ref.slice(6)] = await blobToDataUrl(await fetchBlob(this.assetUrl(ref)));
    return { ...deepClone(doc), assets };
  }
  /** A legacy/guest export: its data URLs are uploaded and the refs rewritten (dangling refs become empty, as on the server). */
  async importDoc(json: unknown): Promise<Doc> {
    const src = parseDoc(json), ids = new Map<string, string>(), urls: string[] = [];
    mapStrings({ ...src, assets: Object.values(src.assets) }, s => (DATA_URL.test(s) && urls.push(s), s));
    for (const u of urls) if (!ids.has(u)) ids.set(u, await this.putAsset(await fetchBlob(u)));
    const ref = (u: string | undefined) => (u && ids.get(u)) ?? '';
    const doc = parseDoc(mapStrings({ ...src, assets: {} }, s => ASSET_REF.test(s) ? ref(src.assets[s.slice(6)]) : DATA_URL.test(s) ? ref(s) : s));
    // songs of another account would make every save fail (the server only takes the owner's tracks)
    await cloudAudio.list().catch(() => undefined);
    const mine = new Set(userTracks().map(t => t.ref));
    return mapTracks(doc, r => (r.startsWith('audio:') && !mine.has(r) ? null : r));
  }
  /** The account's songs by presigned URL; 'local:' ones still on this device (not moved to the account) play from IndexedDB. */
  async trackSource(ref: TrackRef) { return ref.startsWith('audio:') ? signedSource(`/api/audio/${ref.slice(6)}/url`).catch(() => null) : localSource(ref); }
  saveGain(ref: TrackRef, db: number) { if (ref.startsWith('audio:')) saveCloudGain(ref, db); else void saveLocalGain(ref, db).catch(() => undefined); }
}

/* ---------- account-level IndexedDB chores (this module owns the per-user keys) ---------- */
/** Removes every `user:<id>:*` entry (logout, account deletion). */
export const wipeUserCache = (userId: string) => tx('readwrite', s => s.delete(IDBKeyRange.bound(`user:${userId}:`, `user:${userId};`, false, true)));
/** The guest book of this device, legacy export format, or null. */
export async function guestExport(): Promise<Doc | null> {
  const g = new IndexedDbDocStore(), doc = await g.load().catch(() => null);
  return doc && g.exportDoc(doc);
}
export const clearGuest = () => new IndexedDbDocStore().clear();
