// Phase 16: QR codes of a share link, made in the browser (qrcode-generator, level H, quiet zone 4).
// Drawing uses only fillRect / path calls so tests can rasterise it without a DOM canvas.
import { SITE_BRAND } from '@bs/shared';
import qrcode from 'qrcode-generator';
import type { Ctx2D } from '../core/canvas';
import type { Palette } from '../themes/types';

export type Badge = 'none' | 'monogram' | 'book';
export interface QrColors { fg: string; bg: string }
export const QUIET = 4;
export const CARD = { w: 1240, h: 1748, qr: 860, qrY: 500 } as const; // A6 at 300 dpi

/** The modules of `text` (exactly the share URL: no tracking parameters). */
export function qrMatrix(text: string): boolean[][] {
  const q = qrcode(0, 'H');
  q.addData(text, 'Byte'); q.make();
  const n = q.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => q.isDark(r, c)));
}

const lum = (hex: string) => {
  const v = parseInt(hex.slice(1), 16);
  return [16, 8, 0].reduce((a, s, i) => { const c = ((v >> s) & 255) / 255; return a + (c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4) * [.2126, .7152, .0722][i]!; }, 0);
};
export const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p) as [number, number]; return (x + .05) / (y + .05); };
const HEX = /^#[0-9a-f]{6}$/i;
/** The theme's ink on its light paper; black on white when that is under 4.5:1 or inverted (phones misread light-on-dark codes). */
export const qrColors = (p: Pick<Palette, 'ink' | 'cream'>): QrColors =>
  HEX.test(p.ink) && HEX.test(p.cream) && lum(p.ink) < lum(p.cream) && contrast(p.ink, p.cream) >= 4.5 ? { fg: p.ink, bg: p.cream } : { fg: '#000000', bg: '#ffffff' };

/** The centre square cleared for the badge, in modules: odd, ~22 % of the side (~5 % of the area, far under level H's 30 %). */
export const badgeBox = (n: number) => { const s = Math.round(n * .22) | 1; return { o: (n - s) / 2, s }; };
/** First letters of the first and last words of the title (site.brand is never read: SITE_BRAND rule). */
export const monogram = (title: string) => { const w = title.trim().split(/\s+/).filter(Boolean); return (w.length > 1 ? [w[0]!, w.at(-1)!] : w).map(x => [...x][0]!.toLocaleUpperCase('vi')).join('') || '♥'; };
export const slug = (title: string) => title.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'sach';

const FONT = '"Be Vietnam Pro", system-ui, sans-serif';
// an open book in a 24-unit box: two pages and the spine (SVG path; drawn by hand on canvas below)
const BOOK = 'M3 6Q7.5 4 12 6.5Q16.5 4 21 6V19Q16.5 17 12 19.5Q7.5 17 3 19ZM12 6.5V19.5';
function bookPath(c: Ctx2D) {
  c.beginPath(); c.moveTo(3, 6); c.quadraticCurveTo(7.5, 4, 12, 6.5); c.quadraticCurveTo(16.5, 4, 21, 6); c.lineTo(21, 19);
  c.quadraticCurveTo(16.5, 17, 12, 19.5); c.quadraticCurveTo(7.5, 17, 3, 19); c.closePath(); c.moveTo(12, 6.5); c.lineTo(12, 19.5);
}

