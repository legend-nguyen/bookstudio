// Share-link viewer (/s/<token>): the published copy, read-only. Nothing is written anywhere (no IndexedDB, no server) except a like.
import { parseDoc, type Doc, type DocStore, type LikeState } from '@bs/shared';
import { api } from './api';

/** What GET /api/s/:token says about letters: is the public guestbook on, and how many letters it shows. */
export interface MailboxInfo { guestbookEnabled: boolean; publicCount: number }

export class SharedDocStore implements DocStore {
  constructor(readonly token: string, private doc: Doc, private like: LikeState, readonly mailbox: MailboxInfo = { guestbookEnabled: false, publicCount: 0 }) {}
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
  assetUrl(ref: string) { return ref.startsWith('asset:') ? `/api/s/${encodeURIComponent(this.token)}/assets/${ref.slice(6)}` : ref; }
  listAssets() { return []; }
  removeAsset() {}
  async exportDoc(doc: Doc) { return doc; }
  async importDoc(json: unknown) { return parseDoc(json); }
}
