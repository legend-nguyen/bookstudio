// Nature stickers: drawn inside their box (w×h); a = main colour, b = second colour (may be undefined → a).
import type { Ctx2D } from '../../core/canvas';
import type { StickerDef } from '../types';
import { NAT } from './palette';

const centered = (c: Ctx2D, w: number, h: number, f: () => void) => { const s = Math.min(w, h); c.save(); c.translate(w / 2, h / 2); c.scale(s / 100, s / 100); f(); c.restore(); };
const blob = (c: Ctx2D, pts: readonly (readonly [number, number, number])[], col: string) => { c.fillStyle = col; pts.forEach(([x, y, r]) => { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }); };

const stickers: Record<string, StickerDef> = {
  leaf: { label: 'Chiếc lá', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.rotate(-.6); c.fillStyle = a; c.beginPath(); c.moveTo(-46, 0); c.quadraticCurveTo(0, -36, 46, 0); c.quadraticCurveTo(0, 36, -46, 0); c.fill();
    c.strokeStyle = b ?? 'rgba(0,0,0,.25)'; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(-50, 0); c.lineTo(40, 0);
    for (let k = -3; k <= 3; k++) { if (!k) continue; const x = k * 10; c.moveTo(x - 6, 0); c.lineTo(x + 6, k > 0 ? -14 : 14); c.moveTo(x - 6, 0); c.lineTo(x + 6, k > 0 ? 14 : -14); }
    c.stroke();
  }) },
  pine: { label: 'Cây thông', draw: (c, w, h, a, b) => {
    const s = Math.min(w, h * .6), x = w / 2; c.fillStyle = b ?? NAT.bark; c.fillRect(x - s * .06, h * .84, s * .12, h * .16);
    c.fillStyle = a; for (let k = 0; k < 3; k++) { const y0 = h * (.88 - k * .26), y1 = y0 - h * .4, hw = s * (.48 - k * .1); c.beginPath(); c.moveTo(x - hw, y0); c.lineTo(x, y1); c.lineTo(x + hw, y0); c.closePath(); c.fill(); }
  } },
  mountain: { label: 'Ngọn núi', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = a; c.beginPath(); c.moveTo(-50, 36); c.lineTo(-8, -38); c.lineTo(14, 0); c.lineTo(26, -16); c.lineTo(50, 36); c.closePath(); c.fill();
    c.fillStyle = b ?? '#ffffff'; c.beginPath(); c.moveTo(-8, -38); c.lineTo(-20, -16); c.lineTo(-12, -20); c.lineTo(-6, -12); c.lineTo(2, -20); c.closePath(); c.fill();
  }) },
  mushroom: { label: 'Cây nấm', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = '#f3ead2'; c.beginPath(); c.moveTo(-12, 44); c.quadraticCurveTo(-16, 10, -10, 0); c.lineTo(10, 0); c.quadraticCurveTo(16, 10, 12, 44); c.closePath(); c.fill();
    c.fillStyle = a; c.beginPath(); c.moveTo(-46, 6); c.bezierCurveTo(-46, -46, 46, -46, 46, 6); c.closePath(); c.fill();
    blob(c, [[-24, -10, 6], [0, -24, 7], [22, -8, 5], [-6, -2, 4], [30, -22, 3]], b ?? '#ffffff');
  }) },
  acorn: { label: 'Quả sồi', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = a; c.beginPath(); c.ellipse(0, 12, 26, 32, 0, 0, 7); c.fill();
    c.fillStyle = b ?? NAT.bark; c.beginPath(); c.ellipse(0, -14, 32, 16, 0, Math.PI, 0); c.lineTo(32, -10); c.quadraticCurveTo(0, 0, -32, -10); c.closePath(); c.fill();
    c.strokeStyle = b ?? NAT.bark; c.lineWidth = 6; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, -28); c.quadraticCurveTo(4, -40, 12, -44); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.ellipse(-10, 10, 6, 14, -.2, 0, 7); c.fill();
  }) },
  footprint: { label: 'Dấu chân', draw: (c, w, h, a) => centered(c, w, h, () => {
    const paw = (x: number, y: number, r: number) => { c.save(); c.translate(x, y); c.rotate(r); blob(c, [[0, 8, 11], [-12, -8, 5], [-4, -14, 5], [5, -14, 5], [13, -8, 5]], a); c.restore(); };
    paw(-16, 22, -.25); paw(18, -16, .2);
  }) },
  compass: { label: 'La bàn', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = '#f6f0dc'; c.beginPath(); c.arc(0, 0, 44, 0, 7); c.fill(); c.strokeStyle = a; c.lineWidth = 8; c.stroke();
    c.lineWidth = 2; for (let k = 0; k < 16; k++) { const an = k / 16 * Math.PI * 2, r0 = k % 4 ? 34 : 29; c.beginPath(); c.moveTo(Math.cos(an) * r0, Math.sin(an) * r0); c.lineTo(Math.cos(an) * 38, Math.sin(an) * 38); c.stroke(); }
    c.fillStyle = b ?? NAT.berry; c.beginPath(); c.moveTo(0, -30); c.lineTo(8, 0); c.lineTo(-8, 0); c.fill();
    c.fillStyle = NAT.ink; c.beginPath(); c.moveTo(0, 30); c.lineTo(8, 0); c.lineTo(-8, 0); c.fill();
    c.fillStyle = NAT.ink; c.font = '800 14px "Baloo 2"'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('N', 0, -20); c.textAlign = 'left';
  }) },
  sun: { label: 'Mặt trời', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.strokeStyle = b ?? a; c.lineWidth = 7; c.lineCap = 'round'; for (let k = 0; k < 12; k++) { c.rotate(Math.PI / 6); c.beginPath(); c.moveTo(34, 0); c.lineTo(k % 2 ? 44 : 50, 0); c.stroke(); }
    c.fillStyle = a; c.beginPath(); c.arc(0, 0, 27, 0, 7); c.fill();
  }) },
  cloud: { label: 'Đám mây', draw: (c, w, h, a) => { c.save(); c.scale(w / 140, h / 80); blob(c, [[34, 50, 24], [62, 36, 30], [94, 46, 24], [70, 56, 22]], a); c.restore(); } },
  feather: { label: 'Lông vũ', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.rotate(.7); c.fillStyle = a; c.beginPath(); c.moveTo(0, -48); c.bezierCurveTo(22, -30, 20, 20, 2, 36); c.lineTo(-2, 36); c.bezierCurveTo(-20, 20, -22, -30, 0, -48); c.fill();
    c.strokeStyle = b ?? NAT.bark; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, -44); c.lineTo(0, 50); c.stroke();
    c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 2; for (let y = -30; y < 30; y += 9) { c.beginPath(); c.moveTo(0, y); c.lineTo(14, y - 8); c.moveTo(0, y + 4); c.lineTo(-14, y - 4); c.stroke(); }
  }) },
};
export default stickers;
