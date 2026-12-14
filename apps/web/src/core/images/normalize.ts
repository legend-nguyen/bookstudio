// Phase 15a: every image becomes WebP on this device before it is stored anywhere: ≤1600 px full + ≤320 px thumb, upright
// (EXIF orientation applied), alpha kept, all metadata (EXIF, GPS) dropped by the canvas re-encode. Runs in a Web Worker
// (OffscreenCanvas) when it can, else here. Browsers without a WebP encoder (Safari) load a WASM one, only then.
import type { NormalizedImage } from '@bs/shared';

export const MAX_SOURCE = 15 * 1024 * 1024, FULL = 1600, THUMB = 320;
export const HEIC_MSG = 'Ảnh HEIC chưa hỗ trợ, hãy xuất sang JPG';
type Kind = 'jpeg' | 'png' | 'webp' | 'gif' | 'heic';
const ascii = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));

/** Container from magic bytes (never the file name or the browser's type). */
export function sniffImage(b: Uint8Array): Kind | null {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
  if (ascii(b, 0, 8) === '\x89PNG\r\n\x1a\n') return 'png';
  if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'webp';
  if (ascii(b, 0, 4) === 'GIF8') return 'gif';
  if (ascii(b, 4, 4) === 'ftyp' && /^(hei[cxsm]|hev[cxsm]|mif1|msf1|avci)$/.test(ascii(b, 8, 4))) return 'heic';
  return null;
}
/** Long edge ≤ `max`, never upscaled. */
export function fitSize(w: number, h: number, max: number) {
  const k = Math.min(1, max / Math.max(w, h));
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}
export const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');

type Canvas = OffscreenCanvas | HTMLCanvasElement;
type Ctx2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;
const canvas = (w: number, h: number): Canvas => {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
};
const ctx2d = (c: Canvas) => { const x = c.getContext('2d') as Ctx2D | null; if (!x) throw new Error('canvas 2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; return x; };

/** Halving steps, then the exact size: a single big downscale skips source pixels (moiré, jaggies) even at 'high'. */
function scaled(src: CanvasImageSource & { width: number; height: number }, w: number, h: number): Canvas {
  let cur: CanvasImageSource = src, cw = src.width, ch = src.height;
  while (cw / 2 >= w * 1.5 && ch / 2 >= h * 1.5) {
    const c = canvas(Math.round(cw / 2), Math.round(ch / 2)); ctx2d(c).drawImage(cur, 0, 0, c.width, c.height);
    cur = c; cw = c.width; ch = c.height;
  }
  const out = canvas(w, h); ctx2d(out).drawImage(cur, 0, 0, w, h); return out;
}

async function encode(c: Canvas, quality: number): Promise<Blob> {
  const b = 'convertToBlob' in c ? await c.convertToBlob({ type: 'image/webp', quality })
    : await new Promise<Blob | null>(res => c.toBlob(res, 'image/webp', quality));
  if (b?.type === 'image/webp') return b;
  const { default: webp } = await import('@jsquash/webp/encode.js'); // Safari: no native WebP encoder
  const px = ctx2d(c).getImageData(0, 0, c.width, c.height);
  return new Blob([await webp(px, { quality: Math.round(quality * 100) })], { type: 'image/webp' });
}

/** The pipeline itself, on whichever thread calls it. Errors with a user-facing message are `ImageError`s. */
export async function normalizeHere(file: Blob): Promise<NormalizedImage> {
  if (file.size > MAX_SOURCE) throw new ImageError('Ảnh lớn hơn 15 MB.');
  const kind = sniffImage(new Uint8Array(await file.slice(0, 16).arrayBuffer()));
  if (kind === 'heic') throw new ImageError(HEIC_MSG);
  if (!kind) throw new ImageError('Chỉ nhận ảnh JPG, PNG, WebP hoặc GIF.');
  const sourceSha256 = hex(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new ImageError('Không đọc được ảnh.'); }); // GIF: first frame
  try {
    const f = fitSize(bmp.width, bmp.height, FULL), t = fitSize(bmp.width, bmp.height, THUMB);
    const full = await encode(scaled(bmp, f.width, f.height), 0.85), thumb = await encode(scaled(bmp, t.width, t.height), 0.8);
    return { full, thumb, width: f.width, height: f.height, sourceSha256, bytes: full.size };
  } finally { bmp.close(); }
}
export class ImageError extends Error {}

/* ---------- worker (one, lazily), main-thread fallback ---------- */
type Reply = { id: number; ok: NormalizedImage } | { id: number; error: string; user: boolean };
let worker: Worker | null | undefined, seq = 0;
const waiting = new Map<number, (r: Reply) => void>();
function getWorker() {
  if (worker !== undefined) return worker;
  try {
    worker = typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' ? null : new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker?.addEventListener('message', (e: MessageEvent<Reply>) => { waiting.get(e.data.id)?.(e.data); waiting.delete(e.data.id); });
    worker?.addEventListener('error', () => { worker = null; waiting.forEach((f, id) => f({ id, error: 'worker', user: false })); waiting.clear(); });
  } catch { worker = null; }
  return worker;
}

/** File → WebP full + thumb (+ sha256 of the original, for dedupe). Throws `ImageError` with a message for the user. */
export async function normalizeImage(file: Blob): Promise<NormalizedImage> {
  const w = getWorker();
  if (w) {
    const id = ++seq, r = await new Promise<Reply>(res => { waiting.set(id, res); w.postMessage({ id, file }); });
    if ('ok' in r) return r.ok;
    if (r.user) throw new ImageError(r.error);
  }
  return normalizeHere(file); // no worker, or it failed for a reason of its own (no 2d context in workers, …)
}

/** "4,2 MB" / "310 KB" */
export const fmtBytes = (n: number) => n >= 1024 * 1024 ? `${(n / 1024 / 1024).toLocaleString('vi-VN', { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
