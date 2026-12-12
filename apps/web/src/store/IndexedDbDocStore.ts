// Persistence (IndexedDB — images can be several MB, too big for localStorage). Same DB/store/key as legacy
// (legacy/src/core/store.js), so a doc saved by the legacy app opens here and vice versa.
// The only module that touches IndexedDB or doc.assets.
import { parseDoc, uid, type Doc, type DocStore, type TrackRef } from '@bs/shared';
import { localSource, saveLocalGain } from './audioLibrary';

// v2 (phase 14b) adds the 'audio' store (guest songs, see audioLibrary); 'kv' and its 'doc' key are untouched
const DB = 'pinwheel-book-editor', STORE = 'kv', KEY = 'doc';
let dbp: Promise<IDBDatabase> | null = null;
const open = () => dbp ??= new Promise<IDBDatabase>((res, rej) => {
  const r = indexedDB.open(DB, 2);
  r.onupgradeneeded = () => { for (const s of [STORE, 'audio']) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
  r.onsuccess = () => { const db = r.result; db.onversionchange = () => { db.close(); dbp = null; }; res(db); };
  r.onerror = () => { dbp = null; rej(r.error ?? new Error('IndexedDB')); };
});
export async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>, store = STORE): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode), req = fn(t.objectStore(store));
    t.oncomplete = () => res(req.result); t.onerror = () => rej(t.error ?? new Error('IndexedDB'));
  });
}

export class IndexedDbDocStore implements DocStore {
  private assets: Record<string, string> = {};

  /** null = nothing saved or storage unavailable (as legacy). Throws ZodError if the saved doc is invalid,
   *  so the caller never silently saves a default doc over it. */
  async load(): Promise<Doc | null> {
    const raw = await tx<unknown>('readonly', s => s.get(KEY)).catch(() => null);
    if (raw == null) return null;
    const doc = parseDoc(raw); this.assets = { ...doc.assets }; return doc;
  }
  // this.assets is the whole table (load/importDoc fill it), so a removed image stays removed
  async save(doc: Doc) { await tx('readwrite', s => s.put({ ...doc, assets: this.assets }, KEY)); }
  async clear() { this.assets = {}; await tx('readwrite', s => s.delete(KEY)); }
  async putAsset(file: Blob) {
    const { src } = await fileToDataURL(file);
    const id = uid('a'); this.assets[id] = src; return 'asset:' + id;
  }
  assetUrl(ref: string) { return ref.startsWith('asset:') ? this.assets[ref.slice(6)] ?? '' : ref; }
  listAssets() { return Object.keys(this.assets).map(id => 'asset:' + id); }
  removeAsset(ref: string) { delete this.assets[ref.slice(6)]; }
  async exportDoc(doc: Doc): Promise<Doc> { return { ...doc, assets: { ...this.assets } }; }
  // legacy replaced the asset table on import; merging keeps images the current doc still points to
  async importDoc(json: unknown) { const doc = parseDoc(json); Object.assign(this.assets, doc.assets); return doc; }
  // guest songs only: an account's 'audio:' refs need the account
  async trackSource(ref: TrackRef) { return ref.startsWith('local:') ? localSource(ref) : null; }
  saveGain(ref: TrackRef, db: number) { if (ref.startsWith('local:')) void saveLocalGain(ref, db).catch(() => undefined); }
}

export function downloadJSON(obj: unknown, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

// Reads an image file, downscales to `max` px on the long side, returns a dataURL.
export function fileToDataURL(file: Blob, max = 1600): Promise<{ src: string; width: number; height: number }> {
  return new Promise((res, rej) => {
    if (file.type === 'image/svg+xml') {
      const fr = new FileReader(); fr.onload = () => res({ src: fr.result as string, width: 0, height: 0 }); fr.onerror = () => rej(fr.error ?? new Error('Không đọc được ảnh')); fr.readAsDataURL(file); return;
    }
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
      const w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k);
      const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d')?.drawImage(im, 0, 0, w, h);
      URL.revokeObjectURL(url);
      // WebP keeps transparency at a fraction of PNG's size; browsers that can't encode it return PNG → old behaviour
      let src = c.toDataURL('image/webp', .88);
      if (!src.startsWith('data:image/webp')) src = c.toDataURL(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', .88);
      res({ src, width: w, height: h });
    };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Không đọc được ảnh')); };
    im.src = url;
  });
}
