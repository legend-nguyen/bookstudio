// Sea page backgrounds ('paper' and 'endpaper' are required by the contract). Drawn at the page size (w×h).
import { seeded } from '@bs/shared';
import type { Ctx2D } from '../../core/canvas';
import type { BackgroundDef } from '../types';
import { P, SEA } from './palette';

const PUFF = [[0, 0, 34], [32, -12, 42], [70, 0, 32], [36, 10, 36]] as const;
/** A small cloud (same silhouette as playroom's). */
export const puff = (c: Ctx2D, x: number, y: number, s: number, col = '#fff') => { c.fillStyle = col; PUFF.forEach(([dx, dy, r]) => { c.beginPath(); c.arc(x + dx * s, y + dy * s, r * s, 0, 7); c.fill(); }); };
export const vgrad = (c: Ctx2D, y0: number, y1: number, stops: [number, string][]) => { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; };
/** Horizontal shimmer dashes on water between y0 and y1. */
export const shimmer = (c: Ctx2D, w: number, y0: number, y1: number, col: string, t = 0, seed = 7) => {
  const r = seeded(seed); c.fillStyle = col;
  for (let i = 0; i < 60; i++) { const y = y0 + r() * (y1 - y0), k = (y - y0) / (y1 - y0), len = 14 + r() * 50 * (.4 + k); c.globalAlpha = .25 + .35 * Math.abs(Math.sin(t * 1.5 + i)); c.fillRect(((r() * w + t * 12 * (1 + k)) % (w + 60)) - 30, y, len, 2 + k * 2); }
  c.globalAlpha = 1;
};

