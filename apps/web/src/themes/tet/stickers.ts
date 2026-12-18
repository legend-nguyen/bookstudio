// Tết stickers: drawn inside their box (w×h) on a 100-unit grid; a = main colour, b = second colour (may be undefined).
// Words (Phúc · Lộc · An) are Quốc ngữ in the brush font.
import type { Ctx2D } from '../../core/canvas';
import type { StickerDef } from '../types';
import { flower5, lantern2d } from './backgrounds';
import { BLOOM, BRUSH, TT } from './palette';

const centered = (c: Ctx2D, w: number, h: number, f: () => void) => { const s = Math.min(w, h); c.save(); c.translate(w / 2, h / 2); c.scale(s / 100, s / 100); c.lineCap = c.lineJoin = 'round'; f(); c.restore(); };
const dot = (c: Ctx2D, x: number, y: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
/** A word on a round seal (gold ring, colour a, word in b). */
const seal = (word: string): StickerDef['draw'] => (c, w, h, a, b) => centered(c, w, h, () => {
  dot(c, 0, 0, 46, a); c.strokeStyle = b ?? TT.gold; c.lineWidth = 4; c.beginPath(); c.arc(0, 0, 40, 0, 7); c.stroke();
  c.fillStyle = b ?? TT.gold; c.font = `400 44px ${BRUSH}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  let s = 44; while (c.measureText(word).width > 70 && s > 20) { s -= 2; c.font = `400 ${s}px ${BRUSH}`; } c.fillText(word, 0, 3);
});
const blossom = (k: 'mai' | 'dao'): StickerDef['draw'] => (c, w, h, a, b, t) => centered(c, w, h, () => { c.rotate(Math.sin(t * .8) * .05); flower5(c, 0, 0, 44, a, b ?? BLOOM[k].heart); });

const stickers: Record<string, StickerDef> = {
  maiFlower: { label: 'Hoa mai', draw: blossom('mai') },
  daoFlower: { label: 'Hoa đào', draw: blossom('dao') },
  lixi: { label: 'Bao lì xì', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = a; c.beginPath(); c.roundRect(-30, -44, 60, 88, 6); c.fill(); c.strokeStyle = b ?? TT.gold; c.lineWidth = 3; c.beginPath(); c.roundRect(-25, -39, 50, 78, 4); c.stroke();
    c.fillStyle = 'rgba(0,0,0,.15)'; c.beginPath(); c.moveTo(-30, -40); c.lineTo(0, -18); c.lineTo(30, -40); c.fill(); dot(c, 0, -14, 11, b ?? TT.gold); dot(c, 0, -14, 5, a);
    c.fillStyle = b ?? TT.gold; c.font = `400 22px ${BRUSH}`; c.textAlign = 'center'; c.fillText('Lộc', 0, 22);
  }) },
  banhChung: { label: 'Bánh chưng', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.rotate(-.08); c.fillStyle = a; c.beginPath(); c.roundRect(-38, -38, 76, 76, 8); c.fill(); c.fillStyle = 'rgba(255,255,255,.12)'; c.fillRect(-32, -32, 64, 20);
    c.strokeStyle = b ?? '#CDB57A'; c.lineWidth = 4; for (const k of [-13, 13]) { c.beginPath(); c.moveTo(k, -40); c.lineTo(k, 40); c.moveTo(-40, k); c.lineTo(40, k); c.stroke(); }
  }) },
  lantern: { label: 'Đèn lồng', draw: (c, w, h, _a, _b, t) => centered(c, w, h, () => lantern2d(c, 0, -48, 30, Math.sin(t * 1.4) * .08)) },
  paperFirecracker: { label: 'Pháo giấy', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.strokeStyle = b ?? TT.gold; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -48); c.lineTo(0, 44); c.stroke();
    for (let k = 0; k < 6; k++) for (const s of [-1, 1]) { c.save(); c.translate(0, -36 + k * 14); c.rotate(s * 1.0); c.fillStyle = a; c.fillRect(-5, 2, 10, 26); c.fillStyle = b ?? TT.gold; c.fillRect(-5, 24, 10, 4); c.restore(); }
  }) },
  kumquat: { label: 'Quả quất', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = b ?? TT.leaf; c.beginPath(); c.ellipse(16, -30, 22, 9, -.5, 0, 7); c.fill(); dot(c, -4, 8, 36, a); dot(c, -16, -4, 8, 'rgba(255,255,255,.35)'); dot(c, -2, -26, 3, '#5A3A22');
  }) },
  watermelon: { label: 'Dưa hấu', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = b ?? '#2F5D1F'; c.beginPath(); c.arc(0, -8, 48, 0, Math.PI); c.fill(); c.fillStyle = '#E4F0BE'; c.beginPath(); c.arc(0, -8, 41, 0, Math.PI); c.fill();
    c.fillStyle = a; c.beginPath(); c.arc(0, -8, 36, 0, Math.PI); c.fill(); for (const [x, y] of [[-18, 4], [0, 12], [18, 4], [-8, 22], [10, 24]] as const) { c.fillStyle = '#2A1A12'; c.beginPath(); c.ellipse(x, y, 2.5, 4, 0, 0, 7); c.fill(); }
  }) },
  teaCup: { label: 'Chén trà', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = a; c.beginPath(); c.moveTo(-34, -8); c.lineTo(34, -8); c.quadraticCurveTo(30, 34, 0, 36); c.quadraticCurveTo(-30, 34, -34, -8); c.fill(); c.fillStyle = b ?? '#9C6A28'; c.beginPath(); c.ellipse(0, -8, 34, 7, 0, 0, 7); c.fill();
    c.fillStyle = a; c.beginPath(); c.ellipse(0, 38, 44, 7, 0, 0, 7); c.fill(); c.strokeStyle = 'rgba(140,120,100,.45)'; c.lineWidth = 3; for (const x of [-10, 8]) { c.beginPath(); c.moveTo(x, -20); c.bezierCurveTo(x - 8, -30, x + 8, -36, x, -46); c.stroke(); }
  }) },
  wordPhuc: { label: 'Chữ Phúc', draw: seal('Phúc') },
  wordLoc: { label: 'Chữ Lộc', draw: seal('Lộc') },
  wordAn: { label: 'Chữ An', draw: seal('An') },
};
export default stickers;
