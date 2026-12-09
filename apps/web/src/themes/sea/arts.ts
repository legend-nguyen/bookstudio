// "Tranh động" of the sea theme, drawn at design size 980×596 and animated with t (seconds).
import { seeded } from '@bs/shared';
import type { Ctx2D } from '../../core/canvas';
import type { ArtDef } from '../types';
import { puff, shimmer, vgrad } from './backgrounds';
import { P, SEA } from './palette';

const R = seeded(29);
const STARS = Array.from({ length: 50 }, () => [R(), R() * .5, .6 + R()] as const);
const sea = (c: Ctx2D, w: number, h: number, y: number, top: string, bottom: string) => { c.fillStyle = vgrad(c, y, h, [[0, top], [1, bottom]]); c.fillRect(0, y, w, h - y); };
const wave = (c: Ctx2D, w: number, h: number, y: number, amp: number, k: number, ph: number, fill: string) => {
  c.fillStyle = fill; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 10) c.lineTo(x, y + Math.sin(x * k + ph) * amp + Math.sin(x * k * 2.3 + ph * 1.3) * amp * .3); c.lineTo(w, h); c.fill();
};
const gull = (c: Ctx2D, x: number, y: number, s: number, flap: number) => {
  c.beginPath(); c.moveTo(x - 16 * s, y - flap * s); c.quadraticCurveTo(x - 8 * s, y - 8 * s - flap * s * .5, x, y); c.quadraticCurveTo(x + 8 * s, y - 8 * s - flap * s * .5, x + 16 * s, y - flap * s); c.stroke();
};
const boatShape = (c: Ctx2D, hull: string, sail: string) => {
  c.fillStyle = hull; c.beginPath(); c.moveTo(-70, 0); c.lineTo(70, 0); c.lineTo(50, 30); c.lineTo(-50, 30); c.fill();
  c.fillStyle = '#8a5a2b'; c.fillRect(-3, -130, 6, 130);
  c.fillStyle = sail; c.beginPath(); c.moveTo(-6, -124); c.lineTo(-6, -10); c.lineTo(-80, -10); c.fill();
  c.beginPath(); c.moveTo(6, -110); c.lineTo(6, -10); c.lineTo(58, -10); c.fill();
  c.fillStyle = SEA.sun; c.beginPath(); c.moveTo(3, -130); c.lineTo(30, -122); c.lineTo(3, -114); c.fill();
};