const backgrounds: Record<string, BackgroundDef> = {
  paper: { label: 'Bưu thiếp bạc nắng', draw(c, w, h) {
    c.fillStyle = '#fbf3e2'; c.fillRect(0, 0, w, h);
    const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .3, w / 2, h / 2, Math.hypot(w, h) * .6);
    v.addColorStop(0, 'rgba(230,190,120,0)'); v.addColorStop(1, 'rgba(230,190,120,.22)'); c.fillStyle = v; c.fillRect(0, 0, w, h);
    const r = seeded(31); c.fillStyle = 'rgba(15,111,143,.05)'; for (let i = 0; i < 600; i++) c.fillRect(r() * w, r() * h, 2, 2);
    c.strokeStyle = 'rgba(160,120,60,.05)'; c.lineWidth = 1; for (let i = 0; i < 40; i++) { const y = r() * h; c.beginPath(); c.moveTo(0, y); c.lineTo(w, y + r() * 6 - 3); c.stroke(); } } },
  endpaper: { label: 'Giấy lót sóng', draw(c, w, h) {
    c.fillStyle = '#bfe9f5'; c.fillRect(0, 0, w, h);
    const R = 34, cols = [SEA.deep, SEA.white, SEA.ocean, SEA.white];
    for (let row = 0, y = 0; y < h + R; row++, y += R / 2) for (let x = (row % 2) * R; x < w + R; x += R * 2)
      cols.forEach((col, k) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, R - k * 8, Math.PI, 0); c.lineTo(x + R - k * 8, y + 1); c.lineTo(x - R + k * 8, y + 1); c.fill(); });
  } },
  sand: { label: 'Bãi cát', draw(c, w, h) {
    c.fillStyle = SEA.sand; c.fillRect(0, 0, w, h);
    const r = seeded(12);
    for (let i = 0; i < 2500; i++) { c.fillStyle = `hsla(${34 + r() * 10},55%,${62 + r() * 28}%,.5)`; c.fillRect(r() * w, r() * h, 2, 2); }
    for (let y = 20; y < h; y += 26 + r() * 12) { const f = .006 + r() * .006, ph = r() * 6;
      c.strokeStyle = 'rgba(160,110,55,.14)'; c.lineWidth = 3; c.beginPath(); for (let x = 0; x <= w; x += 12) c.lineTo(x, y + Math.sin(x * f + ph) * 6); c.stroke();
      c.strokeStyle = 'rgba(255,250,235,.3)'; c.lineWidth = 2; c.beginPath(); for (let x = 0; x <= w; x += 12) c.lineTo(x, y + 4 + Math.sin(x * f + ph) * 6); c.stroke(); }
    for (let i = 0; i < 18; i++) { c.save(); c.translate(r() * w, r() * h); c.rotate(r() * 6); c.fillStyle = ['#fff5ec', '#ffd9cc', '#f7e9d0'][i % 3]!; c.beginPath(); c.moveTo(0, 6); c.arc(0, 0, 10, Math.PI * 1.1, Math.PI * 1.9); c.closePath(); c.fill(); c.restore(); }
  } },
  horizon: { label: 'Đường chân trời', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h * .6, [[0, '#4fbde9'], [1, '#c9eef8']]); c.fillRect(0, 0, w, h * .6);
    c.fillStyle = '#fff3b0'; c.beginPath(); c.arc(w * .78, h * .24, 46, 0, 7); c.fill();
    puff(c, w * .1, h * .2, .9); puff(c, w * .44, h * .12, .7, 'rgba(255,255,255,.85)');
    c.fillStyle = vgrad(c, h * .6, h, [[0, SEA.ocean], [1, SEA.deep]]); c.fillRect(0, h * .6, w, h * .4);
    shimmer(c, w, h * .62, h, 'rgba(255,255,255,.8)', t);
  } },
  sunset: { label: 'Hoàng hôn', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h * .62, [[0, '#5b4b9a'], [.5, '#ff8a6b'], [1, '#ffd27a']]); c.fillRect(0, 0, w, h * .62);
    c.fillStyle = '#fff0b0'; c.beginPath(); c.arc(w * .5, h * .62, 90, Math.PI, 0); c.fill();
    c.fillStyle = vgrad(c, h * .62, h, [[0, '#e0745e'], [1, '#2c3f78']]); c.fillRect(0, h * .62, w, h * .38);
    const r = seeded(5); c.fillStyle = 'rgba(255,230,160,.7)';
    for (let i = 0; i < 16; i++) { const y = h * .64 + i * 14, hw = 90 - i * 4 + r() * 20; c.fillRect(w * .5 - hw + Math.sin(t * 2 + i) * 6, y, hw * 2, 3); }
  } },
  postcard: { label: 'Mặt sau bưu thiếp', draw(c, w, h) {
    c.fillStyle = '#fdf6e8'; c.fillRect(0, 0, w, h);
    c.strokeStyle = SEA.coral; c.lineWidth = 10; c.setLineDash([26, 14]); c.strokeRect(14, 14, w - 28, h - 28); c.setLineDash([]);
    c.strokeStyle = SEA.ocean; c.lineWidth = 10; c.setLineDash([26, 14]); c.lineDashOffset = 20; c.strokeRect(14, 14, w - 28, h - 28); c.setLineDash([]); c.lineDashOffset = 0;
    c.strokeStyle = 'rgba(18,56,74,.25)'; c.lineWidth = 2; c.beginPath(); c.moveTo(w * .62, 70); c.lineTo(w * .62, h - 70); c.stroke();
    for (let k = 0; k < 4; k++) { const y = h * .5 + k * 46; c.beginPath(); c.moveTo(w * .66, y); c.lineTo(w - 70, y); c.stroke(); }
    // stamp + postmark
    const sx = w - 190, sy = 56; c.fillStyle = '#fff'; c.fillRect(sx - 6, sy - 6, 132, 162);
    c.fillStyle = '#bfe9f5'; c.fillRect(sx, sy, 120, 150); c.fillStyle = SEA.ocean; c.fillRect(sx, sy + 96, 120, 54);
    c.fillStyle = SEA.sun; c.beginPath(); c.arc(sx + 80, sy + 50, 22, 0, 7); c.fill();
    c.fillStyle = '#fdf6e8'; for (let i = 0; i <= 12; i++) { [[sx - 6 + i * 11, sy - 6], [sx - 6 + i * 11, sy + 156]].forEach(([x, y]) => { c.beginPath(); c.arc(x!, y!, 4, 0, 7); c.fill(); }); }
    c.strokeStyle = 'rgba(18,56,74,.45)'; c.lineWidth = 3; c.beginPath(); c.arc(sx - 30, sy + 110, 50, 0, 7); c.stroke(); c.beginPath(); c.arc(sx - 30, sy + 110, 40, 0, 7); c.stroke();
    for (let k = 0; k < 4; k++) { c.beginPath(); for (let x = 0; x < 150; x += 6) c.lineTo(sx + 20 + x, sy + 92 + k * 14 + Math.sin(x * .08) * 4); c.stroke(); }
  } },
  route: { label: 'Bản đồ hành trình', draw(c, w, h) {
    c.fillStyle = '#d6f1f7'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(15,111,143,.12)'; c.lineWidth = 1; for (let x = 0; x < w; x += 64) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y < h; y += 64) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    const islands = [[.16, .3, 110, 70], [.55, .72, 150, 80], [.86, .26, 90, 60], [.38, .14, 60, 36]] as const;
    islands.forEach(([x, y, rx, ry], i) => { const cx = x * w, cy = y * h, r = seeded(40 + i);
      for (const [pad, col] of [[16, 'rgba(255,255,255,.6)'], [0, SEA.sand]] as const) { c.fillStyle = col; c.beginPath();
        for (let k = 0; k <= 18; k++) { const a = k / 18 * Math.PI * 2, j = k % 18 ? .85 + r() * .3 : 1; c.lineTo(cx + Math.cos(a) * (rx + pad) * j, cy + Math.sin(a) * (ry + pad) * j); } c.fill(); }
      c.fillStyle = P.green; c.beginPath(); c.ellipse(cx - rx * .2, cy - ry * .1, rx * .35, ry * .3, 0, 0, 7); c.fill(); });
    const pts = islands.map(([x, y]) => [x * w, y * h] as const);
    c.strokeStyle = SEA.coral; c.lineWidth = 5; c.lineCap = 'round'; c.setLineDash([2, 14]);
    c.beginPath(); c.moveTo(pts[0]![0], pts[0]![1]); c.bezierCurveTo(w * .3, h * .7, w * .4, h * .85, pts[1]![0], pts[1]![1]); c.bezierCurveTo(w * .75, h * .6, w * .7, h * .3, pts[2]![0], pts[2]![1]); c.stroke(); c.setLineDash([]);
    pts.slice(0, 3).forEach(([x, y]) => { c.fillStyle = SEA.coral; c.beginPath(); c.arc(x, y - 22, 13, Math.PI * .8, Math.PI * .2); c.lineTo(x, y); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y - 22, 5, 0, 7); c.fill(); });
  } },
};
export default backgrounds;
