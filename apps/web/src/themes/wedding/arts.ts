// "Tranh động" of the wedding theme, drawn at design size 980×596 and animated with t (seconds).
import { seeded } from '@bs/shared';
import { rrect, type Ctx2D } from '../../core/canvas';
import type { ArtDef } from '../types';
import { blot, petal, sprig, vgrad } from './backgrounds';
import { W } from './palette';

const R = seeded(53);
const BLOOMS = Array.from({ length: 70 }, () => [R(), R(), R(), R()] as const);
const FALL = Array.from({ length: 46 }, () => [R(), R(), R(), R()] as const);
const BUBBLES = Array.from({ length: 60 }, () => [R(), R(), R()] as const);
const duskSky = (c: Ctx2D, w: number, h: number) => { c.fillStyle = vgrad(c, 0, h, [[0, '#B8A9C9'], [.55, '#F2C4B8'], [1, '#FBE3D2']]); c.fillRect(0, 0, w, h); };
const bloom = (c: Ctx2D, x: number, y: number, r: number, col: string) => {
  c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
  c.strokeStyle = 'rgba(160,80,100,.25)'; c.lineWidth = Math.max(1, r * .1);
  for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(x + r * .08 * k, y - r * .05 * k, r * (.75 - k * .22), k, k + 4.2); c.stroke(); }
};
/** Flame + warm halo; f = flicker (0..1). */
const flame = (c: Ctx2D, x: number, y: number, s: number, f: number) => {
  blot(c, x, y - s, s * 4, 'rgba(255,200,120,.55)', .6 + f * .4);
  c.fillStyle = '#FFD27A'; c.beginPath(); c.moveTo(x, y - s * (2.2 + f * .4)); c.quadraticCurveTo(x + s * .8, y - s * .6, x, y); c.quadraticCurveTo(x - s * .8, y - s * .6, x, y - s * (2.2 + f * .4)); c.fill();
  c.fillStyle = '#FFF6DE'; c.beginPath(); c.ellipse(x, y - s * .55, s * .25, s * .5, 0, 0, 7); c.fill();
};
const ring = (c: Ctx2D, x: number, y: number, r: number, tilt: number, col: string, from = 0, to = Math.PI * 2) => {
  c.strokeStyle = col; c.lineWidth = r * .16; c.beginPath(); c.ellipse(x, y, r, r * tilt, 0, from, to); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = r * .04; c.beginPath(); c.ellipse(x, y - r * .03, r * .97, r * tilt * .97, 0, from, to); c.stroke();
};
const sparkle = (c: Ctx2D, x: number, y: number, s: number, a: number) => {
  c.globalAlpha = Math.max(0, a); c.fillStyle = '#ffffff'; c.beginPath();
  c.moveTo(x, y - s); c.quadraticCurveTo(x, y, x + s, y); c.quadraticCurveTo(x, y, x, y + s); c.quadraticCurveTo(x, y, x - s, y); c.quadraticCurveTo(x, y, x, y - s); c.fill(); c.globalAlpha = 1;
};
const heart = (c: Ctx2D, x: number, y: number, s: number) => { c.beginPath(); c.moveTo(x, y + s * .9); c.bezierCurveTo(x - s * 1.4, y, x - s * .8, y - s * 1.1, x, y - s * .35); c.bezierCurveTo(x + s * .8, y - s * 1.1, x + s * 1.4, y, x, y + s * .9); c.fill(); };
const leaf = (c: Ctx2D, x: number, y: number, L: number, a: number, col: string) => {
  c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(L * .5, -L * .28, L, 0); c.quadraticCurveTo(L * .5, L * .28, 0, 0); c.fill();
  c.strokeStyle = 'rgba(0,0,0,.25)'; c.lineWidth = 2; for (let k = 1; k < 8; k++) { c.beginPath(); c.moveTo(L * k / 8, 0); c.lineTo(L * k / 8 + L * .06, -L * .14 * Math.sin(k / 8 * Math.PI)); c.stroke(); }
  c.restore();
};

