// Persistence (IndexedDB — images can be several MB, too big for localStorage) + undo history.
const DB = 'pinwheel-book-editor', STORE = 'kv';
let dbp = null;
const open = () => dbp ??= new Promise((res, rej) => {
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
async function tx(mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, mode), req = fn(t.objectStore(STORE));
    t.oncomplete = () => res(req && req.result); t.onerror = () => rej(t.error);
  });
}
export const loadDoc = () => tx('readonly', s => s.get('doc')).catch(() => null);
export const saveDoc = doc => tx('readwrite', s => s.put(doc, 'doc'));
export const clearDoc = () => tx('readwrite', s => s.delete('doc'));

// Snapshots exclude doc.assets (uploaded images are append-only), so undo stays cheap.
export class History {
  constructor(limit = 40) { this.limit = limit; this.stack = []; this.i = -1; }
  snap(doc) { const { assets, ...rest } = doc; return JSON.stringify(rest); }
  reset(doc) { this.stack = [this.snap(doc)]; this.i = 0; }
  commit(doc) {
    const s = this.snap(doc); if (this.stack[this.i] === s) return false;
    this.stack.length = this.i + 1; this.stack.push(s);
    if (this.stack.length > this.limit) this.stack.shift();
    this.i = this.stack.length - 1; return true;
  }
  get canUndo() { return this.i > 0; }
  get canRedo() { return this.i < this.stack.length - 1; }
  undo() { return this.canUndo ? JSON.parse(this.stack[--this.i]) : null; }
  redo() { return this.canRedo ? JSON.parse(this.stack[++this.i]) : null; }
}

export function downloadJSON(obj, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(obj)], { type: 'application/json' }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
export const readJSONFile = file => file.text().then(JSON.parse);

// Reads an image file, downscales to `max` px on the long side, returns a dataURL.
export function fileToDataURL(file, max = 1600) {
  return new Promise((res, rej) => {
    if (file.type === 'image/svg+xml') {
      const fr = new FileReader(); fr.onload = () => res({ src: fr.result, width: 0, height: 0 }); fr.onerror = rej; fr.readAsDataURL(file); return;
    }
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
      const w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k);
      const c = document.createElement('canvas'); c.width = w; c.height = h; c.getContext('2d').drawImage(im, 0, 0, w, h);
      URL.revokeObjectURL(url);
      res({ src: c.toDataURL(file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', .88), width: w, height: h });
    };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Không đọc được ảnh')); };
    im.src = url;
  });
}