/** The code with its quiet zone in the square (x, y, size); module edges snap to whole pixels. */
export function drawQr(c: Ctx2D, m: boolean[][], x: number, y: number, size: number, col: QrColors, badge: Badge, title: string) {
  const n = m.length, k = size / (n + 2 * QUIET), e = (i: number) => Math.round((i + QUIET) * k);
  c.fillStyle = col.bg; c.fillRect(x, y, size, size);
  c.fillStyle = col.fg;
  m.forEach((row, r) => row.forEach((on, q) => { if (on) c.fillRect(x + e(q), y + e(r), e(q + 1) - e(q), e(r + 1) - e(r)); }));
  if (badge === 'none') return;
  const b = badgeBox(n), bx = x + e(b.o), by = y + e(b.o), bs = e(b.o + b.s) - e(b.o), pad = bs * .1, inner = bs - 2 * pad;
  c.fillStyle = col.bg; c.fillRect(bx, by, bs, bs); // the covered modules read as light, which level H corrects
  c.fillStyle = col.fg; c.beginPath(); c.roundRect(bx + pad, by + pad, inner, inner, inner * .22); c.fill();
  c.save();
  if (badge === 'monogram') {
    const t = monogram(title);
    c.fillStyle = col.bg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${inner * (t.length > 1 ? .42 : .56)}px ${FONT}`;
    c.fillText(t, bx + bs / 2, by + bs / 2 + inner * .03);
  } else {
    c.translate(bx + pad + inner * .18, by + pad + inner * .16); c.scale(inner * .64 / 24, inner * .64 / 24);
    c.strokeStyle = col.bg; c.lineWidth = 1.8; c.lineJoin = 'round'; c.lineCap = 'round'; bookPath(c); c.stroke();
  }
  c.restore();
}

const esc = (s: string) => s.replace(/[&<>"]/g, ch => `&#${ch.charCodeAt(0)};`);
export function qrSvg(m: boolean[][], col: QrColors, badge: Badge, title: string) {
  const n = m.length, w = n + 2 * QUIET, b = badgeBox(n), hide = (r: number, q: number) => badge !== 'none' && r >= b.o && r < b.o + b.s && q >= b.o && q < b.o + b.s;
  let d = '';
  m.forEach((row, r) => row.forEach((on, q) => { if (on && !hide(r, q)) d += `M${q + QUIET} ${r + QUIET}h1v1h-1z`; }));
  const pad = b.s * .1, inner = b.s - 2 * pad, ix = b.o + QUIET + pad, t = monogram(title);
  const centre = badge === 'none' ? '' : `<rect x="${ix}" y="${ix}" width="${inner}" height="${inner}" rx="${inner * .22}" fill="${col.fg}"/>` + (badge === 'monogram'
    ? `<text x="${w / 2}" y="${w / 2 + inner * .03}" text-anchor="middle" dominant-baseline="central" font-family='${FONT}' font-weight="800" font-size="${inner * (t.length > 1 ? .42 : .56)}" fill="${col.bg}">${esc(t)}</text>`
    : `<path d="${BOOK}" transform="translate(${ix + inner * .18} ${ix + inner * .16}) scale(${inner * .64 / 24})" fill="none" stroke="${col.bg}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${w}" width="1024" height="1024" shape-rendering="crispEdges"><rect width="${w}" height="${w}" fill="${col.bg}"/><path d="${d}" fill="${col.fg}"/>${centre}</svg>`;
}

/** Words to lines of at most `max` px (a single over-long word stays whole). */
function wrap(c: Ctx2D, text: string, max: number) {
  const lines: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const last = lines.at(-1);
    if (last !== undefined && c.measureText(`${last} ${word}`).width <= max) lines[lines.length - 1] = `${last} ${word}`; else lines.push(word);
  }
  return lines;
}

/** The printable "thẻ in": title, the code, "Quét để xem sách", a frame in the theme's colours. */
export function drawCard(c: Ctx2D, m: boolean[][], col: QrColors, p: Pick<Palette, 'red' | 'dots'>, badge: Badge, title: string) {
  const { w, h, qr, qrY } = CARD, accent = HEX.test(p.red) ? p.red : col.fg;
  c.fillStyle = col.bg; c.fillRect(0, 0, w, h);
  c.strokeStyle = accent; c.lineWidth = 10; c.strokeRect(50, 50, w - 100, h - 100);
  c.lineWidth = 3; c.strokeRect(78, 78, w - 156, h - 156);
  [[78, 78], [w - 78, 78], [78, h - 78], [w - 78, h - 78]].forEach(([x, y], i) => { c.fillStyle = p.dots[i % p.dots.length] ?? accent; c.beginPath(); c.arc(x!, y!, 22, 0, Math.PI * 2); c.fill(); });
  c.fillStyle = col.fg; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  let size = 84, lines: string[];
  do { c.font = `800 ${size}px ${FONT}`; lines = wrap(c, title || 'Cuốn sách của tôi', w - 300); size -= 6; } while (lines.length > 3 && size > 40);
  lines = lines.slice(0, 3);
  const lh = size * 1.3, top = qrY - 70 - (lines.length - 1) * lh;
  lines.forEach((l, i) => c.fillText(l, w / 2, top + i * lh));
  drawQr(c, m, (w - qr) / 2, qrY, qr, col, badge, title);
  c.font = `700 60px ${FONT}`; c.fillText('Quét để xem sách', w / 2, qrY + qr + 120);
  c.globalAlpha = .55; c.font = `600 32px ${FONT}`; c.fillText(SITE_BRAND, w / 2, h - 130); c.globalAlpha = 1;
}

/* ---------- browser only ---------- */
const toBlob = (cv: HTMLCanvasElement) => new Promise<Blob>((res, rej) => cv.toBlob(b => (b ? res(b) : rej(new Error('toBlob'))), 'image/png'));
function canvas(w: number, h: number) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return [cv, cv.getContext('2d')!] as const; }
export async function qrPng(m: boolean[][], col: QrColors, badge: Badge, title: string) { const [cv, c] = canvas(1024, 1024); drawQr(c, m, 0, 0, 1024, col, badge, title); return toBlob(cv); }
export async function cardPng(m: boolean[][], col: QrColors, p: Pick<Palette, 'red' | 'dots'>, badge: Badge, title: string) {
  await document.fonts.load(`800 84px ${FONT}`).catch(() => undefined); // the title must not fall back to a system font mid-draw
  const [cv, c] = canvas(CARD.w, CARD.h); drawCard(c, m, col, p, badge, title); return toBlob(cv);
}
export function download(blob: Blob, name: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
