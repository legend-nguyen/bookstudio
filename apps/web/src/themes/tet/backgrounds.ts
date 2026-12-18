// Tết page backgrounds ('paper' and 'endpaper' are required by the contract) + the 2D motifs arts and stickers share.
import { seeded } from '@bs/shared';
import type { Ctx2D } from '../../core/canvas';
import type { BackgroundDef } from '../types';
import { fibre } from '../love/backgrounds';
import { blot, vgrad } from '../wedding/backgrounds';
import { TT, bloom } from './palette';

/** Five-petal blossom (mai / đào) of radius r with a darker heart and stamens. */
export const flower5 = (c: Ctx2D, x: number, y: number, r: number, petal: string, heart: string, rot = 0) => {
  c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = petal;
  for (let i = 0; i < 5; i++) { c.rotate(Math.PI * 2 / 5); c.beginPath(); c.ellipse(0, -r * .55, r * .42, r * .55, 0, 0, 7); c.fill(); }
  c.strokeStyle = heart; c.lineWidth = Math.max(1, r * .06); c.lineCap = 'round';
  for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * r * .38, Math.sin(a) * r * .38); c.stroke(); }
  c.fillStyle = heart; c.beginPath(); c.arc(0, 0, r * .14, 0, 7); c.fill(); c.restore();
};
/** Auspicious cloud scroll (tường vân): a row of curls, stroked in the current strokeStyle. */
export const cloud = (c: Ctx2D, x: number, y: number, s: number) => {
  c.save(); c.translate(x, y); c.scale(s, s); c.lineWidth = 3.5; c.lineCap = 'round'; c.beginPath();
  c.arc(-20, 0, 12, Math.PI * .2, Math.PI * 1.9); c.moveTo(-8, 0); c.arc(0, -6, 10, Math.PI, Math.PI * 2.6); c.moveTo(10, -6); c.arc(20, 0, 12, Math.PI * 1.1, Math.PI * .8, true);
  c.moveTo(-34, 10); c.quadraticCurveTo(0, 20, 34, 10); c.stroke();
  c.beginPath(); c.arc(-20, 0, 5, 0, Math.PI * 1.5); c.moveTo(25, 0); c.arc(20, 0, 5, 0, Math.PI * 1.5, true); c.stroke(); c.restore();
};
/** Gold flecks scattered over (0, 0)–(w, h). */
export const flecks = (c: Ctx2D, w: number, h: number, n: number, seed: number, a = .7) => {
  const r = seeded(seed); for (let i = 0; i < n; i++) { c.fillStyle = `rgba(236,190,80,${(.3 + r() * .7) * a})`; c.beginPath(); c.ellipse(r() * w, r() * h, 1 + r() * 4, 1 + r() * 2.5, r() * 3, 0, 7); c.fill(); }
};
/** A blossom branch from (x, y) along `rot` with flowers in the current variant's colours. */
export const branch = (c: Ctx2D, x: number, y: number, len: number, rot: number, seed: number, t = 0) => {
  const b = bloom(), r = seeded(seed); c.save(); c.translate(x, y); c.rotate(rot); c.strokeStyle = b.branch; c.lineCap = 'round';
  c.lineWidth = len * .035; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(len * .3, -len * .08, len * .6, len * .06, len, -len * .04); c.stroke();
  const twigs: [number, number][] = [];
  for (let i = 0; i < 4; i++) { const tx = len * (.25 + i * .18), ty = Math.sin(tx * .02) * len * .03, dy = (i % 2 ? 1 : -1) * len * (.12 + r() * .1);
    c.lineWidth = len * .016; c.beginPath(); c.moveTo(tx, ty); c.quadraticCurveTo(tx + len * .06, ty + dy * .5, tx + len * .14, ty + dy); c.stroke(); twigs.push([tx + len * .14, ty + dy], [tx + len * .06, ty + dy * .5]); }
  twigs.push([len, -len * .04], [len * .55, 0], [len * .8, -len * .02]);
  twigs.forEach(([fx, fy], i) => { const s = len * (.05 + r() * .03) * (1 + Math.sin(t * 1.5 + i) * .04); if (i % 3 === 2) { c.fillStyle = b.deep; c.beginPath(); c.ellipse(fx, fy, s * .35, s * .5, r() * 3, 0, 7); c.fill(); } else flower5(c, fx, fy, s, b.petal, b.heart, r() * 3); });
  c.restore();
};
/** Round red lantern (2D) hanging from (x, y) with an optional word; swings by `sw` radians. */
export const lantern2d = (c: Ctx2D, x: number, y: number, r: number, sw = 0, word = '', font = '') => {
  c.save(); c.translate(x, y); c.rotate(sw); c.strokeStyle = TT.goldDeep; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, r * .6); c.stroke();
  const cy = r * .6 + r * .2 + r * .85;
  c.fillStyle = TT.gold; c.fillRect(-r * .45, r * .6, r * .9, r * .2); c.fillRect(-r * .45, cy + r * .8, r * .9, r * .2);
  const g = c.createRadialGradient(-r * .25, cy - r * .3, r * .1, 0, cy, r); g.addColorStop(0, '#E8483C'); g.addColorStop(1, TT.redDeep);
  c.fillStyle = g; c.beginPath(); c.ellipse(0, cy, r, r * .85, 0, 0, 7); c.fill();
  c.strokeStyle = 'rgba(90,10,10,.45)'; c.lineWidth = 1.5; for (const k of [-.6, -.2, .2, .6]) { c.beginPath(); c.ellipse(0, cy, Math.abs(k) * r, r * .85, 0, k < 0 ? Math.PI / 2 : -Math.PI / 2, k < 0 ? Math.PI * 1.5 : Math.PI / 2); c.stroke(); }
  if (word && font) { c.fillStyle = '#F7D27A'; c.font = `400 ${r * .62}px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(word, 0, cy + r * .04); }
  c.strokeStyle = TT.red; c.lineWidth = 2; for (let k = -2; k <= 2; k++) { c.beginPath(); c.moveTo(k * 2, cy + r); c.lineTo(k * 3, cy + r * 1.7); c.stroke(); } // tassel
  c.restore();
};

const backgrounds: Record<string, BackgroundDef> = {
  paper: { label: 'Giấy dó kem', draw(c, w, h) { fibre(c, w, h, '#FBF1DF', 3, 'rgba(150,100,60,.07)'); } },
  endpaper: { label: 'Lót bìa mây lành', draw(c, w, h) {
    c.fillStyle = TT.red; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(80,0,0,.12)'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(232,180,70,.75)';
    for (let y = 60, row = 0; y < h + 60; y += 120, row++) for (let x = row % 2 ? 100 : 20; x < w + 80; x += 170) cloud(c, x, y, 1.3);
  } },
  redGold: { label: 'Đỏ viền vàng', draw(c, w, h) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#D23A2E'], [1, TT.redDeep]]); c.fillRect(0, 0, w, h); blot(c, w * .5, h * .4, h * .8, 'rgba(255,200,120,.12)');
    for (const [m, lw] of [[26, 8], [44, 3]] as const) { c.strokeStyle = TT.gold; c.lineWidth = lw; c.strokeRect(m, m, w - 2 * m, h - 2 * m); }
    c.strokeStyle = TT.gold; for (const [x, y, s] of [[70, 70, .8], [w - 70, 70, -.8], [70, h - 70, .8], [w - 70, h - 70, -.8]] as const) { c.save(); c.translate(x, y); c.scale(Math.sign(s), y > h / 2 ? -1 : 1); cloud(c, 18, 14, .7); c.restore(); }
  } },
  redPaper: { label: 'Giấy đỏ nhũ vàng', draw(c, w, h) { fibre(c, w, h, '#C62F28', 11, 'rgba(70,0,0,.08)'); flecks(c, w, h, w * h / 900, 7); } },
  courtyard: { label: 'Sân gạch tàu', draw(c, w, h) {
    const r = seeded(19), s = 96; c.fillStyle = '#7A3A24'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += s) for (let x = 0; x < w; x += s) { c.fillStyle = `hsl(${12 + r() * 7},${46 + r() * 12}%,${44 + r() * 8}%)`; c.fillRect(x + 3, y + 3, s - 6, s - 6);
      blot(c, x + r() * s, y + r() * s, s * .5, `rgba(${r() < .5 ? '240,180,140' : '90,40,20'},${.08 + r() * .1})`); }
    c.fillStyle = 'rgba(255,240,210,.18)'; c.fillRect(0, 0, w, h);
  } },
  springSky: { label: 'Trời xuân', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#BFE0F0'], [.7, '#FFF1D6'], [1, '#FCE3C0']]); c.fillRect(0, 0, w, h); blot(c, w * .82, h * .18, 140, 'rgba(255,246,210,.6)');
    c.fillStyle = 'rgba(255,255,255,.85)'; for (const [x, y, s] of [[.2, .22, 1], [.55, .14, .7], [.4, .4, .5]] as const) { const cx = ((x * w + t * 6 * s) % (w + 200)) - 100; for (const [dx, dy, rr] of [[0, 0, 40], [40, -14, 34], [76, 0, 30], [36, 10, 36]] as const) { c.beginPath(); c.arc(cx + dx * s, y * h + dy * s, rr * s, 0, 7); c.fill(); } }
    branch(c, -20, h * .12, w * .45, .18, 5, t); branch(c, w + 20, h * .9, w * .35, Math.PI + .3, 9, t);
  } },
  silk: { label: 'Lụa vàng', draw(c, w, h) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#F6DFA0'], [1, '#E9C26A']]); c.fillRect(0, 0, w, h);
    for (let x = -h; x < w; x += 6) { c.strokeStyle = x % 12 ? 'rgba(255,255,255,.06)' : 'rgba(150,100,20,.05)'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + h * .3, h); c.stroke(); }
    for (let k = 0; k < 4; k++) blot(c, w * (.2 + k * .22), h * (.3 + (k % 2) * .4), 160, 'rgba(255,250,230,.16)');
    c.strokeStyle = 'rgba(180,120,30,.28)'; for (let y = 80, row = 0; y < h; y += 140, row++) for (let x = row % 2 ? 150 : 60; x < w; x += 200) cloud(c, x, y, 1);
  } },
};
export default backgrounds;
