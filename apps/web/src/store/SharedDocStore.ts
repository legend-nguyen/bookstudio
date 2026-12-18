// Share-link viewer (/s/<token>): the published copy, read-only. Nothing is written anywhere (no IndexedDB, no server) except a like.
import { parseDoc, type Doc, type DocStore, type ImageSize, type LikeState, type TrackRef } from '@bs/shared';
import { api } from './api';
import { AssetUrls, VideoUrls, type UrlMap, type VideoUrlMap } from './assetUrls';
import { signedSource } from './audioLibrary';

/** What GET /api/s/:token says about letters: is the public guestbook on, and how many letters it shows. */
export interface MailboxInfo { guestbookEnabled: boolean; publicCount: number }

export class SharedDocStore implements DocStore {
  // the published images' signed URLs came with the doc; refreshed by asking for the share again (its map only)
  private urls = new AssetUrls((id, z) => `${this.url}/assets/${id}${z === 'thumb' ? '?size=thumb' : ''}`, () => api<{ assetUrls?: UrlMap }>(this.url).then(r => r.assetUrls ?? {}));
  // only rights-confirmed clips of the published copy are signed (the server decides)
  private videos = new VideoUrls(() => void api<{ videoUrls?: VideoUrlMap }>(this.url).then(r => this.videos.set(r.videoUrls), () => undefined));
  constructor(readonly token: string, private doc: Doc, private like: LikeState, readonly mailbox: MailboxInfo = { guestbookEnabled: false, publicCount: 0 }, assetUrls?: UrlMap, videoUrls?: VideoUrlMap) { this.urls.set(assetUrls); this.videos.set(videoUrls); }
  private get url() { return `/api/s/${encodeURIComponent(this.token)}`; }
  /** The state that came with the doc (no extra request); `fresh` asks the server again (after a login). */
  async getLike(fresh = false) { if (fresh) this.like = (await api<{ like: LikeState }>(this.url)).like; return this.like; }
  async setLike(liked: boolean) {
    const r = await api<Pick<LikeState, 'count' | 'liked'>>(this.url + '/like', { method: 'PUT', body: { liked } });
    this.like = { ...this.like, ...r };
    return r;
  }
  async load() { return this.doc; }
  async save() {}
  async clear() {}
  async putAsset() { return ''; }
  assetUrl(ref: string, size: ImageSize = 'full') { return ref.startsWith('asset:') ? this.urls.url(ref.slice(6), size) : ref; }
  videoUrl(ref: string) { return this.videos.url(ref); }
  listAssets() { return []; }
  removeAsset() {}
  async exportDoc(doc: Doc) { return doc; }
  async importDoc(json: unknown) { return parseDoc(json); }
  // only songs the owner confirmed the rights to (the server checks); a guest's device-local songs never leave that device
  async trackSource(ref: TrackRef) { return ref.startsWith('audio:') ? signedSource(`${this.url}/audio/${ref.slice(6)}/url`).catch(() => null) : null; }
  saveGain() {}
}
