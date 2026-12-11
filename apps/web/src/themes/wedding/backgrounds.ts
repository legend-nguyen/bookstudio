// Wedding page backgrounds ('paper' and 'endpaper' are required by the contract). Drawn at the page size (w×h).
import { seeded } from '@bs/shared';
import type { Ctx2D } from '../../core/canvas';
import type { BackgroundDef } from '../types';
import { W } from './palette';

export const vgrad = (c: Ctx2D, y0: number, y1: number, stops: [number, string][]) => { const g = c.createLinearGradient(0, y0, 0, y1); stops.forEach(([o, col]) => g.addColorStop(o, col)); return g; };
/** Soft round blot (watercolour, glow, bokeh). */
export const blot = (c: Ctx2D, x: number, y: number, r: number, col: string, a = 1) => {
  const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.globalAlpha = a; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.globalAlpha = 1;
};
/** One petal (teardrop) centred on 0,0, pointing up. */
export const petal = (c: Ctx2D, s: number) => { c.beginPath(); c.moveTo(0, -s); c.bezierCurveTo(s * .9, -s * .6, s * .7, s * .8, 0, s); c.bezierCurveTo(-s * .7, s * .8, -s * .9, -s * .6, 0, -s); c.fill(); };
/** Baby's breath sprig: a thin stem forking into tiny white florets. */
export const sprig = (c: Ctx2D, x: number, y: number, s: number, rot: number, stem: string = W.sage, flower = '#ffffff') => {
  const r = seeded(Math.round(x * 7 + y * 13));
  c.save(); c.translate(x, y); c.rotate(rot); c.strokeStyle = stem; c.lineWidth = Math.max(1, s * .04); c.lineCap = 'round';
  const tips: [number, number][] = [];
  for (let k = 0; k < 5; k++) { const a = -Math.PI / 2 + (k - 2) * .32, L = s * (.6 + r() * .4), mx = Math.cos(a) * L * .5, my = Math.sin(a) * L * .5;
    c.beginPath(); c.moveTo(0, s * .5); c.quadraticCurveTo(mx * .4, my, Math.cos(a) * L, Math.sin(a) * L); c.stroke();
    for (let j = 0; j < 4; j++) tips.push([Math.cos(a) * L + (r() - .5) * s * .3, Math.sin(a) * L + (r() - .5) * s * .3]); }
  c.fillStyle = flower; tips.forEach(([tx, ty]) => { c.beginPath(); c.arc(tx, ty, s * (.04 + r() * .03), 0, 7); c.fill(); });
  c.restore();
};
/** Thin double gold rule inset by `m`. */
export const doubleFrame = (c: Ctx2D, w: number, h: number, m: number, col = W.champagne) => {
  c.strokeStyle = col; c.lineWidth = 2.5; c.strokeRect(m, m, w - m * 2, h - m * 2);
  c.lineWidth = 1; c.strokeRect(m + 9, m + 9, w - m * 2 - 18, h - m * 2 - 18);
  for (const [x, y] of [[m + 9, m + 9], [w - m - 9, m + 9], [m + 9, h - m - 9], [w - m - 9, h - m - 9]] as const) { c.fillStyle = col; c.save(); c.translate(x, y); c.rotate(Math.PI / 4); c.fillRect(-5, -5, 10, 10); c.restore(); }
};
const cotton = (c: Ctx2D, w: number, h: number, base: string, seed: number) => {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  const r = seeded(seed);
  for (let i = 0; i < 1600; i++) { c.fillStyle = r() < .5 ? 'rgba(170,140,110,.05)' : 'rgba(255,255,255,.35)'; c.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2); }
  for (let i = 0; i < 70; i++) { c.strokeStyle = 'rgba(170,140,110,.07)'; c.lineWidth = .8; const x = r() * w, y = r() * h; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + r() * 10, y + r() * 6, x + 4 + r() * 14, y + r() * 4 - 2); c.stroke(); }
};

