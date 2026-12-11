// Wedding stickers: drawn inside their box (w×h) on a 100-unit grid; a = main colour, b = second colour (may be undefined → a).
import type { Ctx2D } from '../../core/canvas';
import type { StickerDef } from '../types';
import { petal, sprig } from './backgrounds';
import { W } from './palette';

const centered = (c: Ctx2D, w: number, h: number, f: () => void) => { const s = Math.min(w, h); c.save(); c.translate(w / 2, h / 2); c.scale(s / 100, s / 100); f(); c.restore(); };
const heartPath = (c: Ctx2D, x: number, y: number, s: number) => { c.beginPath(); c.moveTo(x, y + s * .9); c.bezierCurveTo(x - s * 1.4, y, x - s * .8, y - s * 1.1, x, y - s * .35); c.bezierCurveTo(x + s * .8, y - s * 1.1, x + s * 1.4, y, x, y + s * .9); c.closePath(); };
const rosePath = (c: Ctx2D, r: number, a: string, b: string) => {
  c.fillStyle = a; for (let k = 0; k < 6; k++) { c.save(); c.rotate(k * Math.PI / 3); c.translate(0, -r * .5); petal(c, r * .55); c.restore(); }
  c.strokeStyle = b; c.lineWidth = r * .07; c.lineCap = 'round';
  for (let k = 0; k < 3; k++) { c.beginPath(); c.arc(k * r * .05, -k * r * .04, r * (.55 - k * .16), k * 1.3, k * 1.3 + 4.4); c.stroke(); }
};
const leafAt = (c: Ctx2D, x: number, y: number, L: number, rot: number) => { c.save(); c.translate(x, y); c.rotate(rot); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(L * .5, -L * .35, L, 0); c.quadraticCurveTo(L * .5, L * .35, 0, 0); c.fill(); c.restore(); };
const spark = (c: Ctx2D, x: number, y: number, s: number) => { c.beginPath(); c.moveTo(x, y - s); c.quadraticCurveTo(x, y, x + s, y); c.quadraticCurveTo(x, y, x, y + s); c.quadraticCurveTo(x, y, x - s, y); c.quadraticCurveTo(x, y, x, y - s); c.fill(); };

