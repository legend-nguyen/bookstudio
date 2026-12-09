// Share-link viewer (/s/<token>): the published copy, read-only. Nothing is written anywhere (no IndexedDB, no server).
import { parseDoc, type Doc, type DocStore } from '@bs/shared';

export class SharedDocStore implements DocStore {
  constructor(readonly token: string, private doc: Doc) {}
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