const arts: Record<string, ArtDef> = {
  floralCloud: { label: 'Mây hoa pha lê', draw(c, w, h, t) {
    duskSky(c, w, h);
    for (let i = 0; i < 9; i++) leaf(c, (i / 8) * w, h * .95, 260 + (i % 3) * 60, -Math.PI / 2 + (i - 4) * .22 + Math.sin(t * .6 + i) * .03, 'rgba(47,74,58,.55)');
    // crystal strands swaying under the cloud
    for (let i = 0; i < 46; i++) {
      const x0 = w * .12 + i * (w * .76 / 45), L = h * (.32 + .18 * Math.sin(i * 1.7) ** 2), sw = Math.sin(t * 1.3 + i * .35) * 10;
      c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x0, h * .3); c.quadraticCurveTo(x0 + sw * .3, h * .3 + L * .5, x0 + sw, h * .3 + L); c.stroke();
      for (let k = 1; k <= 7; k++) { const f = k / 7, bx = x0 + sw * f * f, by = h * .3 + L * f; c.fillStyle = '#ffffff'; c.beginPath(); c.arc(bx, by, 2.4, 0, 7); c.fill();
        if ((i * 7 + k) % 11 === Math.floor(t * 3) % 11) sparkle(c, bx, by, 10, .9); }
    }
    BLOOMS.forEach(([a, b, s, k], i) => { const x = w * (.08 + a * .84), y = h * (.12 + b * .2) + Math.sin(t * .8 + i) * 2;
      bloom(c, x, y, 16 + s * 22, [W.blush, W.ivory, '#ffffff', '#F7DCE2'][Math.floor(k * 4)]!); });
    for (let i = 0; i < 14; i++) sprig(c, w * (.1 + i * .06), h * .3, 40, Math.PI + Math.sin(i) * .4);
  } },
  candleAisle: { label: 'Lối đi nến', draw(c, w, h, t) {
    duskSky(c, w, h);
    c.fillStyle = '#7E9A6E'; c.fillRect(0, h * .42, w, h * .58);
    const vx = w / 2, vy = h * .38;
    c.fillStyle = '#FBF7F1'; c.beginPath(); c.moveTo(vx - 8, vy + 10); c.lineTo(vx + 8, vy + 10); c.lineTo(w * .72, h); c.lineTo(w * .28, h); c.fill();
    c.fillStyle = '#F7F2EA'; c.fillRect(vx - 90, vy - 6, 180, 22); // stage at the far end
    for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { // candles and roses, nearer = bigger
      const k = Math.pow(.72, 6 - i), x = vx + s * (30 + k * w * .32), y = vy + 14 + k * h * .55, H = (40 + (i % 2) * 30) * k + 8;
      blot(c, x + s * 20 * k, y + 4, 40 * k, 'rgba(242,196,206,.9)'); bloom(c, x + s * 24 * k, y, 14 * k + 3, W.blush); bloom(c, x + s * 40 * k, y + 6 * k, 11 * k + 2, W.ivory);
      c.fillStyle = 'rgba(234,242,245,.45)'; c.fillRect(x - 10 * k - 2, y - H, 20 * k + 4, H); c.fillStyle = W.ivory; c.fillRect(x - 6 * k - 1, y - H * .45, 12 * k + 2, H * .45);
      flame(c, x, y - H * .45, 4 * k + 1.5, (Math.sin(t * 9 + i * 2 + s) + 1) / 2);
    }
    FALL.slice(0, 18).forEach(([a, b, s], i) => { c.save(); c.translate(w * a, ((b * h + t * 30 * (.5 + s)) % h)); c.rotate(t + i); c.fillStyle = i % 2 ? W.blush : '#ffffff'; petal(c, 5 + s * 4); c.restore(); });
  } },
  spiralRibbons: { label: 'Bậc xoắn', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#F7EFEA'], [1, '#EADCD4']]); c.fillRect(0, 0, w, h);
    for (const [cx, sc] of [[w * .28, 1], [w * .72, .85]] as const) {
      const steps = 14;
      for (let i = steps - 1; i >= 0; i--) {
        const a = i * .5 + t * .5 * (cx < w / 2 ? 1 : -1), y = h * .88 - i * h * .055 * sc, rx = 90 * sc, dx = Math.cos(a) * 40 * sc, front = Math.sin(a);
        c.save(); c.translate(cx + dx, y); c.scale(1, .38);
        c.fillStyle = `rgb(${236 + front * 14},${232 + front * 14},${228 + front * 14})`; c.shadowColor = 'rgba(80,60,60,.18)'; c.shadowBlur = 10; c.shadowOffsetY = 8;
        rrect(c, -rx, -28, rx * 2, 56, 26); c.fill(); c.restore();
      }
      c.shadowColor = 'transparent';
    }
    blot(c, w * .5, h * .15, 260, 'rgba(255,236,214,.7)');
  } },
  champagne: { label: 'Tháp ly sủi bọt', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#2E2A2C'], [1, '#4A3F3A']]); c.fillRect(0, 0, w, h);
    blot(c, w / 2, h * .45, 380, 'rgba(201,164,92,.35)');
    const gw = 86, gh = 46, tiers = 4, base = h * .86;
    for (let k = 0; k < tiers; k++) {
      const n = tiers - k, y = base - k * (gh + 40);
      for (let i = 0; i < n; i++) {
        const x = w / 2 + (i - (n - 1) / 2) * (gw + 8);
        c.strokeStyle = 'rgba(234,242,245,.85)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 34); c.moveTo(x - 20, y); c.lineTo(x + 20, y); c.stroke();
        c.fillStyle = 'rgba(243,213,138,.85)'; c.beginPath(); c.moveTo(x - gw / 2 + 6, y - 34 - gh * .7); c.quadraticCurveTo(x, y - 30, x + gw / 2 - 6, y - 34 - gh * .7); c.closePath(); c.fill();
        c.strokeStyle = 'rgba(234,242,245,.9)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x - gw / 2, y - 34 - gh); c.quadraticCurveTo(x, y - 24, x + gw / 2, y - 34 - gh); c.stroke();
      }
    }
    BUBBLES.forEach(([a, b, s], i) => { const k = (t * (.15 + s * .2) + b) % 1, x = w * (.3 + a * .4) + Math.sin(t * 3 + i) * 4, y = base - k * (base - h * .12);
      c.strokeStyle = `rgba(255,240,200,${.8 * (1 - k)})`; c.lineWidth = 1.5; c.beginPath(); c.arc(x, y, 2 + s * 4, 0, 7); c.stroke(); });
  } },
  rings: { label: 'Đôi nhẫn', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#F7E4E6'], [1, '#EBD2D2']]); c.fillRect(0, 0, w, h);
    blot(c, w / 2, h / 2, 300, 'rgba(255,255,255,.8)');
    c.fillStyle = 'rgba(120,80,80,.12)'; c.beginPath(); c.ellipse(w / 2, h * .78, 230, 26, 0, 0, 7); c.fill();
    const x1 = w * .43, x2 = w * .57, y = h * .5, r = 120;
    ring(c, x1, y, r, .92, '#D8B46A', Math.PI * .5, Math.PI * 2.2); ring(c, x2, y, r, .92, '#C9A45C'); ring(c, x1, y, r, .92, '#D8B46A', Math.PI * .2, Math.PI * .5);
    c.fillStyle = '#F3FAFF'; c.beginPath(); c.moveTo(x2 - 18, y - r * .92 - 6); c.lineTo(x2 + 18, y - r * .92 - 6); c.lineTo(x2 + 26, y - r * .92 - 22); c.lineTo(x2, y - r * .92 - 40); c.lineTo(x2 - 26, y - r * .92 - 22); c.fill();
    const g = (t * .6) % 2; // glint sweeping along the gold
    if (g < 1) { const a = Math.PI * (1.1 + g * 1.4); sparkle(c, x1 + Math.cos(a) * r, y + Math.sin(a) * r * .92, 22, Math.sin(g * Math.PI)); }
    sparkle(c, x2, y - r * .92 - 30, 16 + 8 * Math.sin(t * 4), .9);
  } },
  petalsFall: { label: 'Cánh hoa rơi', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#FDF3F2'], [1, '#F6E2E2']]); c.fillRect(0, 0, w, h);
    FALL.forEach(([a, b, s, k], i) => {
      const y = ((b * (h + 60) + t * (25 + s * 35)) % (h + 60)) - 30, x = a * w + Math.sin(t * (.8 + s) + i) * 30;
      c.save(); c.translate(x, y); c.rotate(t * (.5 + k) + i); c.scale(1, Math.abs(Math.cos(t * (1 + s) + i)) * .7 + .3);
      c.fillStyle = [W.blush, W.rose, '#FFFFFF', '#F7DCE2'][i % 4]!; c.globalAlpha = .85; petal(c, 10 + s * 10); c.restore();
    });
    c.globalAlpha = 1;
  } },
  envelope: { label: 'Phong thư trái tim', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#F7E9E4'], [1, '#EFD9D2']]); c.fillRect(0, 0, w, h);
    const k = (t % 6) / 6, open = Math.min(1, k * 3), ex = w / 2, ey = h * .62, ew = 300, eh = 190;
    c.fillStyle = 'rgba(120,80,80,.14)'; c.beginPath(); c.ellipse(ex, ey + eh / 2 + 18, ew * .55, 16, 0, 0, 7); c.fill();
    c.fillStyle = '#F4E3D7'; c.fillRect(ex - ew / 2, ey - eh / 2, ew, eh);
    const fy = ey - eh / 2 - eh * .55 * open + eh * .55 * (1 - open); // flap tip: down (closed) → up (open)
    if (open > .5) { c.fillStyle = '#EBD3C4'; c.beginPath(); c.moveTo(ex - ew / 2, ey - eh / 2); c.lineTo(ex, fy); c.lineTo(ex + ew / 2, ey - eh / 2); c.fill(); }
    const hk = Math.max(0, (k - .3) / .7); // heart floats up
    c.fillStyle = W.rose; c.globalAlpha = 1 - Math.max(0, hk - .7) / .3; heart(c, ex + Math.sin(hk * 9) * 12, ey - hk * h * .55, 34 + hk * 16); c.globalAlpha = 1;
    c.fillStyle = '#FBF1EA'; c.beginPath(); c.moveTo(ex - ew / 2, ey - eh / 2); c.lineTo(ex, ey + 8); c.lineTo(ex + ew / 2, ey - eh / 2); c.lineTo(ex + ew / 2, ey + eh / 2); c.lineTo(ex - ew / 2, ey + eh / 2); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(160,120,100,.25)'; c.lineWidth = 2; c.beginPath(); c.moveTo(ex - ew / 2, ey + eh / 2); c.lineTo(ex, ey + 8); c.lineTo(ex + ew / 2, ey + eh / 2); c.stroke();
    if (open <= .5) { c.fillStyle = '#EBD3C4'; c.beginPath(); c.moveTo(ex - ew / 2, ey - eh / 2); c.lineTo(ex, fy); c.lineTo(ex + ew / 2, ey - eh / 2); c.fill(); }
    c.fillStyle = W.champagne; c.beginPath(); c.arc(ex, ey + 8, 14, 0, 7); c.fill();
  } },
  gardenDusk: { label: 'Vườn hoàng hôn', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#6F5E86'], [.5, '#E7A99A'], [1, '#F6D6C0']]); c.fillRect(0, 0, w, h);
    for (let i = 0; i < 12; i++) leaf(c, (i / 11) * w + Math.sin(i * 3) * 30, h + 20, 300 + (i % 4) * 50, -Math.PI / 2 + (i - 5.5) * .17 + Math.sin(t * .5 + i) * .03, i % 2 ? '#2F4A3A' : '#264030');
    for (let k = 0; k < 2; k++) {
      const y0 = 70 + k * 80; c.strokeStyle = 'rgba(40,30,30,.6)'; c.lineWidth = 1.5; c.beginPath();
      for (let x = 0; x <= w; x += 8) c.lineTo(x, y0 + Math.sin(x / w * Math.PI) * 50); c.stroke();
      for (let x = 24 + k * 30; x < w; x += 60) { const y = y0 + Math.sin(x / w * Math.PI) * 50 + 6; blot(c, x, y, 22, 'rgba(255,220,160,.7)', .6 + .4 * Math.sin(t * 2.4 + x * .07)); c.fillStyle = '#FFF1D0'; c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); }
    }
  } },
  photoPlaceholder: { label: 'Khung ảnh cưới', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#FBEAEC'], [1, '#F4D5DA']]); c.fillRect(0, 0, w, h);
    const sx = ((t * .25) % 1.6 - .3) * w, g = c.createLinearGradient(sx - 140, 0, sx + 140, h); // subtle shimmer
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(.5, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(217,118,143,.55)'; c.lineWidth = 4; c.setLineDash([14, 10]); rrect(c, 26, 26, w - 52, h - 52, 18); c.stroke(); c.setLineDash([]);
    const cx = w / 2, cy = h * .44; c.fillStyle = W.rose; // camera icon
    rrect(c, cx - 70, cy - 42, 140, 96, 18); c.fill(); rrect(c, cx - 26, cy - 60, 52, 24, 8); c.fill();
    c.fillStyle = '#FBEAEC'; c.beginPath(); c.arc(cx, cy + 6, 30, 0, 7); c.fill(); c.fillStyle = W.rose; c.beginPath(); c.arc(cx, cy + 6, 19, 0, 7); c.fill();
    c.fillStyle = '#FBEAEC'; c.beginPath(); c.arc(cx + 48, cy - 24, 6, 0, 7); c.fill();
    c.fillStyle = W.inkSoft; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '600 34px Inter'; c.fillText('Kéo ảnh cưới vào đây', cx, h * .74); c.textAlign = 'left';
  } },
};
export default arts;