const stickers: Record<string, StickerDef> = {
  rose: { label: 'Hoa hồng', draw: (c, w, h, a) => centered(c, w, h, () => {
    c.fillStyle = W.sage; leafAt(c, -6, 14, 40, 2.5); leafAt(c, 6, 14, 40, .6);
    rosePath(c, 40, a, 'rgba(0,0,0,.18)');
  }) },
  babysBreath: { label: 'Hoa baby', draw: (c, w, h, a) => centered(c, w, h, () => {
    sprig(c, -8, 30, 70, -.25, W.sage, a); sprig(c, 10, 34, 60, .3, W.sage, a);
  }) },
  hydrangea: { label: 'Cẩm tú cầu', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = W.sage; leafAt(c, 0, 20, 44, 2.2); leafAt(c, 0, 20, 44, .9);
    for (let i = 0; i < 26; i++) { const an = i * 2.4, d = Math.sqrt(i / 26) * 34, x = Math.cos(an) * d, y = Math.sin(an) * d * .9 - 6;
      c.fillStyle = i % 3 ? a : (b ?? a); for (let k = 0; k < 4; k++) { c.save(); c.translate(x, y); c.rotate(k * Math.PI / 2 + i); c.translate(0, -4); petal(c, 4.5); c.restore(); } }
  }) },
  rings: { label: 'Đôi nhẫn', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.lineWidth = 7; c.strokeStyle = a; c.beginPath(); c.arc(-14, 8, 26, 0, 7); c.stroke();
    c.strokeStyle = b ?? a; c.beginPath(); c.arc(14, 8, 26, 0, 7); c.stroke();
    c.fillStyle = '#EAF6FF'; c.beginPath(); c.moveTo(6, -18); c.lineTo(22, -18); c.lineTo(26, -26); c.lineTo(14, -38); c.lineTo(2, -26); c.fill();
  }) },
  heart: { label: 'Trái tim', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = a; heartPath(c, 0, 0, 42); c.fill();
    c.fillStyle = b ?? a; c.globalAlpha *= .6; heartPath(c, -12, -12, 9); c.fill();
  }) },
  dove: { label: 'Bồ câu', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = a; c.beginPath(); c.ellipse(0, 8, 30, 16, -.2, 0, 7); c.fill(); // body
    c.beginPath(); c.arc(26, -6, 11, 0, 7); c.fill(); // head
    c.beginPath(); c.moveTo(-26, 12); c.lineTo(-46, 2); c.lineTo(-44, 22); c.fill(); // tail
    c.beginPath(); c.moveTo(-6, 2); c.quadraticCurveTo(-20, -40, 10, -44); c.quadraticCurveTo(0, -20, 12, 0); c.fill(); // wing
    c.fillStyle = b ?? W.champagne; c.beginPath(); c.moveTo(36, -8); c.lineTo(46, -4); c.lineTo(36, -1); c.fill();
    c.fillStyle = W.ink; c.beginPath(); c.arc(29, -8, 2, 0, 7); c.fill();
    c.strokeStyle = 'rgba(0,0,0,.12)'; c.lineWidth = 2; c.beginPath(); c.moveTo(-4, 0); c.quadraticCurveTo(0, -20, 8, -36); c.stroke();
  }) },
  cheers: { label: 'Nâng ly', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    for (const s of [-1, 1]) { c.save(); c.translate(s * 16, 0); c.rotate(s * .3);
      c.fillStyle = a; c.beginPath(); c.moveTo(-12, -40); c.lineTo(12, -40); c.lineTo(8, -10); c.quadraticCurveTo(0, -4, -8, -10); c.closePath(); c.fill();
      c.fillStyle = b ?? a; c.fillRect(-12, -40, 24, 6);
      c.strokeStyle = a; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -6); c.lineTo(0, 30); c.moveTo(-10, 30); c.lineTo(10, 30); c.stroke(); c.restore(); }
    c.fillStyle = b ?? a; spark(c, 0, -46, 8); spark(c, -16, -50, 4); spark(c, 16, -50, 4);
  }) },
  envelope: { label: 'Phong thư', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = a; c.fillRect(-42, -28, 84, 56);
    c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = 2.5; c.lineJoin = 'round'; c.beginPath(); c.moveTo(-42, -28); c.lineTo(0, 6); c.lineTo(42, -28); c.moveTo(-42, 28); c.lineTo(-10, 0); c.moveTo(42, 28); c.lineTo(10, 0); c.stroke();
    c.fillStyle = b ?? W.rose; heartPath(c, 0, 4, 10); c.fill();
  }) },
  bow: { label: 'Nơ', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = a;
    for (const s of [-1, 1]) { c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(s * 20, -34, s * 50, -24, s * 44, 0); c.bezierCurveTo(s * 50, 22, s * 20, 30, 0, 0); c.fill();
      c.beginPath(); c.moveTo(s * 4, 4); c.lineTo(s * 26, 44); c.lineTo(s * 16, 40); c.lineTo(s * 12, 48); c.lineTo(s * -2, 8); c.fill(); }
    c.fillStyle = b ?? a; c.beginPath(); c.ellipse(0, 0, 9, 11, 0, 0, 7); c.fill();
  }) },
  candle: { label: 'Nến', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = 'rgba(255,214,140,.35)'; c.beginPath(); c.arc(0, -30, 20, 0, 7); c.fill();
    c.fillStyle = b ?? '#FFD27A'; c.beginPath(); c.moveTo(0, -46); c.quadraticCurveTo(9, -28, 0, -20); c.quadraticCurveTo(-9, -28, 0, -46); c.fill();
    c.fillStyle = a; c.fillRect(-14, -16, 28, 62);
    c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(-9, -12, 5, 52);
  }) },
  sparkle: { label: 'Lấp lánh', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = a; spark(c, -6, 4, 36); c.fillStyle = b ?? a; spark(c, 30, -28, 13); spark(c, 28, 32, 9);
  }) },
  cake: { label: 'Bánh cưới', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = a; c.fillRect(-36, 14, 72, 30); c.fillRect(-26, -12, 52, 26); c.fillRect(-16, -32, 32, 20);
    c.fillStyle = 'rgba(0,0,0,.08)'; for (const [y, hw] of [[14, 36], [-12, 26], [-32, 16]] as const) c.fillRect(-hw, y, hw * 2, 4);
    c.fillStyle = b ?? W.rose; for (const [x, y, r] of [[-30, 14, 6], [24, -12, 6], [0, -36, 7], [-10, 44, 5]] as const) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
  }) },
  laurel: { label: 'Cành nguyệt quế', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.strokeStyle = a; c.fillStyle = a; c.lineWidth = 3;
    for (const s of [-1, 1]) { c.beginPath(); c.arc(0, 4, 38, Math.PI / 2 + s * .25, Math.PI / 2 + s * 2.4, s < 0); c.stroke();
      for (let k = 0; k < 7; k++) { const an = Math.PI / 2 + s * (.45 + k * .3), x = Math.cos(an) * 38, y = 4 + Math.sin(an) * 38; leafAt(c, x, y, 16, an + s * 2.2); } }
    c.fillStyle = b ?? a; heartPath(c, 0, 4, 9); c.fill();
  }) },
  polaroid: { label: 'Ảnh polaroid', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.rotate(-.08); c.shadowColor = 'rgba(0,0,0,.2)'; c.shadowBlur = 6; c.shadowOffsetY = 3;
    c.fillStyle = '#ffffff'; c.fillRect(-36, -44, 72, 88); c.shadowColor = 'transparent';
    c.fillStyle = a; c.fillRect(-29, -37, 58, 58);
    c.fillStyle = b ?? W.champagne; c.beginPath(); c.moveTo(-29, 21); c.lineTo(-8, -4); c.lineTo(6, 10); c.lineTo(16, 0); c.lineTo(29, 21); c.fill();
    c.fillStyle = 'rgba(255,255,255,.8)'; c.beginPath(); c.arc(14, -22, 6, 0, 7); c.fill();
  }) },
};
export default stickers;
