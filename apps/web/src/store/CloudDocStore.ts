// Logged-in persistence: the server copy (PUT with If-Match) plus a per-user IndexedDB cache (`user:<id>:book:<id>`)
// that holds unsent edits until the server has them. Images are `asset:<uuid>`: WebP in the bucket, shown by signed URLs.
import { ASSET_REF, DATA_URL, deepClone, mapStrings, parseDoc, type Doc, type DocStore, type ImageSize, type LikeState, type NormalizedImage, type PutOptions, type TrackRef } from '@bs/shared';
import type { Engine } from '../core/engine';
import { loadTheme } from '../themes';
import { hex, ImageError, normalizeImage } from '../core/images/normalize';
import { ApiError, api } from './api';
import { AssetUrls, VideoUrls, type UrlMap, type VideoUrlMap } from './assetUrls';
import { localSource, putFile, saveCloudGain, saveLocalGain, signedSource } from './audioLibrary';
import { blobToDataUrl, IndexedDbDocStore, tx } from './IndexedDbDocStore';

interface Cached { doc: Doc; base: number; dirty: boolean }
interface Remote { version: number; doc: Doc; likeCount?: number; unreadCount?: number; pendingCount?: number; assetUrls?: UrlMap; videoUrls?: VideoUrlMap }
/** The owner's letters waiting: unread, and public ones waiting for approval. */
export interface LetterCounts { unread: number; pending: number }
export type ConflictChoice = 'local' | 'server';
const BACKOFF = [2e3, 5e3, 15e3, 30e3, 60e3];

const fetchBlob = async (url: string) => { const r = await fetch(url); if (!r.ok) throw new ApiError(r.status, 'asset', 'Không tải được ảnh.'); return r.blob(); };
const fetchUrls = (ids: string[]) => api<UrlMap>('/api/assets/urls', { method: 'POST', body: { ids } });
type Started = { id: string; existing?: true; urls?: UrlMap[string]; fullUrl?: string; thumbUrl?: string; headers?: Record<string, string> };

/** One image to the account: start (quota, dedupe) → both files straight to the bucket → complete (the server checks them).
 *  A cancelled or failed upload leaves a pending row; `assets:gc` removes it after an hour. */
export async function uploadImage(img: NormalizedImage, o: PutOptions = {}): Promise<{ id: string; urls?: UrlMap[string] }> {
  if (!navigator.onLine) throw new ApiError(0, 'offline', 'Đang ngoại tuyến – chưa tải ảnh lên được.');
  const sha256 = hex(await crypto.subtle.digest('SHA-256', await img.full.arrayBuffer()));
  const r = await api<Started>('/api/assets/uploads', { method: 'POST', body: { sourceSha256: img.sourceSha256, sha256, bytes: img.full.size, thumbBytes: img.thumb.size, width: img.width, height: img.height } });
  if (r.existing) { o.progress?.(1); return r; }
  const done = [0, 0], total = img.full.size + img.thumb.size, signal = o.signal ?? new AbortController().signal;
  const part = (i: number, b: Blob) => (f: number) => { done[i] = f * b.size; o.progress?.((done[0]! + done[1]!) / total); };
  await Promise.all([putFile(r.fullUrl!, r.headers!, img.full, part(0, img.full), signal), putFile(r.thumbUrl!, r.headers!, img.thumb, part(1, img.thumb), signal)]);
  return api<{ id: string; urls?: UrlMap[string] }>(`/api/assets/${r.id}/complete`, { method: 'POST' });
}

export class CloudDocStore implements DocStore {
  private engine: Engine | null = null;
  private base = 0;                 // server version the next PUT is based on
  private latest: Doc | null = null; private seq = 0; private sent = 0;
  private running = false; private closed = false; private tries = 0; private retry: ReturnType<typeof setTimeout> | undefined;
  private waiters: [() => void, (e: unknown) => void][] = [];
  private refs = new Set<string>();
  private afterAttach: (() => Promise<void>) | null = null;
  // signed URLs come with every GET of the book; images not (yet) in the map go through the same-origin 302 route
  private urls = new AssetUrls((id, z) => '/api/assets/' + id + (z === 'thumb' ? '?size=thumb' : ''), fetchUrls);
  private videos = new VideoUrls(() => { if (!this.closed) void this.refresh(); });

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
  private got(r: Remote) { this.urls.set(r.assetUrls); this.videos.set(r.videoUrls); this.gotLikes(r.likeCount ?? 0); this.setLetters({ unread: r.unreadCount ?? 0, pending: r.pendingCount ?? 0 }); }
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
      // the one GET of the book starts now; attach() reuses it (server copy, counts, signed image URLs)
      const first = this.fetchBook();
      // edits from an earlier offline session; refresh too so the owner's like count arrives (it never adopts while dirty)
      if (c.dirty) { this.latest = doc; this.seq++; this.afterAttach = () => { void this.refresh(first); return this.flush(); }; }
      else this.afterAttach = () => this.refresh(first);
      // its image URLs before the first paint (bounded: a cold server must not hold the cached copy back); the rest use the 302 route
      if (this.refs.size) await Promise.race([first.then(r => this.urls.set(r?.assetUrls)), new Promise(r => setTimeout(r, 1500))]);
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
  close() { this.closed = true; this.urls.close(); clearTimeout(this.retry); removeEventListener('online', this.flush); removeEventListener('visibilitychange', this.onVisible); }