const backgrounds: Record<string, BackgroundDef> = {
  paper: { label: 'Giấy cotton ngà', draw(c, w, h) {
    cotton(c, w, h, W.ivory, 41);
    // deckled edge: a ragged, slightly darker torn rim
    const r = seeded(5); c.fillStyle = 'rgba(200,175,140,.22)';
    for (const [x0, y0, dx, dy, nx, ny] of [[0, 0, 1, 0, 0, 1], [0, h, 1, 0, 0, -1], [0, 0, 0, 1, 1, 0], [w, 0, 0, 1, -1, 0]] as const) {
      const L = dx ? w : h; c.beginPath(); c.moveTo(x0, y0);
      for (let s = 0; s <= L; s += 6) { const d = 4 + r() * 7; c.lineTo(x0 + dx * s + nx * d, y0 + dy * s + ny * d); }
      c.lineTo(x0 + dx * L, y0 + dy * L); c.closePath(); c.fill();
    }
    const v = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .35, w / 2, h / 2, Math.hypot(w, h) * .62);
    v.addColorStop(0, 'rgba(230,200,170,0)'); v.addColorStop(1, 'rgba(230,200,170,.18)'); c.fillStyle = v; c.fillRect(0, 0, w, h);
  } },
  endpaper: { label: 'Giấy lót hoa baby', draw(c, w, h) {
    c.fillStyle = '#F3E6E4'; c.fillRect(0, 0, w, h);
    for (let row = 0, y = 20; y < h + 60; row++, y += 92) for (let x = (row % 2) * 70 - 20; x < w + 60; x += 140) sprig(c, x, y, 44, (row * 3 + x) % 5 * .18 - .36, '#9FB39A', '#ffffff');
  } },
  blush: { label: 'Màu nước hồng', draw(c, w, h) {
    c.fillStyle = '#FDF6F4'; c.fillRect(0, 0, w, h);
    const r = seeded(17);
    for (let i = 0; i < 22; i++) blot(c, r() * w, r() * h, 120 + r() * 220, ['rgba(242,196,206,.9)', 'rgba(247,214,220,.9)', 'rgba(233,170,186,.6)', 'rgba(251,232,222,.9)'][i % 4]!, .45 + r() * .3);
    // dried pigment edges
    c.strokeStyle = 'rgba(217,118,143,.12)'; c.lineWidth = 2;
    for (let i = 0; i < 8; i++) { const x = r() * w, y = r() * h, R = 80 + r() * 140; c.beginPath(); for (let k = 0; k <= 24; k++) { const a = k / 24 * Math.PI * 2, d = R * (.85 + r() * .3); c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } c.stroke(); }
  } },
  marble: { label: 'Đá trắng vân vàng', draw(c, w, h) {
    c.fillStyle = '#FAF8F5'; c.fillRect(0, 0, w, h);
    const r = seeded(23);
    for (let i = 0; i < 14; i++) blot(c, r() * w, r() * h, 140 + r() * 200, 'rgba(225,222,218,.8)', .5);
    for (let i = 0; i < 9; i++) { // veins: wandering polylines, gold ones thinner
      const gold = i % 3 === 0; c.strokeStyle = gold ? 'rgba(201,164,92,.75)' : 'rgba(150,145,140,.22)'; c.lineWidth = gold ? 1.4 : 1 + r() * 2;
      let x = r() * w, y = -20, a = .6 + r() * 1.2; c.beginPath(); c.moveTo(x, y);
      while (y < h + 20 && x > -40 && x < w + 40) { a += (r() - .5) * .5; x += Math.cos(a) * 14; y += Math.abs(Math.sin(a)) * 14 + 2; c.lineTo(x, y); }
      c.stroke();
    }
  } },
  linen: { label: 'Vải lanh', draw(c, w, h) {
    c.fillStyle = W.cloth; c.fillRect(0, 0, w, h);
    const r = seeded(9);
    for (let y = 0; y < h; y += 3) { c.fillStyle = `rgba(160,135,110,${.04 + r() * .06})`; c.fillRect(0, y, w, 1); }
    for (let x = 0; x < w; x += 3) { c.fillStyle = `rgba(255,255,255,${.06 + r() * .1})`; c.fillRect(x, 0, 1, h); }
    for (let i = 0; i < 120; i++) { c.fillStyle = 'rgba(140,115,90,.12)'; c.fillRect(r() * w, r() * h, 8 + r() * 30, 1.2); } // slubs
  } },
  gardenNight: { label: 'Vườn đêm dây đèn', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#14251D'], [.6, '#20392C'], [1, W.foliage]]); c.fillRect(0, 0, w, h);
    const r = seeded(31);
    for (let i = 0; i < 26; i++) { c.save(); c.translate(r() * w, h - r() * h * .35); c.rotate((r() - .5) * 1.2); c.fillStyle = `rgba(${10 + r() * 20},${40 + r() * 30},${28 + r() * 20},.9)`; petal(c, 60 + r() * 70); c.restore(); }
    for (let k = 0; k < 3; k++) { // string lights: sagging wires with warm bulbs
      const y0 = 50 + k * 70, sag = 40 + k * 10; c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 1.5; c.beginPath();
      for (let x = 0; x <= w; x += 8) c.lineTo(x, y0 + Math.sin(x / w * Math.PI * 2 + k) * sag * .5 + sag * .5); c.stroke();
      for (let x = 30 + k * 20; x < w; x += 70) { const y = y0 + Math.sin(x / w * Math.PI * 2 + k) * sag * .5 + sag * .5 + 6, tw = .7 + .3 * Math.sin(t * 2 + x * .05 + k);
        blot(c, x, y, 26, 'rgba(255,214,150,.55)', tw); c.fillStyle = '#FFE9BF'; c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); }
    }
  } },
  goldFrame: { label: 'Khung vàng đôi', draw(c, w, h) {
    cotton(c, w, h, W.ivory, 77);
    doubleFrame(c, w, h, 34);
  } },
  petals: { label: 'Cánh hoa rải rác', draw(c, w, h) {
    cotton(c, w, h, '#FCF8F4', 61);
    const r = seeded(44);
    for (let i = 0; i < 70; i++) { c.save(); c.translate(r() * w, r() * h); c.rotate(r() * 6.3); c.scale(1, .7 + r() * .3);
      c.fillStyle = [W.blush, '#F7DCE2', W.rose, '#FFFFFF', '#F0D9C8'][i % 5]!; c.globalAlpha = .55 + r() * .4; petal(c, 9 + r() * 10); c.restore(); }
    c.globalAlpha = 1;
  } },
};
export default backgrounds;
