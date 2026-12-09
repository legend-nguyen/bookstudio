// Nature page backgrounds ('paper' and 'endpaper' are required by the contract). Drawn at the page size (w×h).
import { seeded } from '@bs/shared';
import type { Ctx2D } from '../../core/canvas';
import type { BackgroundDef } from '../types';
import { NAT, P } from './palette';

export const vgrad = (c: Ctx2D, y0: number, y1: number, stops: [number, string][]) => { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; };
/** Pointed leaf with a midrib, centred on (x, y), length 2·s. */
export const leaf = (c: Ctx2D, x: number, y: number, s: number, rot: number, col: string) => {
  c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = col;
  c.beginPath(); c.moveTo(-s, 0); c.quadraticCurveTo(0, -s * .62, s, 0); c.quadraticCurveTo(0, s * .62, -s, 0); c.fill();
  c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = Math.max(1, s * .07); c.beginPath(); c.moveTo(-s * .9, 0); c.lineTo(s * .85, 0); c.stroke(); c.restore();
};
/** Three-tier pine silhouette standing on `base`, `lean` tilts the tip (swaying). */
export const pine = (c: Ctx2D, x: number, base: number, h: number, col: string, lean = 0) => {
  c.fillStyle = col; c.fillRect(x - h * .03, base - h * .16, h * .06, h * .16);
  for (let k = 0; k < 3; k++) {
    const y0 = base - h * (.12 + k * .26), y1 = y0 - h * .42, hw = h * (.26 - k * .06), dx = lean * (k + 1) / 3;
    c.beginPath(); c.moveTo(x - hw + dx * .3, y0); c.lineTo(x + dx, y1); c.lineTo(x + hw + dx * .3, y0); c.closePath(); c.fill();
  }
};
/** Jagged mountain ridge from x = 0 to w around height y, filled down to `bottom`. */
export const ridge = (c: Ctx2D, w: number, y: number, amp: number, seed: number, col: string, bottom: number) => {
  const r = seeded(seed); c.fillStyle = col; c.beginPath(); c.moveTo(0, bottom); c.lineTo(0, y);
  for (let x = 0; x <= w + 60; x += 40 + r() * 60) c.lineTo(x, y - r() * amp);
  c.lineTo(w, bottom); c.closePath(); c.fill();
};

