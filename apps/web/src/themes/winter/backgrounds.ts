// Winter page backgrounds ('paper' and 'endpaper' are required by the contract). Drawn at the page size (w×h).
import { seeded } from '@bs/shared';
import type { Ctx2D } from '../../core/canvas';
import type { BackgroundDef } from '../types';
import { fibre } from '../love/backgrounds';
import { blot, vgrad } from '../wedding/backgrounds';
import { WN } from './palette';

/** Cable-knit wool: rows of V stitches with braided cable bands and purl ridges, painted into rect (x0, y0)–(x1, y1). */
export function knit(c: Ctx2D, x0: number, y0: number, x1: number, y1: number, base: string, rnd: () => number, st = 7) {
  c.fillStyle = base; c.fillRect(x0, y0, x1 - x0, y1 - y0);
  const band = st * 4, period = st * 11;
  for (let y = y0 + st * .6; y < y1; y += st * .85) for (let x = x0 + st / 2; x < x1; x += st) {
    const k = (x - x0) % period; if (k > period - band) continue; // the cable band paints its own pattern
    const purl = k < st || (k > period - band - st * 1.5);
    c.fillStyle = purl ? 'rgba(120,100,75,.22)' : `rgba(255,252,244,${.35 + rnd() * .2})`;
    for (const s of [-1, 1]) { c.beginPath(); c.ellipse(x + s * st * .22, y, st * .24, st * .46, s * .55, 0, 7); c.fill(); }
    c.fillStyle = 'rgba(110,90,65,.18)'; c.fillRect(x - .5, y - st * .3, 1, st * .6);
  }
  c.lineCap = 'round';
  for (let bx = x0 + period - band; bx < x1; bx += period) for (let y = y0 - st * 2; y < y1; y += st * 4) for (const [a, b, sh] of [[0, 1, .28], [1, 0, 0]] as const) {
    const xa = bx + st * (.8 + a * 2.4), xb = bx + st * (.8 + b * 2.4);
    c.strokeStyle = `rgba(110,90,65,${.2 + sh})`; c.lineWidth = st * 1.35; c.beginPath(); c.moveTo(xa, y); c.bezierCurveTo(xa, y + st * 2, xb, y + st * 2, xb, y + st * 4); c.stroke();
    c.strokeStyle = 'rgba(255,252,244,.55)'; c.lineWidth = st * .9; c.beginPath(); c.moveTo(xa, y); c.bezierCurveTo(xa, y + st * 2, xb, y + st * 2, xb, y + st * 4); c.stroke();
  }
}
/** Six-armed snowflake (stroke style set by the caller). */
export const flake = (c: Ctx2D, x: number, y: number, r: number, rot = 0) => {
  c.save(); c.translate(x, y); c.rotate(rot); c.beginPath();
  for (let i = 0; i < 6; i++) { c.rotate(Math.PI / 3); c.moveTo(0, 0); c.lineTo(0, -r); c.moveTo(0, -r * .55); c.lineTo(r * .22, -r * .75); c.moveTo(0, -r * .55); c.lineTo(-r * .22, -r * .75); }
  c.stroke(); c.restore();
};
/** Night sky with stars; `t` twinkles them. */
export const stars = (c: Ctx2D, w: number, h: number, n: number, seed: number, t = 0) => {
  const r = seeded(seed);
  for (let i = 0; i < n; i++) { const x = r() * w, y = r() * h, s = .6 + r() * 1.6, ph = r() * 6; c.globalAlpha = .45 + .45 * Math.sin(t * (1 + r()) + ph) ** 2; c.fillStyle = '#FFFFFF'; c.fillRect(x, y, s, s); }
  c.globalAlpha = 1;
};

