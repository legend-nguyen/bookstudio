// Love page backgrounds ('paper' and 'endpaper' are required by the contract). Drawn at the page size (w×h).
import { seeded } from '@bs/shared';
import type { Ctx2D } from '../../core/canvas';
import type { BackgroundDef } from '../types';
import { blot, vgrad } from '../wedding/backgrounds';
import { L } from './palette';

/** Paper fibre noise over a flat base. */
export const fibre = (c: Ctx2D, w: number, h: number, base: string, seed: number, dark = 'rgba(140,120,95,.06)') => {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  const r = seeded(seed);
  for (let i = 0; i < 1400; i++) { c.fillStyle = r() < .5 ? dark : 'rgba(255,255,255,.3)'; c.fillRect(r() * w, r() * h, 1 + r() * 2, 1); }
};
/** Line-art leaf: a stem with paired leaflets (single stroke colour). */
export const leafSprig = (c: Ctx2D, x: number, y: number, s: number, rot: number) => {
  c.save(); c.translate(x, y); c.rotate(rot); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(s * .1, -s * .5, 0, -s); c.stroke();
  for (let k = 1; k < 5; k++) for (const d of [-1, 1]) {
    const yy = -s * k / 5, L0 = s * (.32 - k * .04);
    c.beginPath(); c.moveTo(0, yy); c.quadraticCurveTo(d * L0 * .6, yy - L0 * .45, d * L0, yy - L0 * .2); c.quadraticCurveTo(d * L0 * .5, yy + L0 * .05, 0, yy); c.stroke();
  }
  c.restore();
};

const backgrounds: Record<string, BackgroundDef> = {
  paper: { label: 'Giấy ngà chấm mờ', draw(c, w, h) {
    fibre(c, w, h, '#F8F4EC', 3);
    c.fillStyle = 'rgba(140,130,121,.16)'; for (let y = 32; y < h; y += 32) for (let x = 32; x < w; x += 32) c.fillRect(x - 1, y - 1, 2, 2);
  } },
  endpaper: { label: 'Lót bìa lá cây', draw(c, w, h) {
    fibre(c, w, h, L.oat, 5); c.strokeStyle = 'rgba(111,125,92,.45)'; c.lineWidth = 1.6; c.lineCap = 'round';
    const r = seeded(9); for (let y = 40; y < h + 60; y += 110) for (let x = (y / 110 % 2) * 70 + 30; x < w + 40; x += 140) leafSprig(c, x + r() * 20, y + r() * 20, 70 + r() * 20, -.6 + r() * 1.2);
  } },
  kraft: { label: 'Giấy kraft', draw(c, w, h) { fibre(c, w, h, '#C9AE8A', 7, 'rgba(90,60,30,.12)'); } },
  grid: { label: 'Sổ chấm bullet', draw(c, w, h) {
    fibre(c, w, h, '#FBF8F2', 11); c.fillStyle = 'rgba(94,86,80,.28)';
    for (let y = 24; y < h; y += 24) for (let x = 24; x < w; x += 24) { c.beginPath(); c.arc(x, y, 1.3, 0, 7); c.fill(); }
  } },
  linen: { label: 'Vải lanh', draw(c, w, h) {
    c.fillStyle = L.linen; c.fillRect(0, 0, w, h); const r = seeded(13);
    for (let y = 0; y < h; y += 2) { c.fillStyle = `rgba(170,150,120,${.04 + r() * .06})`; c.fillRect(0, y, w, 1); }
    for (let x = 0; x < w; x += 2) { c.fillStyle = `rgba(255,255,255,${.06 + r() * .1})`; c.fillRect(x, 0, 1, h); }
    for (let i = 0; i < 160; i++) { c.fillStyle = 'rgba(150,130,100,.12)'; c.fillRect(r() * w, r() * h, 4 + r() * 18, 1); } // slubs
  } },
  film: { label: 'Khung phim', draw(c, w, h) {
    fibre(c, w, h, '#F6F0E4', 17); c.fillStyle = '#1E1C1B'; c.fillRect(0, 0, w, 30); c.fillRect(0, h - 30, w, 30);
    c.fillStyle = '#F6F0E4'; for (let x = 14; x < w; x += 34) { c.beginPath(); c.roundRect(x, 9, 16, 12, 3); c.roundRect(x, h - 21, 16, 12, 3); c.fill(); }
  } },
  dusk: { label: 'Hoàng hôn ấm', draw(c, w, h) { c.fillStyle = vgrad(c, 0, h, [[0, L.oat], [.6, '#E3B79C'], [1, L.terracotta]]); c.fillRect(0, 0, w, h); blot(c, w * .75, h * .7, h * .5, 'rgba(255,217,160,.5)'); } },
  nightWindow: { label: 'Cửa sổ đêm mưa', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#1F2433'], [1, L.night]]); c.fillRect(0, 0, w, h);
    const r = seeded(19); for (let i = 0; i < 14; i++) blot(c, r() * w, h * (.55 + r() * .4), 20 + r() * 40, ['rgba(255,217,160,.5)', 'rgba(201,139,107,.45)', 'rgba(163,177,138,.35)'][i % 3]!);
    c.strokeStyle = 'rgba(210,220,235,.22)'; c.lineWidth = 1.2;
    for (let i = 0; i < 70; i++) { const x = r() * w, L0 = 20 + r() * 50, y = ((r() * h + t * (60 + r() * 60)) % (h + L0)) - L0; c.beginPath(); c.moveTo(x, y); c.lineTo(x - 3, y + L0); c.stroke(); }
  } },
};
export default backgrounds;