const backgrounds: Record<string, BackgroundDef> = {
  paper: { label: 'Giấy kraft', draw(c, w, h) {
    c.fillStyle = '#d8c3a0'; c.fillRect(0, 0, w, h);
    const r = seeded(41);
    for (let i = 0; i < 900; i++) { c.fillStyle = r() < .5 ? 'rgba(90,60,30,.07)' : 'rgba(255,250,235,.10)'; c.fillRect(r() * w, r() * h, 1 + r() * 3, 1 + r() * 2); }
    c.strokeStyle = 'rgba(107,74,43,.08)'; c.lineWidth = 1;
    for (let i = 0; i < 70; i++) { const x = r() * w, y = r() * h, l = 10 + r() * 40, a = r() * 6.3; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
    const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .35, w / 2, h / 2, Math.hypot(w, h) * .6);
    v.addColorStop(0, 'rgba(80,50,20,0)'); v.addColorStop(1, 'rgba(80,50,20,.16)'); c.fillStyle = v; c.fillRect(0, 0, w, h);
  } },
  endpaper: { label: 'Giấy lót lá', draw(c, w, h) {
    c.fillStyle = NAT.moss; c.fillRect(0, 0, w, h);
    const cols = [NAT.leaf, '#5f8f4e', NAT.sand, '#4f7d45'];
    for (let row = 0, y = 20; y < h + 40; row++, y += 70) for (let x = (row % 2) * 60; x < w + 60; x += 120)
      leaf(c, x, y, 30, (row % 2 ? .7 : -.7) + ((x / 120) % 2 ? .3 : 0), cols[(row + x / 120) % cols.length | 0]!);
  } },
  forest: { label: 'Rừng thông', draw(c, w, h) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#cfe6d0'], [.6, '#a9cfa1'], [1, '#7aa86a']]); c.fillRect(0, 0, w, h);
    const r = seeded(9);
    ([[.55, '#7fa98a', .36], [.7, '#4f7d55', .45], [.86, NAT.moss, .55], [1.02, NAT.pine, .7]] as const).forEach(([base, col, sz]) => {
      for (let x = -20; x < w + 40; x += 30 + r() * 40) pine(c, x, h * base, h * sz * (.7 + r() * .5), col);
    });
  } },
  river: { label: 'Dòng sông', draw(c, w, h, t) {
    c.fillStyle = NAT.leaf; c.fillRect(0, 0, w, h);
    c.fillStyle = NAT.sand; c.beginPath(); c.moveTo(0, h * .28); c.bezierCurveTo(w * .35, h * .12, w * .6, h * .62, w, h * .4); c.lineTo(w, h * .9); c.bezierCurveTo(w * .6, h * 1.08, w * .4, h * .6, 0, h * .78); c.fill();
    c.fillStyle = vgrad(c, h * .3, h * .8, [[0, '#7fc0dc'], [1, NAT.river]]);
    c.beginPath(); c.moveTo(0, h * .34); c.bezierCurveTo(w * .35, h * .18, w * .6, h * .68, w, h * .46); c.lineTo(w, h * .84); c.bezierCurveTo(w * .6, h, w * .4, h * .54, 0, h * .72); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 3; c.lineCap = 'round';
    const r = seeded(14);
    for (let i = 0; i < 26; i++) { const u = r(), x = ((u * w + t * 30) % w), y = h * (.5 + .22 * Math.sin(u * 5)) + (r() - .5) * h * .12; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 18 + r() * 30, y); c.stroke(); }
    for (let i = 0; i < 14; i++) { c.fillStyle = ['#9a9a8c', '#b8b5a4', '#7f7f74'][i % 3]!; c.beginPath(); c.ellipse(r() * w, h * (.3 + r() * .1) + (i % 2) * h * .5, 10 + r() * 14, 7 + r() * 8, 0, 0, 7); c.fill(); }
  } },
  ridge: { label: 'Dãy núi', draw(c, w, h) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#f7d9a8'], [.5, '#f3e7c8'], [1, '#e9efd9']]); c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff1c4'; c.beginPath(); c.arc(w * .72, h * .3, 60, 0, 7); c.fill();
    ridge(c, w, h * .48, 120, 3, '#a9b8b0', h); ridge(c, w, h * .6, 110, 5, '#7d9a86', h); ridge(c, w, h * .74, 90, 8, '#557a5a', h); ridge(c, w, h * .88, 60, 11, NAT.moss, h);
  } },
  night: { label: 'Đêm đầy sao', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#0f1a2e'], [.7, '#22385a'], [1, '#2f4f4a']]); c.fillRect(0, 0, w, h);
    const r = seeded(77);
    for (let i = 0; i < 160; i++) { const x = r() * w, y = r() * h * .75, s = .6 + r() * 1.8; c.globalAlpha = .35 + .65 * Math.abs(Math.sin(t * 1.2 + i)); c.fillStyle = '#fffbe8'; c.fillRect(x, y, s, s); }
    c.globalAlpha = 1; c.fillStyle = '#fff7d6'; c.beginPath(); c.arc(w * .8, h * .2, 34, 0, 7); c.fill();
    c.fillStyle = '#0f1a2e'; c.beginPath(); c.arc(w * .8 + 14, h * .2 - 8, 30, 0, 7); c.fill();
    for (let x = -10; x < w + 30; x += 26 + r() * 30) pine(c, x, h, h * (.22 + r() * .2), '#0b1410');
  } },
  topo: { label: 'Bản đồ địa hình', draw(c, w, h) {
    c.fillStyle = '#efe8d2'; c.fillRect(0, 0, w, h);
    const peaks = [[.25, .35, 1], [.7, .6, 1.2], [.85, .2, .7]] as const;
    c.lineWidth = 1.6;
    peaks.forEach(([px, py, s], j) => {
      const r = seeded(60 + j), wob = Array.from({ length: 6 }, () => r() * 6.3);
      for (let k = 1; k <= 9; k++) {
        c.strokeStyle = k % 4 ? 'rgba(107,74,43,.35)' : 'rgba(107,74,43,.65)'; c.beginPath();
        for (let i = 0; i <= 64; i++) { const a = i / 64 * Math.PI * 2, rr = k * 26 * s * (1 + .18 * Math.sin(a * 3 + wob[0]!) + .1 * Math.sin(a * 5 + wob[1]!)); c.lineTo(px * w + Math.cos(a) * rr * 1.3, py * h + Math.sin(a) * rr); }
        c.closePath(); c.stroke();
      }
      c.fillStyle = NAT.berry; c.beginPath(); c.moveTo(px * w, py * h - 9); c.lineTo(px * w + 8, py * h + 6); c.lineTo(px * w - 8, py * h + 6); c.fill();
    });
    c.strokeStyle = NAT.river; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, h * .85); c.bezierCurveTo(w * .3, h * .7, w * .45, h * 1.0, w, h * .9); c.stroke();
    c.strokeStyle = 'rgba(63,107,58,.12)'; c.lineWidth = 1; for (let x = 0; x < w; x += 80) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y < h; y += 80) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    c.fillStyle = P.ink; c.font = '600 16px "JetBrains Mono"'; c.fillText('N ↑', w - 70, 40);
  } },
};
export default backgrounds;
