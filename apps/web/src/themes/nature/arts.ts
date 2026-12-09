// "Tranh động" of the nature theme, drawn at design size 980×596 and animated with t (seconds).
import { seeded } from '@bs/shared';
import type { Ctx2D } from '../../core/canvas';
import type { ArtDef } from '../types';
import { leaf, pine, ridge, vgrad } from './backgrounds';
import { NAT } from './palette';

const R = seeded(53);
const LEAVES = Array.from({ length: 26 }, () => ({ x: R(), sp: .5 + R(), ph: R() * 6.3, s: 10 + R() * 12, col: [NAT.berry, NAT.sun, '#d9782e', NAT.leaf, '#a5552f'][Math.floor(R() * 5)]! }));
const STARS = Array.from({ length: 60 }, () => [R(), R() * .55, .6 + R() * 1.4] as const);
const bird = (c: Ctx2D, x: number, y: number, s: number, flap: number) => {
  c.beginPath(); c.moveTo(x - 14 * s, y - flap * s); c.quadraticCurveTo(x - 6 * s, y - 6 * s, x, y); c.quadraticCurveTo(x + 6 * s, y - 6 * s, x + 14 * s, y - flap * s); c.stroke();
};
const flame = (c: Ctx2D, x: number, y: number, w: number, h: number, col: string) => {
  c.fillStyle = col; c.beginPath(); c.moveTo(x - w, y); c.quadraticCurveTo(x - w * 1.1, y - h * .5, x, y - h); c.quadraticCurveTo(x + w * 1.1, y - h * .5, x + w, y); c.closePath(); c.fill();
};

