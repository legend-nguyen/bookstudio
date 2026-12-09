// Sea stickers: drawn inside their box (w×h); a = main colour, b = second colour (may be undefined → a).
import type { Ctx2D } from '../../core/canvas';
import type { StickerDef } from '../types';
import { SEA } from './palette';

const centered = (c: Ctx2D, w: number, h: number, f: () => void) => { const s = Math.min(w, h); c.save(); c.translate(w / 2, h / 2); c.scale(s / 100, s / 100); f(); c.restore(); };
const star = (c: Ctx2D, ro: number, ri: number, n = 5) => { c.beginPath(); for (let i = 0; i <= n * 2; i++) { const r = i % 2 ? ri : ro, an = i / (n * 2) * Math.PI * 2 - Math.PI / 2; c.lineTo(Math.cos(an) * r, Math.sin(an) * r); } c.closePath(); };

const stickers: Record<string, StickerDef> = {
  shell: { label: 'Vỏ sò', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = a; c.beginPath(); c.moveTo(-10, 40); c.lineTo(-14, 30);
    for (let i = 0; i <= 28; i++) { const an = Math.PI * (1.12 + i / 28 * .76), r = 44 + 4 * Math.abs(Math.sin(i / 28 * Math.PI * 7)); c.lineTo(Math.cos(an) * r, 26 + Math.sin(an) * r); }
    c.lineTo(14, 30); c.lineTo(10, 40); c.closePath(); c.fill();
    c.strokeStyle = b ?? a; c.lineWidth = 3.5; c.lineCap = 'round'; c.globalAlpha *= .8;
    for (let k = 0; k <= 6; k++) { const an = Math.PI * (1.18 + k / 6 * .64); c.beginPath(); c.moveTo(0, 30); c.lineTo(Math.cos(an) * 42, 26 + Math.sin(an) * 42); c.stroke(); }
  }) },
  starfish: { label: 'Sao biển', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = a; c.strokeStyle = a; c.lineWidth = 12; c.lineJoin = 'round'; star(c, 42, 17); c.fill(); c.stroke();
    c.fillStyle = b ?? a; for (let k = 0; k < 5; k++) for (const d of [12, 26]) { const an = k / 5 * Math.PI * 2 - Math.PI / 2; c.beginPath(); c.arc(Math.cos(an) * d, Math.sin(an) * d, 3.2, 0, 7); c.fill(); }
  }) },
  anchor: { label: 'Mỏ neo', draw: (c, w, h, a) => centered(c, w, h, () => {
    c.strokeStyle = a; c.fillStyle = a; c.lineWidth = 9; c.lineCap = 'round';
    c.beginPath(); c.arc(0, -36, 9, 0, 7); c.stroke();
    c.beginPath(); c.moveTo(0, -27); c.lineTo(0, 42); c.moveTo(-22, -12); c.lineTo(22, -12); c.stroke();
    c.beginPath(); c.arc(0, 8, 36, Math.PI * .15, Math.PI * .85); c.stroke();
    [[-1, Math.PI * .85], [1, Math.PI * .15]].forEach(([s, an]) => { const x = Math.cos(an!) * 36, y = 8 + Math.sin(an!) * 36; c.beginPath(); c.moveTo(x - s! * 2, y - 14); c.lineTo(x + s! * 12, y - 4); c.lineTo(x - s! * 2, y + 6); c.fill(); });
  }) },
  palm: { label: 'Cây dừa', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.strokeStyle = b ?? a; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(6, 46); c.quadraticCurveTo(14, 4, -4, -24); c.stroke();
    c.fillStyle = a; for (let k = 0; k < 6; k++) { c.save(); c.translate(-4, -26); c.rotate(-Math.PI + k * Math.PI / 5 - .1); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(22, -14, 46, 8); c.quadraticCurveTo(22, -2, 0, 0); c.fill(); c.restore(); }
    c.fillStyle = '#6b4a2a'; [[-9, -20], [2, -18]].forEach(([x, y]) => { c.beginPath(); c.arc(x!, y!, 6, 0, 7); c.fill(); });
  }) },
  wave: { label: 'Con sóng', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = a; c.beginPath(); c.moveTo(-48, 34); c.bezierCurveTo(-46, -10, -10, -44, 24, -36); c.bezierCurveTo(48, -30, 50, -4, 30, 4); c.bezierCurveTo(16, 10, 6, -6, 18, -12); c.bezierCurveTo(-6, -14, -22, 10, -10, 34); c.closePath(); c.fill();
    c.strokeStyle = b ?? a; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.moveTo(-48, 40); for (let x = -48; x <= 48; x += 4) c.lineTo(x, 40 + Math.sin(x * .2) * 4); c.stroke();
    c.fillStyle = '#ffffff'; [[30, -38, 5], [40, -30, 4], [22, -44, 3]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x!, y!, r!, 0, 7); c.fill(); });
  }) },
  sun: { label: 'Mặt trời', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = b ?? a; for (let k = 0; k < 10; k++) { c.rotate(Math.PI / 5); c.beginPath(); c.moveTo(-7, -34); c.lineTo(0, -50); c.lineTo(7, -34); c.fill(); }
    c.fillStyle = a; c.beginPath(); c.arc(0, 0, 30, 0, 7); c.fill();
    c.strokeStyle = SEA.ink; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.arc(0, 4, 12, .3, Math.PI - .3); c.stroke();
    c.fillStyle = SEA.ink; c.beginPath(); c.arc(-10, -6, 3, 0, 7); c.arc(10, -6, 3, 0, 7); c.fill();
  }) },
  ticket: { label: 'Vé tàu', draw: (c, w, h, a, b) => {
    const r = Math.min(w, h) * .14; c.fillStyle = a; c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, h / 2 - r); c.arc(w, h / 2, r, -Math.PI / 2, Math.PI / 2, true); c.lineTo(w, h); c.lineTo(0, h); c.lineTo(0, h / 2 + r); c.arc(0, h / 2, r, Math.PI / 2, -Math.PI / 2, true); c.closePath(); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = Math.max(2, h * .03); c.setLineDash([h * .06, h * .05]); c.beginPath(); c.moveTo(w * .72, h * .08); c.lineTo(w * .72, h * .92); c.stroke(); c.setLineDash([]);
    c.fillStyle = b ?? a; c.fillRect(w * .08, h * .62, w * .56, h * .12);
    c.fillStyle = '#ffffff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${h * .3}px "Baloo 2"`; c.fillText('VÉ', w * .36, h * .36);
    c.font = `700 ${h * .16}px "JetBrains Mono"`; c.save(); c.translate(w * .86, h / 2); c.rotate(-Math.PI / 2); c.fillText('2026', 0, 0); c.restore(); c.textAlign = 'left';
  } },
  compass: { label: 'La bàn', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(0, 0, 44, 0, 7); c.fill(); c.strokeStyle = a; c.lineWidth = 8; c.stroke();
    c.lineWidth = 2; for (let k = 0; k < 16; k++) { const an = k / 16 * Math.PI * 2, r0 = k % 4 ? 34 : 30; c.beginPath(); c.moveTo(Math.cos(an) * r0, Math.sin(an) * r0); c.lineTo(Math.cos(an) * 38, Math.sin(an) * 38); c.stroke(); }
    c.rotate(.5); c.fillStyle = b ?? a; c.beginPath(); c.moveTo(0, -30); c.lineTo(8, 0); c.lineTo(-8, 0); c.fill();
    c.fillStyle = SEA.ink; c.beginPath(); c.moveTo(0, 30); c.lineTo(8, 0); c.lineTo(-8, 0); c.fill();
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(0, 0, 4, 0, 7); c.fill();
  }) },
  fish: { label: 'Cá nhỏ', draw: (c, w, h, a, b) => centered(c, w, h, () => {
    c.fillStyle = a; c.beginPath(); c.moveTo(28, -2); c.lineTo(48, -22); c.lineTo(46, 20); c.closePath(); c.fill();
    c.beginPath(); c.ellipse(-6, 0, 38, 26, 0, 0, 7); c.fill();
    c.save(); c.beginPath(); c.ellipse(-6, 0, 38, 26, 0, 0, 7); c.clip(); c.fillStyle = b ?? a; c.fillRect(-14, -30, 9, 60); c.fillRect(6, -30, 9, 60); c.restore();
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(-26, -6, 7, 0, 7); c.fill(); c.fillStyle = SEA.ink; c.beginPath(); c.arc(-27, -6, 3.5, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 2.5; [[-40, -34, 4], [-48, -46, 3]].forEach(([x, y, r]) => { c.beginPath(); c.arc(x!, y!, r!, 0, 7); c.stroke(); });
  }) },
  gull: { label: 'Hải âu', draw: (c, w, h, a) => centered(c, w, h, () => {
    c.strokeStyle = a; c.lineWidth = 8; c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(-46, -6); c.quadraticCurveTo(-24, -30, 0, 4); c.quadraticCurveTo(24, -30, 46, -6); c.stroke();
  }) },
};
export default stickers;
