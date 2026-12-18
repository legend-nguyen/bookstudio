// "Tranh động" of the winter theme, drawn at design size 980×596 and animated with t (seconds).
import { seeded } from '@bs/shared';
import { rrect, type Ctx2D } from '../../core/canvas';
import type { ArtDef } from '../types';
import { fibre } from '../love/backgrounds';
import { blot, vgrad } from '../wedding/backgrounds';
import { flake, stars } from './backgrounds';
import { HAND, WN } from './palette';

const R = seeded(91);
const SNOW = Array.from({ length: 90 }, () => [R(), R(), R()] as const);
const BULBS = ['#FFD27A', '#FF6B5A', '#7FD0FF', '#B7F28A', '#FFB0E0'];
/** Falling snow over the whole art (x, speed and size from SNOW). */
const snowfall = (c: Ctx2D, w: number, h: number, t: number, n = SNOW.length, a = .9) => {
  c.fillStyle = `rgba(255,255,255,${a})`;
  for (let i = 0; i < n; i++) { const [x, s, z] = SNOW[i]!, y = (z * h + t * (20 + s * 40)) % (h + 20) - 10; c.beginPath(); c.arc(x * w + Math.sin(t * .7 + i) * 10, y, 1.5 + s * 3, 0, 7); c.fill(); }
};
const star5 = (c: Ctx2D, x: number, y: number, r: number) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, k = i % 2 ? r * .45 : r; c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } c.closePath(); };
/** Flat pine: stacked triangles with snow caps. */
const pine = (c: Ctx2D, x: number, base: number, hgt: number, col: string, snow = true) => {
  for (let k = 0; k < 3; k++) { const y = base - hgt * k * .28, wd = hgt * (.42 - k * .1);
    c.fillStyle = col; c.beginPath(); c.moveTo(x - wd, y); c.lineTo(x, y - hgt * .45); c.lineTo(x + wd, y); c.fill();
    if (snow) { c.fillStyle = 'rgba(247,247,242,.9)'; c.beginPath(); c.moveTo(x - wd * .45, y - hgt * .25); c.lineTo(x, y - hgt * .45); c.lineTo(x + wd * .45, y - hgt * .25); c.fill(); } }
};
/** Flame tongue of height h at (x, y) (y = base). */
const tongue = (c: Ctx2D, x: number, y: number, w: number, h: number, col: string) => { c.fillStyle = col; c.beginPath(); c.moveTo(x - w, y); c.bezierCurveTo(x - w, y - h * .5, x - w * .2, y - h * .6, x, y - h); c.bezierCurveTo(x + w * .2, y - h * .6, x + w, y - h * .5, x + w, y); c.fill(); };