const arts: Record<string, ArtDef> = {
  river: { label: 'Dòng sông chảy', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h * .3, [[0, '#cfe8f0'], [1, '#e8f2df']]); c.fillRect(0, 0, w, h * .3);
    ridge(c, w, h * .26, 50, 4, '#9fb8a6', h * .4);
    c.fillStyle = NAT.leaf; c.fillRect(0, h * .3, w, h * .7);
    for (let x = -10; x < w; x += 46) pine(c, x, h * .36, 90 + (x * 7 % 50), NAT.pine, Math.sin(t * 1.2 + x) * 3);
    // river widens towards the viewer
    const bank = (s: number, k: number) => { c.beginPath(); c.moveTo(w * .45 - 40 * s, h * .36); c.bezierCurveTo(w * .3 - 80 * s, h * .55, w * .7 - 200 * s, h * .7, w * .5 - 380 * s, h); c.lineTo(w * .5 + 380 * s * k, h); c.bezierCurveTo(w * .7 + 200 * s * k, h * .7, w * .3 + 80 * s * k, h * .55, w * .45 + 40 * s * k, h * .36); c.closePath(); };
    c.fillStyle = NAT.sand; bank(1.15, 1.15); c.fill();
    c.fillStyle = vgrad(c, h * .36, h, [[0, '#9dd1e6'], [1, NAT.river]]); bank(1, 1); c.fill();
    c.save(); bank(1, 1); c.clip(); c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineCap = 'round';
    for (let i = 0; i < 40; i++) { const k = ((i * .137 + t * .12) % 1), y = h * .36 + k * k * h * .64, x = w * .5 + Math.sin(i * 2.1) * 300 * k; c.lineWidth = 1 + k * 4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 10 + k * 50, y); c.stroke(); }
    const lk = (t * .08) % 1; leaf(c, w * .5 + Math.sin(t) * 40 * lk, h * .36 + lk * lk * h * .64, 8 + lk * 20, t, NAT.berry); c.restore();
    const r = seeded(2); for (let i = 0; i < 9; i++) { const k = .3 + r() * .7, s = i % 2 ? 1 : -1; c.fillStyle = ['#8f8f82', '#b0ad9c', '#76766c'][i % 3]!; c.beginPath(); c.ellipse(w * .5 + s * (60 + 340 * k * k), h * .36 + k * k * h * .64, 10 + 30 * k, 6 + 16 * k, 0, 0, 7); c.fill(); }
  } },
  pines: { label: 'Thông đung đưa', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#d9eef0'], [1, '#f2f0d8']]); c.fillRect(0, 0, w, h);
    ridge(c, w, h * .5, 90, 21, '#b4c7b8', h);
    const r = seeded(31);
    ([[.78, '#6f9a76', .45], [.92, '#4a7a4f', .6], [1.04, NAT.pine, .82]] as const).forEach(([base, col, sz], j) => {
      for (let x = -30; x < w + 40; x += 60 + r() * 50) { const hh = h * sz * (.7 + r() * .4); pine(c, x, h * base, hh, col, Math.sin(t * (1 + j * .3) + x * .01) * hh * .06); }
    });
  } },
  sunrise: { label: 'Bình minh trên núi', draw(c, w, h, t) {
    const k = (Math.sin(t * .35) + 1) / 2, sy = h * (.62 - .3 * k);
    c.fillStyle = vgrad(c, 0, h, [[0, k > .5 ? '#9cc9e0' : '#6d7fb0'], [.55, '#f6b27a'], [1, '#fbe3b0']]); c.fillRect(0, 0, w, h);
    const g = c.createRadialGradient(w * .5, sy, 10, w * .5, sy, 320); g.addColorStop(0, 'rgba(255,236,170,.85)'); g.addColorStop(1, 'rgba(255,236,170,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff2c2'; c.beginPath(); c.arc(w * .5, sy, 60, 0, 7); c.fill();
    ridge(c, w, h * .58, 150, 7, '#9a8fae', h); ridge(c, w, h * .7, 110, 12, '#6f7f8e', h);
    c.fillStyle = 'rgba(255,245,230,.4)'; for (let i = 0; i < 3; i++) c.fillRect(((t * (12 + i * 6)) % (w + 400)) - 400, h * (.72 + i * .05), 400, 14);
    ridge(c, w, h * .82, 70, 15, '#4f6b55', h); ridge(c, w, h * .93, 40, 18, NAT.pine, h);
  } },
  leaves: { label: 'Lá rơi', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#f4ead0'], [1, '#e5d3a6']]); c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(107,74,43,.9)'; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(w * .25, 40, w * .45, 20); c.lineTo(w * .45, 34); c.quadraticCurveTo(w * .25, 60, 0, 22); c.fill();
    for (let i = 0; i < 6; i++) leaf(c, w * (.05 + i * .07), 38 + Math.sin(i) * 10, 18, .4 + i * .3, i % 2 ? NAT.leaf : '#d9782e');
    LEAVES.forEach(l => {
      const k = ((t * l.sp * .12 + l.ph) % 1), y = -30 + k * (h + 60), x = l.x * w + Math.sin(t * l.sp + l.ph) * 50;
      c.save(); c.translate(x, y); c.scale(Math.cos(t * l.sp * 2 + l.ph), 1); leaf(c, 0, 0, l.s, t * l.sp + l.ph, l.col); c.restore();
    });
    c.fillStyle = 'rgba(107,74,43,.18)'; c.fillRect(0, h - 26, w, 26);
  } },
  campfire: { label: 'Lửa trại', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#0e1626'], [.75, '#1f2f3a'], [1, '#2a2a1e']]); c.fillRect(0, 0, w, h);
    STARS.forEach(([x, y, s], i) => { c.globalAlpha = .3 + .7 * Math.abs(Math.sin(t + i)); c.fillStyle = '#fff8e0'; c.fillRect(x * w, y * h, s, s); }); c.globalAlpha = 1;
    const r = seeded(5); for (let x = -10; x < w + 30; x += 30 + r() * 30) pine(c, x, h * .8, h * (.25 + r() * .2), '#0a120e');
    const cx = w * .5, cy = h * .84, f = (a: number) => .85 + .15 * Math.sin(t * 9 + a) * Math.sin(t * 5.3 + a * 2);
    const glow = c.createRadialGradient(cx, cy - 40, 10, cx, cy - 40, 330); glow.addColorStop(0, `rgba(255,170,70,${.45 * f(0)})`); glow.addColorStop(1, 'rgba(255,170,70,0)'); c.fillStyle = glow; c.fillRect(0, 0, w, h);
    c.fillStyle = '#3a3a34'; for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI; c.beginPath(); c.ellipse(cx + Math.cos(a) * 110, cy + 18 - Math.sin(a) * 8, 22, 12, 0, 0, 7); c.fill(); }
    c.strokeStyle = NAT.bark; c.lineWidth = 22; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx - 90, cy + 14); c.lineTo(cx + 70, cy - 10); c.moveTo(cx + 90, cy + 14); c.lineTo(cx - 70, cy - 10); c.stroke();
    flame(c, cx, cy, 70, 200 * f(1), '#e5552b'); flame(c, cx - 20, cy, 48, 150 * f(2), '#f08a2a'); flame(c, cx + 18, cy, 44, 160 * f(3), '#f6b33c'); flame(c, cx, cy, 26, 90 * f(4), '#ffe9a0');
    for (let i = 0; i < 18; i++) { const k = ((t * .5 + i * .057) % 1); c.fillStyle = `rgba(255,${180 + i * 3},90,${1 - k})`; c.fillRect(cx + Math.sin(t * 2 + i * 7) * 60 * k, cy - 80 - k * 330, 3, 3); }
  } },
  birds: { label: 'Đàn chim bay', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#a7d4ec'], [1, '#eef4e0']]); c.fillRect(0, 0, w, h);
    c.fillStyle = 'rgba(255,255,255,.85)'; [[.2, .2, 1], [.65, .14, .8]].forEach(([x, y, s], i) => { const cx = ((x! * w + t * (10 + i * 6)) % (w + 240)) - 120; [[0, 0, 30], [30, -10, 38], [64, 0, 28]].forEach(([dx, dy, r]) => { c.beginPath(); c.arc(cx + dx! * s!, y! * h + dy! * s!, r! * s!, 0, 7); c.fill(); }); });
    ridge(c, w, h * .7, 90, 27, '#8fab98', h); ridge(c, w, h * .84, 60, 29, NAT.moss, h);
    c.strokeStyle = NAT.ink; c.lineWidth = 3; c.lineCap = 'round';
    for (let i = 0; i < 9; i++) { const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1, lead = ((t * 60) % (w + 300)) - 150;
      bird(c, lead - row * 34, h * .32 + side * row * 22 + Math.sin(t * 1.5) * 10, 1.1 - row * .08, Math.sin(t * 7 + i) * 7); }
  } },
};
export default arts;