const backgrounds: Record<string, BackgroundDef> = {
  paper: { label: 'Giấy kem', draw(c, w, h) { fibre(c, w, h, '#F7F1E6', 3); } },
  endpaper: { label: 'Lót bìa len bông tuyết', draw(c, w, h) {
    knit(c, 0, 0, w, h, '#B23A3A', seeded(5), 12); c.fillStyle = 'rgba(80,10,10,.18)'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(247,247,242,.85)'; c.lineWidth = 5; c.lineCap = 'round';
    for (let y = 70, row = 0; y < h + 60; y += 150, row++) for (let x = row % 2 ? 110 : 40; x < w + 60; x += 150) flake(c, x, y, 34);
  } },
  plaid: { label: 'Kẻ ca-rô len', draw(c, w, h) {
    c.fillStyle = WN.berry; c.fillRect(0, 0, w, h);
    for (const [col, step, size, a] of [[WN.pine, 160, 56, .7], [WN.ink, 160, 14, .5], [WN.gold, 80, 4, .7]] as const) {
      c.globalAlpha = a; c.fillStyle = col; for (let k = 40; k < Math.max(w, h) + step; k += step) { c.fillRect(k - size / 2, 0, size, h); c.fillRect(0, k - size / 2, w, size); }
    }
    c.globalAlpha = 1; const r = seeded(13); for (let i = 0; i < 2200; i++) { c.fillStyle = r() < .5 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.06)'; c.fillRect(r() * w, r() * h, 3, 1); } // twill
  } },
  snowNight: { label: 'Đêm tuyết rơi', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#16202E'], [.7, WN.night], [1, '#3A4C66']]); c.fillRect(0, 0, w, h);
    c.fillStyle = '#E9EEF4'; c.beginPath(); c.moveTo(0, h * .86); for (let x = 0; x <= w; x += 20) c.lineTo(x, h * .84 + Math.sin(x * .01) * 14); c.lineTo(w, h); c.lineTo(0, h); c.fill();
    const r = seeded(17);
    for (let i = 0; i < 140; i++) { const x = r() * w, sp = 18 + r() * 30, y = (r() * h + t * sp) % h, s = 1 + r() * 3;
      c.fillStyle = `rgba(255,255,255,${.4 + r() * .5})`; c.beginPath(); c.arc(x + Math.sin(t * .8 + i) * 6, y, s, 0, 7); c.fill(); }
  } },
  kraftWrap: { label: 'Giấy kraft gói quà', draw(c, w, h) {
    fibre(c, w, h, '#C9A97E', 7, 'rgba(90,60,30,.12)'); c.strokeStyle = 'rgba(178,58,58,.55)'; c.lineWidth = 3; c.lineCap = 'round';
    for (let y = 50, row = 0; y < h + 40; y += 90, row++) for (let x = row % 2 ? 90 : 20; x < w + 40; x += 140) { if ((x + y) % 3) flake(c, x, y, 16, .3); else { c.fillStyle = 'rgba(47,93,80,.6)'; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); } }
  } },
  starryWinter: { label: 'Trời sao mùa đông', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#0F1724'], [.6, WN.night], [1, '#2A3D58']]); c.fillRect(0, 0, w, h);
    stars(c, w, h * .8, 220, 23, t); blot(c, w * .78, h * .2, 46, 'rgba(255,248,225,.95)'); blot(c, w * .78, h * .2, 120, 'rgba(255,248,225,.12)');
    c.fillStyle = '#0B1119'; for (let x = -20; x < w + 40; x += 46) { const th = 70 + ((x * 37) % 60); c.beginPath(); c.moveTo(x - 26, h); c.lineTo(x, h - th); c.lineTo(x + 26, h); c.fill(); }
  } },
  velvet: { label: 'Nhung đỏ', draw(c, w, h) {
    c.fillStyle = '#7E2626'; c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 90) { const g = c.createLinearGradient(x, 0, x + 90, 0); g.addColorStop(0, 'rgba(0,0,0,.18)'); g.addColorStop(.5, 'rgba(255,200,190,.10)'); g.addColorStop(1, 'rgba(0,0,0,.18)'); c.fillStyle = g; c.fillRect(x, 0, 90, h); }
    blot(c, w * .3, h * .3, h * .7, 'rgba(255,190,170,.12)');
  } },
};
export default backgrounds;
