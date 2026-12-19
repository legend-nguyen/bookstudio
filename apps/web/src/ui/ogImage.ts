// The link preview picture (og:image, 1200×630 JPEG) drawn in the owner's browser from the book cover, then uploaded to the bucket.
import { COVER_H, PX, type Doc } from '@bs/shared';
import { FONTS, fontsReady, imagesSettled, loadFonts, renderPage, wrapLines } from '../core/render';
import { filtersSettled } from '../core/images/photo';
import { loadTheme } from '../themes';
import { api } from '../store/api';
import { putFile } from '../store/audioLibrary';

export const OG_W = 1200, OG_H = 630, OG_MAX = 300_000;
type AssetUrl = (ref: string, size?: 'full' | 'thumb') => string;

/** What the picture depends on: when it is unchanged the stored image is still right. */
export async function coverHash(doc: Doc) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([doc.theme, doc.cover])));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

const toBlob = (cv: HTMLCanvasElement, q: number) => new Promise<Blob>((res, rej) => cv.toBlob(b => (b ? res(b) : rej(new Error('Không tạo được ảnh xem trước'))), 'image/jpeg', q));

export async function ogImage(doc: Doc, assetUrl: AssetUrl): Promise<Blob> {
  const theme = await loadTheme(doc.theme), p = theme.palette, mk = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  const cover = mk(PX, COVER_H), cc = cover.getContext('2d')!, ctx = { theme, doc, assetUrl };
  await Promise.all([fontsReady(), loadFonts(doc.cover, theme), document.fonts.load(`800 60px ${FONTS.display}`, 'Aă')]).catch(() => undefined);
  renderPage(cc, doc.cover, ctx); // first pass requests the images (crossOrigin, same cache as the book)
  await Promise.race([imagesSettled(), new Promise(r => setTimeout(r, 8000))]);
  renderPage(cc, doc.cover, ctx); // second pass requests the filtered photos (crop + filter as on the page)
  await Promise.race([filtersSettled(), new Promise(r => setTimeout(r, 8000))]);
  renderPage(cc, doc.cover, ctx);

  const cv = mk(OG_W, OG_H), c = cv.getContext('2d')!;
  const g = c.createRadialGradient(360, 300, 60, 600, 315, 900); g.addColorStop(0, p.wood); g.addColorStop(1, p.ink);
  c.fillStyle = g; c.fillRect(0, 0, OG_W, OG_H);
  p.dots.forEach((d, i) => { c.globalAlpha = .5; c.fillStyle = d; c.beginPath(); c.arc(1140 - i * 34, 44 + (i % 2) * 16, 9, 0, Math.PI * 2); c.fill(); });
  c.globalAlpha = 1;
  // the cover, turned slightly away: vertical strips shrink towards the right edge, with a soft shadow under it
  const W = 620, H = W * COVER_H / PX, x0 = 60, cy = OG_H / 2, N = 124, sw = W / N;
  c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 40; c.shadowOffsetY = 18; c.fillStyle = p.ink;
  c.beginPath(); c.moveTo(x0, cy - H / 2); c.lineTo(x0 + W, cy - H * .44); c.lineTo(x0 + W, cy + H * .44); c.lineTo(x0, cy + H / 2); c.fill(); c.restore();
  for (let i = 0; i < N; i++) { const h = H * (1 - .12 * (i + .5) / N); c.drawImage(cover, i * PX / N, 0, PX / N + 1, COVER_H, x0 + i * sw, cy - h / 2, sw + .6, h); }

  const tx = 730, tw = 420, title = doc.cover.title.trim() || doc.site.title.trim() || 'Cuốn sách tranh';
  let size = 64, lines: string[] = [];
  for (; size >= 34; size -= 4) { c.font = `800 ${size}px ${FONTS.display}`; lines = wrapLines(c, title, tw); if (lines.length <= 3) break; }
  if (lines.length > 3) lines = [...lines.slice(0, 2), lines[2] + '…'];
  const lh = size * 1.15, top = cy - (lines.length * lh + 90) / 2;
  c.fillStyle = p.cream; c.textBaseline = 'top';
  lines.forEach((l, i) => c.fillText(l, tx, top + i * lh, tw));
  const by = top + lines.length * lh + 30, label = 'Mở sách ›';
  c.font = `700 26px ${FONTS.body}`; const bw = c.measureText(label).width + 48;
  c.fillStyle = p.red; c.beginPath(); c.roundRect(tx, by, bw, 56, 28); c.fill();
  c.fillStyle = p.cream; c.textBaseline = 'middle'; c.fillText(label, tx + 24, by + 29);

  const b = await toBlob(cv, .85);
  return b.size > OG_MAX ? toBlob(cv, .75) : b;
}

/** Draws, uploads (presigned PUT) and registers the preview; returns the new share state. */
export async function uploadOg<T>(bookId: string, doc: Doc, assetUrl: AssetUrl): Promise<T> {
  const [blob, hash] = await Promise.all([ogImage(doc, assetUrl), coverHash(doc)]), base = `/api/books/${bookId}/share`;
  const r = await api<{ url: string; headers: Record<string, string> }>(`${base}/og-upload`, { method: 'POST', body: { bytes: blob.size } });
  await putFile(r.url, r.headers, blob, () => undefined, new AbortController().signal);
  return api<T>(`${base}/og-complete`, { method: 'POST', body: { hash } });
}