const arts: Record<string, ArtDef> = {
  waves: { label: 'Sóng vỗ', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#8fdaf0'], [1, '#e8f8fb']]); c.fillRect(0, 0, w, h);
    puff(c, ((t * 14) % (w + 200)) - 100, 90, 1); puff(c, ((t * 9 + 500) % (w + 200)) - 100, 150, .7, 'rgba(255,255,255,.8)');
    const layers = [[.42, SEA.deep], [.54, '#1592b5'], [.66, SEA.ocean], [.78, '#62cfe4']] as const;
    layers.forEach(([y, col], i) => {
      const ph = t * (1.1 + i * .35) + i * 1.7;
      wave(c, w, h, h * y, 16 + i * 5, .011 + i * .002, ph, col);
      c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = 4; c.lineCap = 'round'; c.beginPath();
      for (let x = 0; x <= w; x += 10) { const yy = h * y + Math.sin(x * (.011 + i * .002) + ph) * (16 + i * 5) + Math.sin(x * (.011 + i * .002) * 2.3 + ph * 1.3) * (16 + i * 5) * .3; if (x) c.lineTo(x, yy); else c.moveTo(x, yy); }
      c.globalAlpha = .5 + i * .12; c.stroke(); c.globalAlpha = 1;
    });
    c.fillStyle = SEA.sand; c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * .92); c.quadraticCurveTo(w * .5, h * .86 + Math.sin(t) * 6, w, h * .93); c.lineTo(w, h); c.fill();
  } },
  boat: { label: 'Thuyền ra khơi', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h * .6, [[0, '#4fbde9'], [1, '#cdeff8']]); c.fillRect(0, 0, w, h * .6);
    c.fillStyle = '#fff3b0'; c.beginPath(); c.arc(w * .82, h * .2, 44, 0, 7); c.fill();
    puff(c, w * .12, h * .16, .8); puff(c, w * .5, h * .1, .6, 'rgba(255,255,255,.8)');
    sea(c, w, h, h * .6, SEA.ocean, SEA.deep); shimmer(c, w, h * .62, h, 'rgba(255,255,255,.75)', t);
    const x = ((t * 45) % (w + 260)) - 130, y = h * .66 + Math.sin(t * 2.2) * 6;
    c.save(); c.translate(x, y); c.rotate(Math.sin(t * 1.7) * .06); boatShape(c, SEA.coral, '#ffffff'); c.restore();
    wave(c, w, h, h * .72, 8, .02, t * 2, 'rgba(41,182,216,.85)');
    c.strokeStyle = SEA.ink; c.lineWidth = 3; gull(c, w * .3 + Math.sin(t * .5) * 40, h * .22, 1, Math.sin(t * 6) * 6); gull(c, w * .36 + Math.sin(t * .5) * 40, h * .28, .7, Math.sin(t * 6 + 1) * 6);
  } },
  palm: { label: 'Dừa đung đưa', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#5cc6ee'], [.7, '#d8f3fa']]); c.fillRect(0, 0, w, h);
    sea(c, w, h, h * .62, SEA.ocean, '#1592b5'); shimmer(c, w, h * .63, h * .8, 'rgba(255,255,255,.7)', t, 3);
    c.fillStyle = SEA.sand; c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * .8); c.quadraticCurveTo(w * .55, h * .66, w, h * .82); c.lineTo(w, h); c.fill();
    const bx = w * .62, by = h * .78, sway = Math.sin(t * 1.4) * .05, tx = bx - 60 + sway * 300, ty = h * .2;
    c.strokeStyle = '#8a5a2b'; c.lineWidth = 26; c.lineCap = 'round'; c.beginPath(); c.moveTo(bx, by); c.quadraticCurveTo(bx + 40, h * .45, tx, ty); c.stroke();
    c.strokeStyle = 'rgba(60,30,10,.35)'; c.lineWidth = 3; for (let s = .1; s < 1; s += .09) { const x = (1 - s) * (1 - s) * bx + 2 * (1 - s) * s * (bx + 40) + s * s * tx, y = (1 - s) * (1 - s) * by + 2 * (1 - s) * s * h * .45 + s * s * ty; c.beginPath(); c.moveTo(x - 12, y); c.lineTo(x + 12, y + 4); c.stroke(); }
    for (let k = 0; k < 7; k++) {
      const a = -Math.PI + k * Math.PI / 6 + Math.sin(t * 2 + k) * .08 + sway * 2, len = 170 + (k % 2) * 30;
      c.save(); c.translate(tx, ty); c.rotate(a); c.fillStyle = k % 2 ? P.green : '#239a7f';
      c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(len * .5, -40, len, 30); c.quadraticCurveTo(len * .5, 0, 0, 0); c.fill(); c.restore();
    }
    c.fillStyle = '#6b4a2a'; [[-14, 14], [10, 18], [-2, 30]].forEach(([dx, dy]) => { c.beginPath(); c.arc(tx + dx!, ty + dy!, 13, 0, 7); c.fill(); });
  } },
  sunset: { label: 'Hoàng hôn trên biển', draw(c, w, h, t) {
    const sy = h * .5 + Math.sin(t * .4) * 30;
    c.fillStyle = vgrad(c, 0, h * .6, [[0, '#3d3a7a'], [.45, '#ff7a59'], [1, '#ffd27a']]); c.fillRect(0, 0, w, h * .6);
    const glow = c.createRadialGradient(w * .5, sy, 20, w * .5, sy, 300); glow.addColorStop(0, 'rgba(255,240,180,.7)'); glow.addColorStop(1, 'rgba(255,240,180,0)'); c.fillStyle = glow; c.fillRect(0, 0, w, h * .6);
    c.save(); c.beginPath(); c.rect(0, 0, w, h * .6); c.clip(); c.fillStyle = '#fff1b5'; c.beginPath(); c.arc(w * .5, sy, 80, 0, 7); c.fill(); c.restore();
    sea(c, w, h, h * .6, '#d9675a', '#232f63');
    for (let i = 0; i < 18; i++) { const y = h * .62 + i * 12, hw = (90 - i * 3) * (1 - (sy - h * .5) / 120) + 10; c.fillStyle = `rgba(255,225,150,${.75 - i * .035})`; c.fillRect(w * .5 - hw + Math.sin(t * 2.5 + i * .8) * 10, y, hw * 2, 3); }
    c.strokeStyle = '#2a2246'; c.lineWidth = 3; for (let k = 0; k < 3; k++) gull(c, w * (.2 + k * .08) + t * 10 % 200, h * (.22 + k * .05), .8 - k * .15, Math.sin(t * 5 + k) * 5);
  } },
  crab: { label: 'Cua bò ngang', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h * .35, [[0, '#7fd3ec'], [1, '#d4f2f8']]); c.fillRect(0, 0, w, h * .35);
    sea(c, w, h, h * .3, SEA.ocean, '#5fcde2'); wave(c, w, h, h * .4 + Math.sin(t) * 8, 6, .02, t * 1.5, 'rgba(255,255,255,.75)');
    c.fillStyle = SEA.sand; c.beginPath(); c.moveTo(0, h); c.lineTo(0, h * .44); for (let x = 0; x <= w; x += 20) c.lineTo(x, h * .44 + Math.sin(x * .02 + t * 1.5) * 6); c.lineTo(w, h); c.fill();
    const r = seeded(8); for (let i = 0; i < 300; i++) { c.fillStyle = 'rgba(160,110,55,.2)'; c.fillRect(r() * w, h * .5 + r() * h * .5, 3, 3); }
    const x = w * .5 + Math.sin(t * .8) * 240, y = h * .72, step = Math.sin(t * 12);
    c.fillStyle = 'rgba(120,80,40,.25)'; c.beginPath(); c.ellipse(x, y + 52, 110, 16, 0, 0, 7); c.fill();
    c.strokeStyle = '#d9472e'; c.lineWidth = 9; c.lineCap = 'round';
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const lift = (k % 2 ? step : -step) * 8; c.beginPath(); c.moveTo(x + s * 50, y + 6 + k * 10); c.lineTo(x + s * (85 + k * 8), y - 4 + k * 12 + lift); c.lineTo(x + s * (100 + k * 10), y + 44 + lift); c.stroke(); }
    for (const s of [-1, 1]) { const snap = Math.max(0, Math.sin(t * 3 + s)) * .3;
      c.beginPath(); c.moveTo(x + s * 40, y - 20); c.lineTo(x + s * 70, y - 60); c.stroke();
      c.fillStyle = SEA.coral; c.save(); c.translate(x + s * 78, y - 78); c.rotate(s * .3);
      c.beginPath(); c.arc(0, 0, 26, -Math.PI * .1 - snap, Math.PI * 1.1 + snap, true); c.lineTo(0, 0); c.fill(); c.restore(); }
    c.fillStyle = SEA.coral; c.beginPath(); c.ellipse(x, y, 66, 44, 0, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.ellipse(x - 20, y - 18, 22, 10, -.3, 0, 7); c.fill();
    for (const s of [-1, 1]) { c.strokeStyle = '#d9472e'; c.lineWidth = 5; c.beginPath(); c.moveTo(x + s * 16, y - 36); c.lineTo(x + s * 20, y - 62); c.stroke();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(x + s * 20, y - 66, 11, 0, 7); c.fill(); c.fillStyle = SEA.ink; c.beginPath(); c.arc(x + s * 20 + Math.sin(t) * 3, y - 66, 5, 0, 7); c.fill(); }
    c.strokeStyle = SEA.ink; c.lineWidth = 4; c.beginPath(); c.arc(x, y + 4, 16, .2, Math.PI - .2); c.stroke();
  } },
  lighthouse: { label: 'Hải đăng', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h * .65, [[0, '#14294f'], [1, '#3f6aa0']]); c.fillRect(0, 0, w, h * .65);
    STARS.forEach(([x, y, s], i) => { c.globalAlpha = .4 + .6 * Math.abs(Math.sin(t * 1.3 + i)); c.fillStyle = '#fff'; c.fillRect(x * w, y * h, s * 2, s * 2); }); c.globalAlpha = 1;
    sea(c, w, h, h * .65, '#1d4f7a', '#0b2240'); shimmer(c, w, h * .66, h, 'rgba(180,220,255,.5)', t, 9);
    const lx = w * .72, top = h * .2;
    c.fillStyle = '#2b3a4a'; c.beginPath(); c.moveTo(lx - 150, h * .72); c.quadraticCurveTo(lx, h * .58, lx + 170, h * .72); c.lineTo(lx + 170, h); c.lineTo(lx - 150, h); c.fill();
    // beam sweeps around; drawn under the lamp
    // the beam rotates around the tower: seen from the side its length follows cos(angle)
    const k = Math.cos(t * 1.2), ex = lx + k * 680, g = c.createLinearGradient(lx, 0, ex, 0);
    g.addColorStop(0, 'rgba(255,240,170,.8)'); g.addColorStop(1, 'rgba(255,240,170,0)');
    c.fillStyle = g; c.beginPath(); c.moveTo(lx, top - 6); c.lineTo(ex, top - 70); c.lineTo(ex, top + 60); c.closePath(); c.fill();
    const bw = (y: number) => 26 + (y - top) / (h * .65 - top) * 24;
    for (let y = top + 24, i = 0; y < h * .66; y += 34, i++) { c.fillStyle = i % 2 ? SEA.coral : '#ffffff'; const w0 = bw(y), w1 = bw(y + 34); c.beginPath(); c.moveTo(lx - w0, y); c.lineTo(lx + w0, y); c.lineTo(lx + w1, y + 34); c.lineTo(lx - w1, y + 34); c.fill(); }
    c.fillStyle = '#2b3a4a'; c.fillRect(lx - 34, top + 18, 68, 8); c.fillRect(lx - 22, top - 34, 44, 6);
    c.fillStyle = `rgba(255,236,150,${.75 + .25 * Math.abs(k)})`; c.fillRect(lx - 18, top - 28, 36, 46);
    c.fillStyle = SEA.coral; c.beginPath(); c.moveTo(lx - 28, top - 28); c.lineTo(lx, top - 58); c.lineTo(lx + 28, top - 28); c.fill();
  } },
};
export default arts;