const arts: Record<string, ArtDef> = {
  snowWindow: { label: 'Cửa sổ tuyết rơi', draw(c, w, h, t) {
    c.fillStyle = '#E6D7BF'; c.fillRect(0, 0, w, h);
    const x0 = 200, y0 = 50, ww = 580, wh = 440;
    c.save(); rrect(c, x0, y0, ww, wh, 8); c.clip();
    c.fillStyle = vgrad(c, y0, y0 + wh, [[0, '#1E2A3A'], [1, '#41587A']]); c.fillRect(x0, y0, ww, wh);
    c.fillStyle = '#DDE5EE'; c.beginPath(); c.moveTo(x0, y0 + wh * .78); for (let x = x0; x <= x0 + ww; x += 20) c.lineTo(x, y0 + wh * .76 + Math.sin(x * .02) * 10); c.lineTo(x0 + ww, y0 + wh); c.lineTo(x0, y0 + wh); c.fill();
    for (let i = 0; i < 8; i++) pine(c, x0 + 40 + i * 75, y0 + wh * .8 + (i % 2) * 10, 90 + (i * 23) % 50, '#24413A');
    snowfall(c, w, h, t); c.restore();
    c.strokeStyle = '#5E3B22'; c.lineWidth = 22; rrect(c, x0, y0, ww, wh, 8); c.stroke(); c.lineWidth = 12; c.beginPath(); c.moveTo(x0 + ww / 2, y0); c.lineTo(x0 + ww / 2, y0 + wh); c.moveTo(x0, y0 + wh * .45); c.lineTo(x0 + ww, y0 + wh * .45); c.stroke();
    c.fillStyle = '#6A4327'; c.fillRect(x0 - 40, y0 + wh + 6, ww + 80, 26); c.fillStyle = WN.snow; rrect(c, x0 - 10, y0 + wh - 14, ww + 20, 18, 9); c.fill();
  } },
  fireplace: { label: 'Lửa lò sưởi', draw(c, w, h, t) {
    c.fillStyle = '#2A1E18'; c.fillRect(0, 0, w, h); blot(c, w / 2, h * .7, 360, `rgba(255,140,60,${.22 + Math.sin(t * 9) * .03})`);
    c.fillStyle = '#7A6E66'; for (let y = 0; y < h; y += 56) for (let x = (y / 56 % 2) * -50; x < w; x += 100) { rrect(c, x + 3, y + 3, 94, 50, 12); c.fill(); }
    const ox = 290, oy = 170, ow = 400, oh = 340;
    c.fillStyle = '#140D0A'; c.beginPath(); c.moveTo(ox, oy + oh); c.lineTo(ox, oy + 60); c.quadraticCurveTo(ox + ow / 2, oy - 40, ox + ow, oy + 60); c.lineTo(ox + ow, oy + oh); c.fill();
    c.fillStyle = '#6A4327'; c.fillRect(ox - 90, oy - 70, ow + 180, 34);
    const base = oy + oh - 40;
    for (let i = 0; i < 6; i++) { const x = ox + 90 + i * 45, f = 1 + Math.sin(t * 8 + i * 1.7) * .15 + Math.sin(t * 13 + i) * .08; tongue(c, x, base, 34, 170 * f, 'rgba(255,110,40,.85)'); }
    for (let i = 0; i < 4; i++) { const x = ox + 125 + i * 50, f = 1 + Math.sin(t * 10 + i * 2.3) * .18; tongue(c, x, base, 20, 100 * f, 'rgba(255,214,120,.95)'); }
    c.fillStyle = '#5A3A22'; rrect(c, ox + 60, base - 8, 280, 34, 16); c.fill(); rrect(c, ox + 100, base + 14, 220, 30, 14); c.fill();
    for (let i = 0; i < 14; i++) { const k = (t * .5 + i / 14) % 1; c.fillStyle = `rgba(255,170,80,${1 - k})`; c.fillRect(ox + 120 + ((i * 53) % 160) + Math.sin(t * 2 + i) * 14, base - k * 300, 3, 3); }
  } },
  treeLights: { label: 'Đèn cây thông', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#1E2A3A'], [1, '#2E3E54']]); c.fillRect(0, 0, w, h); blot(c, w / 2, h * .55, 320, 'rgba(255,210,140,.12)');
    const cx = w / 2, top = 70, bot = h - 60;
    for (let k = 0; k < 4; k++) { const y0 = top + k * 105, y1 = y0 + 170, hw = 70 + k * 60; c.fillStyle = k % 2 ? '#24483E' : WN.pine; c.beginPath(); c.moveTo(cx, y0); c.lineTo(cx + hw, y1); c.lineTo(cx - hw, y1); c.fill(); }
    c.fillStyle = '#5A3A22'; c.fillRect(cx - 22, bot - 30, 44, 40);
    for (let i = 0; i < 46; i++) { const v = i / 46, y = top + 40 + v * (bot - top - 90), hw = (y - top) * .58, x = cx + Math.sin(i * 1.9) * hw * .85, k = .5 + .5 * Math.sin(t * (1.2 + (i % 5) * .3) + i * 2.1);
      c.globalAlpha = .25 + .75 * k; blot(c, x, y, 16, BULBS[i % 5]!, .45); c.fillStyle = BULBS[i % 5]!; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); }
    c.globalAlpha = 1; blot(c, cx, top - 6, 50 + Math.sin(t * 2) * 6, 'rgba(255,226,160,.5)'); c.fillStyle = WN.gold; star5(c, cx, top - 6, 30); c.fill();
  } },
  snowGlobe: { label: 'Quả cầu tuyết', draw(c, w, h, t) {
    fibre(c, w, h, WN.cream, 31); const cx = w / 2, cy = h * .44, r = 210, swirl = (Math.sin(t * .5) + 1) / 2;
    c.fillStyle = 'rgba(0,0,0,.1)'; c.beginPath(); c.ellipse(cx, h - 50, 230, 26, 0, 0, 7); c.fill();
    c.save(); c.beginPath(); c.arc(cx, cy, r, 0, 7); c.clip();
    c.fillStyle = vgrad(c, cy - r, cy + r, [[0, '#CFE0EE'], [1, '#EEF4F8']]); c.fillRect(cx - r, cy - r, 2 * r, 2 * r);
    c.fillStyle = WN.snow; c.beginPath(); c.ellipse(cx, cy + r * .75, r, r * .35, 0, 0, 7); c.fill();
    pine(c, cx - 80, cy + r * .62, 170, WN.pine); pine(c, cx + 90, cy + r * .66, 120, '#24483E');
    c.fillStyle = WN.berry; c.fillRect(cx - 10, cy + 60, 70, 56); c.fillStyle = WN.snow; c.beginPath(); c.moveTo(cx - 20, cy + 62); c.lineTo(cx + 25, cy + 22); c.lineTo(cx + 70, cy + 62); c.fill();
    c.fillStyle = '#FFE29A'; c.fillRect(cx + 15, cy + 78, 18, 18);
    const rr = seeded(7); c.fillStyle = '#FFFFFF';
    for (let i = 0; i < 80; i++) { const a = rr() * 7 + t * (.2 + swirl * 1.5), d = Math.sqrt(rr()) * r * .9, y0 = cy + Math.sin(a) * d * .6 + ((rr() * 400 + t * 30) % 400 - 200) * (1 - swirl) * .3;
      c.beginPath(); c.arc(cx + Math.cos(a) * d, y0, 2 + rr() * 2.5, 0, 7); c.fill(); }
    c.restore();
    c.strokeStyle = 'rgba(255,255,255,.7)'; c.lineWidth = 10; c.beginPath(); c.arc(cx, cy, r - 18, -2.6, -1.9); c.stroke();
    c.strokeStyle = 'rgba(42,37,34,.25)'; c.lineWidth = 3; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.stroke();
    c.fillStyle = WN.wood; c.beginPath(); c.moveTo(cx - 170, cy + r * .86); c.lineTo(cx + 170, cy + r * .86); c.lineTo(cx + 200, h - 50); c.lineTo(cx - 200, h - 50); c.fill();
    c.fillStyle = WN.gold; c.fillRect(cx - 175, cy + r * .86 - 6, 350, 14);
  } },
  giftUnwrap: { label: 'Mở quà', draw(c, w, h, t) {
    fibre(c, w, h, '#F3E9DC', 37); const cx = w / 2, by = h - 90, k = (Math.sin(t * .9) + 1) / 2, lid = k * 120;
    for (let i = 0; i < 18; i++) { const a = i / 18 * 7 + t * .3, d = 60 + k * 200; c.globalAlpha = k; c.fillStyle = [WN.gold, WN.berry, WN.pine][i % 3]!; c.save(); c.translate(cx + Math.cos(a) * d, by - 260 - Math.sin(a) * d * .5 - k * 40); c.rotate(a * 3); c.fillRect(-6, -3, 12, 6); c.restore(); }
    c.globalAlpha = 1; blot(c, cx, by - 220, 120 * k + 1, 'rgba(255,226,160,.6)');
    c.fillStyle = WN.berry; c.fillRect(cx - 150, by - 220, 300, 220); c.fillStyle = WN.gold; c.fillRect(cx - 22, by - 220, 44, 220);
    c.save(); c.translate(cx - 170, by - 250 - lid); c.rotate(-k * .35); c.fillStyle = '#9E2F2F'; c.fillRect(0, 0, 340, 50); c.fillStyle = WN.gold; c.fillRect(148, 0, 44, 50);
    c.fillStyle = WN.gold; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(170 + s * 40, -14, 44, 22, s * .4, 0, 7); c.fill(); } c.restore();
    c.fillStyle = WN.inkSoft; c.font = `400 40px ${HAND}`; c.textAlign = 'center'; c.fillText('Mở ra xem nào…', cx, 70); c.textAlign = 'left';
  } },
  aurora: { label: 'Cực quang', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#0A111C'], [1, '#1E2A3A']]); c.fillRect(0, 0, w, h); stars(c, w, h * .7, 160, 41, t);
    c.globalCompositeOperation = 'lighter';
    for (const [col, y0, ph] of [['rgba(90,230,170,.16)', 170, 0], ['rgba(120,200,255,.12)', 220, 2], ['rgba(180,120,255,.10)', 140, 4]] as const)
      for (let x = 0; x < w; x += 6) { const y = y0 + Math.sin(x * .006 + t * .4 + ph) * 50 + Math.sin(x * .017 - t * .6) * 18, len = 120 + Math.sin(x * .01 + t + ph) * 60;
        const g = c.createLinearGradient(0, y - len, 0, y + 20); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, col); c.fillStyle = g; c.fillRect(x, y - len, 7, len + 20); }
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#E3EAF2'; c.beginPath(); c.moveTo(0, h * .84); for (let x = 0; x <= w; x += 20) c.lineTo(x, h * .82 + Math.sin(x * .008) * 16); c.lineTo(w, h); c.lineTo(0, h); c.fill();
    for (let i = 0; i < 12; i++) pine(c, 30 + i * 85, h * .86 + (i % 3) * 6, 80 + (i * 29) % 60, '#0E1A1C', false);
  } },
  sledMoon: { label: 'Xe trượt bay ngang trăng', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#101A2A'], [1, '#2E4060']]); c.fillRect(0, 0, w, h); stars(c, w, h, 140, 43, t);
    const mx = w * .62, my = h * .38; blot(c, mx, my, 260, 'rgba(255,246,220,.12)'); c.fillStyle = '#FBF3DE'; c.beginPath(); c.arc(mx, my, 150, 0, 7); c.fill();
    c.fillStyle = 'rgba(200,190,160,.35)'; for (const [dx, dy, r] of [[-40, -30, 26], [50, 30, 18], [10, 70, 12]] as const) { c.beginPath(); c.arc(mx + dx, my + dy, r, 0, 7); c.fill(); }
    const p = (t * .08) % 1, sx = -200 + p * (w + 400), sy = my + 60 - Math.sin(p * Math.PI) * 120;
    c.save(); c.translate(sx, sy); c.rotate(-.12); c.fillStyle = '#14202E'; c.strokeStyle = '#14202E'; c.lineWidth = 5; c.lineCap = 'round'; // generic sled with two passengers, silhouette
    c.beginPath(); c.moveTo(-70, 10); c.lineTo(60, 10); c.quadraticCurveTo(84, 10, 80, -12); c.stroke();
    c.fillRect(-60, -10, 110, 14); c.beginPath(); c.arc(-25, -26, 13, 0, 7); c.arc(15, -30, 15, 0, 7); c.fill(); c.fillRect(-36, -22, 24, 14); c.fillRect(2, -24, 28, 16);
    c.beginPath(); c.moveTo(-5, -40); c.lineTo(10, -58); c.lineTo(26, -42); c.fill(); c.restore();
    c.fillStyle = 'rgba(255,255,255,.6)'; for (let i = 1; i < 10; i++) { const q = p - i * .006; c.beginPath(); c.arc(-200 + q * (w + 400) - 60, my + 72 - Math.sin(q * Math.PI) * 120, 3 - i * .25, 0, 7); c.fill(); }
    c.fillStyle = '#E3EAF2'; c.beginPath(); c.moveTo(0, h * .88); for (let x = 0; x <= w; x += 20) c.lineTo(x, h * .86 + Math.sin(x * .01) * 12); c.lineTo(w, h); c.lineTo(0, h); c.fill();
  } },
  photoPlaceholder: { label: 'Khung ảnh trống', draw(c, w, h) {
    fibre(c, w, h, '#EFE6D8', 29); c.strokeStyle = 'rgba(178,58,58,.45)'; c.lineWidth = 4; c.setLineDash([18, 12]); rrect(c, 30, 30, w - 60, h - 60, 22); c.stroke(); c.setLineDash([]);
    c.strokeStyle = 'rgba(47,93,80,.35)'; c.lineWidth = 4; flake(c, w / 2, h / 2 - 30, 70);
    c.fillStyle = WN.inkSoft; c.font = `400 44px ${HAND}`; c.textAlign = 'center'; c.fillText('Thả ảnh vào đây', w / 2, h / 2 + 110); c.textAlign = 'left';
  } },
};
export default arts;
