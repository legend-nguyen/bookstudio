// Winter stickers: drawn inside their box (w×h) on a 100-unit grid; a = main colour, b = second colour (may be undefined).
import type { Ctx2D } from '../../core/canvas';
import type { StickerDef } from '../types';
import { flake } from './backgrounds';
import { WN } from './palette';

const centered = (c: Ctx2D, w: number, h: number, f: () => void) => { const s = Math.min(w, h); c.save(); c.translate(w / 2, h / 2); c.scale(s / 100, s / 100); c.lineCap = c.lineJoin = 'round'; f(); c.restore(); };
const star5 = (c: Ctx2D, r: number) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, k = i % 2 ? r * .45 : r; c.lineTo(Math.cos(a) * k, Math.sin(a) * k); } c.closePath(); };
const dot = (c: Ctx2D, x: number, y: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
/** Holly leaf pointing along +x from the origin (scalloped edge). */
const leaf = (c: Ctx2D, len: number, rot: number) => {
  c.save(); c.rotate(rot); c.beginPath(); c.moveTo(0, 0);
  for (let k = 1; k <= 4; k++) c.quadraticCurveTo(len * (k - .5) / 4, -len * .12, len * k / 4, -len * (k < 4 ? .2 : 0));
  for (let k = 3; k >= 0; k--) c.quadraticCurveTo(len * (k + .5) / 4, len * .12, len * k / 4, k ? len * .2 : 0);
  c.fill(); c.restore();
};

const stickers: Record<string, StickerDef> = {
  snowflake: { label: 'Bông tuyết', draw: (c, w, h, a, _b, t) => centered(c, w, h, () => { c.strokeStyle = a; c.lineWidth = 6; flake(c, 0, 0, 44, t * .3); }) },
  holly: { label: 'Lá nhựa ruồi', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = a; leaf(c, 46, -2.7); leaf(c, 46, -.45); const r = b ?? WN.berry; dot(c, -4, 6, 9, r); dot(c, 9, 4, 9, r); dot(c, 2, 16, 9, r);
    c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.arc(-6, 3, 2.5, 0, 7); c.arc(7, 1, 2.5, 0, 7); c.fill();
  }) },
  ornament: { label: 'Quả châu', draw: (c, w, h, a, b, t) => centered(c, w, h, () => {
    c.rotate(Math.sin(t * 1.5) * .08); c.strokeStyle = WN.inkSoft; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -48); c.lineTo(0, -34); c.stroke();
    c.fillStyle = WN.gold; c.fillRect(-9, -36, 18, 10); dot(c, 0, 6, 34, a);
    c.strokeStyle = b ?? WN.gold; c.lineWidth = 5; c.beginPath(); c.moveTo(-32, 0); c.quadraticCurveTo(0, 12, 32, 0); c.stroke(); c.beginPath(); c.moveTo(-30, 14); c.quadraticCurveTo(0, 26, 30, 14); c.stroke();
    c.fillStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.ellipse(-12, -8, 7, 11, .5, 0, 7); c.fill();
  }) },
  gift: { label: 'Hộp quà', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    const r = b ?? WN.gold; c.fillStyle = a; c.fillRect(-34, -10, 68, 50); c.fillRect(-40, -24, 80, 16); c.fillStyle = r; c.fillRect(-6, -24, 12, 64);
    c.strokeStyle = r; c.lineWidth = 7; c.beginPath(); c.ellipse(-14, -32, 13, 8, -.4, 0, 7); c.ellipse(14, -32, 13, 8, .4, 0, 7); c.stroke();
  }) },
  candyCane: { label: 'Kẹo gậy', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.rotate(.25); const path = () => { c.beginPath(); c.moveTo(8, 46); c.lineTo(8, -20); c.arc(-8, -20, 16, 0, Math.PI, true); };
    c.lineWidth = 15; c.strokeStyle = b ?? '#FFFFFF'; path(); c.stroke(); c.strokeStyle = a; c.lineWidth = 15; c.setLineDash([8, 9]); path(); c.stroke(); c.setLineDash([]);
  }) },
  star: { label: 'Ngôi sao', draw: (c, w, h, a, _b, t) => centered(c, w, h, () => {
    c.globalAlpha = .3 + .15 * Math.sin(t * 2); dot(c, 0, 0, 46, a); c.globalAlpha = 1; c.fillStyle = a; star5(c, 40); c.fill();
    c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.moveTo(0, -40); c.lineTo(0, 0); c.lineTo(-38, -12); c.closePath(); c.fill();
  }) },
  mitten: { label: 'Găng tay len', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.rotate(-.15); c.fillStyle = a; c.beginPath(); c.moveTo(-22, 26); c.lineTo(-24, -14); c.quadraticCurveTo(-24, -44, 4, -44); c.quadraticCurveTo(28, -44, 26, -10); c.lineTo(24, 26); c.fill();
    c.beginPath(); c.ellipse(-28, -4, 10, 18, -.5, 0, 7); c.fill();
    c.fillStyle = b ?? WN.snow; c.fillRect(-27, 24, 54, 20); c.fillStyle = 'rgba(0,0,0,.12)'; for (let x = -24; x < 26; x += 7) c.fillRect(x, 24, 2, 20);
    c.strokeStyle = b ?? WN.snow; c.lineWidth = 3; flake(c, 2, -12, 12);
  }) },
  gingerbread: { label: 'Bánh gừng', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = a; dot(c, 0, -28, 17, a); c.beginPath(); c.roundRect(-18, -14, 36, 40, 10); c.fill();
    for (const s of [-1, 1]) { c.save(); c.translate(s * 16, -6); c.rotate(s * .6); c.beginPath(); c.roundRect(-8, -6, s * 34, 14, 7); c.fill(); c.restore(); c.beginPath(); c.roundRect(s * 4 - (s < 0 ? 16 : 0), 18, 16, 30, 8); c.fill(); }
    const ic = b ?? '#FFFFFF'; dot(c, -6, -31, 2.5, ic); dot(c, 6, -31, 2.5, ic); c.strokeStyle = ic; c.lineWidth = 2.5; c.beginPath(); c.arc(0, -26, 7, .3, Math.PI - .3); c.stroke();
    dot(c, 0, -4, 3, WN.berry); dot(c, 0, 8, 3, WN.pine);
    c.beginPath(); for (const s of [-1, 1]) { c.moveTo(s * 34, -8); c.quadraticCurveTo(s * 38, -2, s * 34, 4); c.moveTo(s * 10, 44); c.quadraticCurveTo(s * 14, 40, s * 18, 44); } c.stroke();
  }) },
  bell: { label: 'Chuông', draw: (c, w, h, a, b, t) => centered(c, w, h, () => {
    c.translate(0, -36); c.rotate(Math.sin(t * 4) * .18); c.fillStyle = a;
    c.beginPath(); c.moveTo(-34, 56); c.quadraticCurveTo(-30, 40, -26, 14); c.quadraticCurveTo(-22, 0, 0, 0); c.quadraticCurveTo(22, 0, 26, 14); c.quadraticCurveTo(30, 40, 34, 56); c.closePath(); c.fill();
    dot(c, 0, 62, 8, a); c.fillStyle = b ?? WN.berry; c.beginPath(); c.ellipse(-10, -4, 14, 7, -.4, 0, 7); c.ellipse(10, -4, 14, 7, .4, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(-16, 14, 6, 30);
  }) },
  snowman: { label: 'Người tuyết', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    dot(c, 0, 24, 24, WN.snow); dot(c, 0, -14, 18, WN.snow); c.strokeStyle = 'rgba(42,37,34,.25)'; c.lineWidth = 2; c.beginPath(); c.arc(0, 24, 24, 0, 7); c.moveTo(18, -14); c.arc(0, -14, 18, 0, 7); c.stroke();
    c.fillStyle = WN.ink; c.fillRect(-14, -36, 28, 6); c.fillRect(-10, -52, 20, 18); c.fillStyle = a; c.fillRect(-18, 0, 36, 7); c.fillRect(6, 2, 8, 18);
    dot(c, -6, -18, 2.4, WN.ink); dot(c, 6, -18, 2.4, WN.ink); c.fillStyle = b ?? '#E07A2E'; c.beginPath(); c.moveTo(0, -13); c.lineTo(14, -10); c.lineTo(0, -9); c.fill();
    dot(c, 0, 18, 2.6, WN.ink); dot(c, 0, 30, 2.6, WN.ink);
  }) },
  pineSprig: { label: 'Cành thông', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.rotate(-.5); c.strokeStyle = b ?? WN.wood; c.lineWidth = 4; c.beginPath(); c.moveTo(-44, 0); c.lineTo(44, 0); c.stroke(); c.strokeStyle = a; c.lineWidth = 3;
    for (let x = -38; x < 42; x += 6) for (const s of [-1, 1]) { const l = 18 - Math.abs(x) * .12; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + 8, s * l); c.stroke(); }
  }) },
  cocoa: { label: 'Cốc ca cao', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = a; c.beginPath(); c.roundRect(-30, -14, 52, 54, [4, 4, 14, 14]); c.fill(); c.strokeStyle = a; c.lineWidth = 8; c.beginPath(); c.arc(24, 10, 12, -1.3, 1.3); c.stroke();
    c.fillStyle = '#5A3424'; c.fillRect(-27, -14, 46, 6); c.fillStyle = b ?? '#FFFDF8'; c.beginPath(); c.roundRect(-20, -24, 14, 12, 3); c.roundRect(-2, -22, 14, 12, 3); c.fill();
    c.strokeStyle = 'rgba(120,110,100,.45)'; c.lineWidth = 3; for (const x of [-12, 6]) { c.beginPath(); c.moveTo(x, -30); c.bezierCurveTo(x - 8, -38, x + 8, -42, x, -50); c.stroke(); }
  }) },
};
export default stickers;
