// Love stickers: drawn inside their box (w×h) on a 100-unit grid; a = main colour, b = second colour (may be undefined).
import type { Ctx2D } from '../../core/canvas';
import type { StickerDef } from '../types';
import { leafSprig } from './backgrounds';
import { L } from './palette';

const centered = (c: Ctx2D, w: number, h: number, f: () => void) => { const s = Math.min(w, h); c.save(); c.translate(w / 2, h / 2); c.scale(s / 100, s / 100); c.lineCap = c.lineJoin = 'round'; f(); c.restore(); };
const star5 = (c: Ctx2D, r: number) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, k = i % 2 ? r * .45 : r; c.lineTo(Math.cos(a) * k, Math.sin(a) * k); } c.closePath(); };

const stickers: Record<string, StickerDef> = {
  movieTicket: { label: 'Vé xem phim', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.rotate(-.12); c.fillStyle = a; c.beginPath(); c.moveTo(-44, -24); c.lineTo(44, -24); c.lineTo(44, -8); c.arc(44, 0, 8, -Math.PI / 2, Math.PI / 2, true); c.lineTo(44, 24); c.lineTo(-44, 24); c.lineTo(-44, 8); c.arc(-44, 0, 8, Math.PI / 2, -Math.PI / 2, true); c.closePath(); c.fill();
    c.strokeStyle = b ?? L.linen; c.lineWidth = 2; c.setLineDash([4, 4]); c.beginPath(); c.moveTo(18, -20); c.lineTo(18, 20); c.stroke(); c.setLineDash([]);
    c.fillStyle = b ?? L.linen; c.fillRect(-34, -10, 40, 5); c.fillRect(-34, 0, 30, 4); c.fillRect(-34, 9, 36, 4);
  }) },
  filmStrip: { label: 'Dải phim', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.rotate(.1); c.fillStyle = a; c.fillRect(-48, -22, 96, 44);
    c.fillStyle = b ?? L.oat; for (let x = -44; x < 44; x += 10) { c.fillRect(x, -19, 5, 4); c.fillRect(x, 15, 5, 4); }
    for (let k = 0; k < 3; k++) { c.fillRect(-44 + k * 30, -11, 26, 22); }
  }) },
  polaroid: { label: 'Ảnh polaroid', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.rotate(-.08); c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(-34, -38, 72, 84);
    c.fillStyle = '#FFFFFF'; c.fillRect(-37, -42, 72, 84);
    const g = c.createLinearGradient(0, -36, 0, 24); g.addColorStop(0, a); g.addColorStop(1, b ?? L.sage); c.fillStyle = g; c.fillRect(-31, -36, 60, 58);
  }) },
  washiTape: { label: 'Băng dính washi', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.rotate(-.3); c.globalAlpha = .85; c.fillStyle = a; c.beginPath(); c.moveTo(-48, -12);
    for (let y = -12; y <= 12; y += 4) c.lineTo(-48 + (y / 4 % 2 ? 3 : 0), y); for (let y = 12; y >= -12; y -= 4) c.lineTo(48 - (y / 4 % 2 ? 3 : 0), y); c.fill();
    c.fillStyle = b ?? 'rgba(255,255,255,.5)'; for (let x = -40; x < 44; x += 12) c.fillRect(x, -12, 5, 24); c.globalAlpha = 1;
  }) },
  handArrow: { label: 'Mũi tên vẽ tay', draw: (c, w, h, a) => centered(c, w, h, () => {
    c.strokeStyle = a; c.lineWidth = 4.5; c.beginPath(); c.moveTo(-42, 20); c.bezierCurveTo(-20, -30, 10, 30, 38, -16); c.stroke();
    c.beginPath(); c.moveTo(22, -18); c.lineTo(39, -17); c.lineTo(36, 0); c.stroke();
  }) },
  houseKey: { label: 'Chìa khoá nhà', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.rotate(-.5); c.strokeStyle = a; c.lineWidth = 7; c.beginPath(); c.arc(-26, 0, 16, 0, 7); c.stroke();
    c.fillStyle = a; c.fillRect(-10, -4, 54, 8); c.fillRect(30, 4, 6, 10); c.fillRect(40, 4, 5, 7);
    c.fillStyle = b ?? L.terracotta; c.beginPath(); c.moveTo(-26, -6); c.lineTo(-20, 0); c.lineTo(-26, 6); c.lineTo(-32, 0); c.fill(); // little house-shaped notch
  }) },
  coffeeCup: { label: 'Tách cà phê', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = a; c.beginPath(); c.moveTo(-30, -14); c.lineTo(26, -14); c.quadraticCurveTo(24, 26, 6, 28); c.lineTo(-10, 28); c.quadraticCurveTo(-28, 26, -30, -14); c.fill();
    c.strokeStyle = a; c.lineWidth = 6; c.beginPath(); c.arc(28, 2, 10, -1.4, 1.4); c.stroke();
    c.fillStyle = b ?? L.oak; c.beginPath(); c.ellipse(-2, 34, 40, 6, 0, 0, 7); c.fill();
    c.strokeStyle = L.warmGrey; c.lineWidth = 3; for (const x of [-14, 0, 14]) { c.beginPath(); c.moveTo(x, -22); c.bezierCurveTo(x - 6, -30, x + 6, -36, x, -44); c.stroke(); }
  }) },
  musicNote: { label: 'Nốt nhạc', draw: (c, w, h, a) => centered(c, w, h, () => {
    c.fillStyle = c.strokeStyle = a; c.lineWidth = 5; c.beginPath(); c.moveTo(-10, 26); c.lineTo(-10, -32); c.lineTo(30, -40); c.lineTo(30, 18); c.stroke();
    c.lineWidth = 8; c.beginPath(); c.moveTo(-10, -28); c.lineTo(30, -36); c.stroke();
    for (const [x, y] of [[-20, 28], [20, 20]] as const) { c.beginPath(); c.ellipse(x, y, 12, 9, -.4, 0, 7); c.fill(); }
  }) },
  moon: { label: 'Trăng khuyết', draw: (c, w, h, a) => centered(c, w, h, () => {
    c.fillStyle = a; c.beginPath(); c.moveTo(12, -40); c.bezierCurveTo(-48, -38, -48, 38, 12, 40); c.bezierCurveTo(-18, 26, -18, -26, 12, -40); c.fill();
  }) },
  smallPlant: { label: 'Chậu cây nhỏ', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.strokeStyle = a; c.lineWidth = 3; leafSprig(c, -6, 10, 46, -.3); leafSprig(c, 8, 10, 40, .35);
    c.fillStyle = b ?? L.terracotta; c.beginPath(); c.moveTo(-24, 8); c.lineTo(24, 8); c.lineTo(18, 44); c.lineTo(-18, 44); c.fill();
  }) },
  paperPlane: { label: 'Máy bay giấy', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = a; c.beginPath(); c.moveTo(-44, 0); c.lineTo(44, -26); c.lineTo(4, 30); c.closePath(); c.fill();
    c.fillStyle = b ?? 'rgba(0,0,0,.15)'; c.beginPath(); c.moveTo(44, -26); c.lineTo(-6, 8); c.lineTo(4, 30); c.fill();
    c.strokeStyle = L.warmGrey; c.lineWidth = 2; c.setLineDash([4, 5]); c.beginPath(); c.moveTo(-46, 10); c.quadraticCurveTo(-70, 30, -50, 44); c.stroke(); c.setLineDash([]);
  }) },
  doodleStar: { label: 'Ngôi sao vẽ tay', draw: (c, w, h, a) => centered(c, w, h, () => {
    c.strokeStyle = a; c.lineWidth = 4; star5(c, 40); c.stroke(); c.rotate(.08); c.scale(.95, .95); star5(c, 40); c.stroke();
  }) },
};
export default stickers;
