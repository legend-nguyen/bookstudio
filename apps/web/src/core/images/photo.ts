// Filtered photos for the page canvases (phase 19): computed once per (image, variant, crop, filter, output size) in the
// filter worker, kept as ImageBitmaps in a size-capped LRU, so repaints (30 fps animated pages, page turns) never redo them.
import type { ImageElement, ImageFilter } from '@bs/shared';
import { placeEl, type Placement } from './crop';
import { filterPixels, hasFilter } from './filters';

type Drawable = (ImageBitmap | HTMLCanvasElement) & { width: number; height: number };
/** Least-recently-used map with a byte budget; evicted values are close()d (ImageBitmap memory is not GC-timely). */
const close = (v: unknown) => (v as { close?: () => void }).close?.();
export class Lru<V> {
  private m = new Map<string, { v: V; bytes: number }>(); bytes = 0;
  constructor(readonly cap: number) {}
  get(k: string) { const e = this.m.get(k); if (e) { this.m.delete(k); this.m.set(k, e); } return e?.v; }
  has(k: string) { return this.m.has(k); }
  set(k: string, v: V, bytes: number) {
    this.delete(k); this.m.set(k, { v, bytes }); this.bytes += bytes;
    for (const [ok, oe] of this.m) { if (this.bytes <= this.cap || ok === k) break; this.m.delete(ok); this.bytes -= oe.bytes; close(oe.v); }
  }
  delete(k: string) { const e = this.m.get(k); if (e) { this.m.delete(k); this.bytes -= e.bytes; close(e.v); } }
  clear() { for (const k of [...this.m.keys()]) this.delete(k); }
  get size() { return this.m.size; }
}

const cache = new Lru<Drawable | { raw: true }>(64 * 1024 * 1024);
const pending = new Map<string, Promise<unknown>>();
/** Per element + output width: the last filtered picture and its framing, shown while a new strength / look computes. */
const last = new Map<string, { geo: string; key: string }>();

const mk = (w: number, h: number) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));

/* ---------- worker (one, lazily), main-thread fallback ---------- */
let worker: Worker | null | undefined, seq = 0;
const waiting = new Map<number, (r: { bmp?: ImageBitmap; error?: string }) => void>();
function getWorker() {
  if (worker !== undefined) return worker;
  try {
    worker = typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' ? null : new Worker(new URL('./filterWorker.ts', import.meta.url), { type: 'module' });
    worker?.addEventListener('message', (e: MessageEvent<{ id: number; bmp?: ImageBitmap; error?: string }>) => { waiting.get(e.data.id)?.(e.data); waiting.delete(e.data.id); });
    worker?.addEventListener('error', () => { worker = null; waiting.forEach(f => f({ error: 'worker' })); waiting.clear(); });
  } catch { worker = null; }
  return worker;
}

/** The (sx, sy, sw, sh) part of `im`, resized to ow × oh and filtered. Throws when the pixels can't be read (tainted). */
export async function runFilter(im: CanvasImageSource, r: Pick<Placement, 'sx' | 'sy' | 'sw' | 'sh'>, ow: number, oh: number, f: ImageFilter): Promise<Drawable> {
  const cv = mk(ow, oh), c = cv.getContext('2d', { willReadFrequently: true }) as OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
  c.imageSmoothingQuality = 'high'; c.drawImage(im, r.sx, r.sy, r.sw, r.sh, 0, 0, ow, oh);
  const w = getWorker();
  if (w) {
    const bmp = await createImageBitmap(cv), id = ++seq;
    const res = await new Promise<{ bmp?: ImageBitmap; error?: string }>(ok => { waiting.set(id, ok); w.postMessage({ id, bmp, f }, [bmp]); });
    if (res.bmp) return res.bmp;
    if (res.error !== 'worker') throw new Error(res.error);
  }
  const d = c.getImageData(0, 0, ow, oh); filterPixels(d.data, ow, oh, f); c.putImageData(d, 0, 0);
  return 'transferToImageBitmap' in cv ? cv.transferToImageBitmap() : cv;
}

/**
 * The filtered picture for a page paint, or null (then draw the plain image) while it computes; `ready` fires once it is
 * cached. Output never exceeds the source pixels (no point filtering an upscale); `scale` = canvas px per page unit.
 */
export function filteredPhoto(im: HTMLImageElement, src: string, elId: string, r: Placement, scale: number, f: ImageFilter, ready: () => void): Drawable | null {
  const ow = Math.max(1, Math.round(Math.min(r.dw * scale, r.sw))), oh = Math.max(1, Math.round(Math.min(r.dh * scale, r.sh)));
  const geo = [src, im.naturalWidth, r.sx.toFixed(1), r.sy.toFixed(1), r.sw.toFixed(1), r.sh.toFixed(1), ow, oh].join('|'), key = `${geo}|${f.preset}|${f.intensity.toFixed(2)}`;
  const slot = elId + '|' + ow, hit = cache.get(key);
  if (hit) { last.set(slot, { geo, key }); return 'raw' in hit ? null : hit; }
  if (!pending.has(key)) {
    pending.set(key, runFilter(im, r, ow, oh, f)
      .then(out => cache.set(key, out, ow * oh * 4), () => cache.set(key, { raw: true }, 0))
      .finally(() => { pending.delete(key); ready(); }));
  }
  const prev = last.get(slot), old = prev?.geo === geo ? cache.get(prev.key) : undefined;
  return old && !('raw' in old) ? old : null;
}
/** Resolves when every filter requested so far is done (draw, await, draw again — the link preview picture). */
export const filtersSettled = () => Promise.all([...pending.values()]);
export const clearPhotos = () => { cache.clear(); last.clear(); };

/** One photo element at its source resolution, framed and filtered like on the page (the lightbox). */
export async function paintPhoto(cv: HTMLCanvasElement, im: HTMLImageElement, el: ImageElement) {
  const r = placeEl(el, im.naturalWidth, im.naturalHeight), w = Math.max(1, Math.round(r.sw)), h = Math.max(1, Math.round(r.sh));
  const out = hasFilter(el.filter) ? await runFilter(im, r, w, h, el.filter).catch(() => null) : null;
  cv.width = w; cv.height = h; const c = cv.getContext('2d')!;
  if (out) c.drawImage(out, 0, 0); else c.drawImage(im, r.sx, r.sy, r.sw, r.sh, 0, 0, w, h);
  if (out && 'close' in out) out.close();
}