  /** Server copy + counts (load, tab visible again, mailbox opened). */
  private fetchBook = () => api<Remote>(`/api/books/${this.bookId}`).catch(() => null); // offline: keep showing the cache
  refresh = async (p = this.fetchBook()) => {
    const r = await p;
    if (r) { this.got(r); await loadTheme(r.doc.theme).catch(() => undefined); } // adopt applies it synchronously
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
    if (keepMine) this.base = server.version; else { await loadTheme(server.doc.theme); this.adopt(server.doc, server.version); }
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
  async putAsset(img: NormalizedImage, o?: PutOptions) {
    const r = await uploadImage(img, o);
    if (r.urls) this.urls.set({ [r.id]: r.urls });
    const ref = 'asset:' + r.id; this.refs.add(ref); return ref;
  }
  assetUrl(ref: string, size: ImageSize = 'full') { return ref.startsWith('asset:') ? this.urls.url(ref.slice(6), size) : ref; }
  videoUrl(ref: string) { return this.videos.url(ref); }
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
  /** A legacy/guest export: its data URLs are normalized + uploaded and the refs rewritten (dangling refs and images that
   *  are not JPG/PNG/WebP/GIF, e.g. old SVGs, become empty, as on the server). */
  async importDoc(json: unknown): Promise<Doc> {
    const src = parseDoc(json), ids = new Map<string, string>(), urls: string[] = [];
    mapStrings({ ...src, assets: Object.values(src.assets) }, s => (DATA_URL.test(s) && urls.push(s), s));
    for (const u of urls) if (!ids.has(u)) ids.set(u, await normalizeImage(await fetchBlob(u)).then(n => this.putAsset(n), e => { if (e instanceof ImageError) return ''; throw e; }));
    const ref = (u: string | undefined) => (u && ids.get(u)) ?? '';
    // another account's songs are dropped by the server on save
    await loadTheme(src.theme); // the editor applies it at once (Engine.applyDoc is sync)
    return parseDoc(mapStrings({ ...src, assets: {} }, s => ASSET_REF.test(s) ? ref(src.assets[s.slice(6)]) : DATA_URL.test(s) ? ref(s) : s));
  }
  /** The account's songs by presigned URL; 'local:' ones still on this device (not moved to the account) play from IndexedDB. */
  async trackSource(ref: TrackRef) { return ref.startsWith('audio:') ? signedSource(`/api/audio/${ref.slice(6)}/url`).catch(() => null) : localSource(ref); }
  saveGain(ref: TrackRef, db: number) { if (ref.startsWith('audio:')) saveCloudGain(ref, db); else void saveLocalGain(ref, db).catch(() => undefined); }
}

/* ---------- account-level IndexedDB chores (this module owns the per-user keys) ---------- */
/** Removes every `user:<id>:*` entry (logout, account deletion). */
export const wipeUserCache = (userId: string) => tx('readwrite', s => s.delete(IDBKeyRange.bound(`user:${userId}:`, `user:${userId};`, false, true)));
/** The guest books of this device ready for POST /api/import (the open one first, then the other themes' drafts): their
 *  images already uploaded (guest thumbs reused), so the docs hold only `asset:<uuid>` refs the server keeps; images
 *  normalize could not read (old SVGs) become empty frames, as in importDoc (the server would refuse them and fail the whole import). */
export async function guestForImport(): Promise<Doc[]> {
  const g = new IndexedDbDocStore(), doc = await g.load().catch(() => null);
  if (!doc) return [];
  const docs = [doc, ...await g.drafts(doc.theme).catch(() => [])], ids = new Map<string, string>();
  for (const d of docs) mapStrings(d, s => (ASSET_REF.test(s) && ids.set(s, ''), s)); // only what the books show; "Ảnh của bạn" stays on the device
  try { for (const ref of ids.keys()) { const img = g.image(ref); ids.set(ref, img ? 'asset:' + (await uploadImage(img)).id : ref); } }
  finally { g.close(); }
  return docs.map(d => ({ ...parseDoc(mapStrings(d, s => ids.get(s) || s)), assets: {} }));
}
export const clearGuest = () => new IndexedDbDocStore().clear();
