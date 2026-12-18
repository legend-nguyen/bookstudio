// "Tranh động" of the Tết theme, drawn at design size 980×596 and animated with t (seconds). Fireworks are paper
// sparkle bursts only (soft dots that bloom and fade); no explosions.
import { seeded } from '@bs/shared';
import { rrect, type Ctx2D } from '../../core/canvas';
import type { ArtDef } from '../types';
import { fibre } from '../love/backgrounds';
import { blot, vgrad } from '../wedding/backgrounds';
import { branch, cloud, flecks, flower5, lantern2d } from './backgrounds';
import { BRUSH, HAND, TT, bloom } from './palette';

const R = seeded(77);
const FALL = Array.from({ length: 70 }, () => [R(), R(), R(), R()] as const);
/** Tumbling petals over the whole art in the variant colour. */
const petals = (c: Ctx2D, w: number, h: number, t: number, n = FALL.length) => {
  const b = bloom();
  for (let i = 0; i < n; i++) { const [x, s, z, ph] = FALL[i]!, y = (z * h + t * (22 + s * 34)) % (h + 30) - 15, px = x * w + Math.sin(t * .9 + ph * 6) * 22;
    c.save(); c.translate(px, y); c.rotate(t * (1 + s) + ph * 6); c.scale(1, Math.abs(Math.sin(t * 2 + ph * 6)) * .7 + .3);
    c.fillStyle = i % 6 ? b.petal : b.deep; c.beginPath(); c.ellipse(0, 0, 5 + s * 5, 3.5 + s * 3, 0, 0, 7); c.fill(); c.restore(); }
};
/** Rounded red envelope (lì xì) at (x, y), size w×h, with a gold seal. */
const envelope = (c: Ctx2D, x: number, y: number, w: number, h: number, flap = 0) => {
  c.fillStyle = TT.red; rrect(c, x, y, w, h, w * .06); c.fill(); c.strokeStyle = TT.gold; c.lineWidth = 3; rrect(c, x + 6, y + 6, w - 12, h - 12, w * .04); c.stroke();
  c.save(); c.translate(x + w / 2, y); c.scale(1, Math.cos(flap * Math.PI)); c.fillStyle = flap > .5 ? '#E04B3E' : TT.redDeep; c.beginPath(); c.moveTo(-w / 2, 0); c.lineTo(0, h * .32); c.lineTo(w / 2, 0); c.fill(); c.restore();
};

const arts: Record<string, ArtDef> = {
  petalsFall: { label: 'Cánh hoa rơi', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#FFF6E6'], [1, '#FBE3C2']]); c.fillRect(0, 0, w, h); blot(c, w * .7, h * .3, 260, 'rgba(255,240,200,.5)');
    branch(c, -30, 60, 620, .22, 3, t); branch(c, w + 30, 120, 460, Math.PI - .35, 8, t); petals(c, w, h, t);
  } },
  lanternsSway: { label: 'Đèn lồng đung đưa', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#7E1A16'], [1, '#3B0E0C']]); c.fillRect(0, 0, w, h);
    c.strokeStyle = '#5A3A22'; c.lineWidth = 6; c.beginPath(); c.moveTo(0, 40); c.quadraticCurveTo(w / 2, 90, w, 40); c.stroke();
    [['Phúc', 150, 64], ['Lộc', 340, 80], ['An', 640, 80], ['Thọ', 830, 64]].forEach(([word, x, r], i) => { const xx = x as number, yy = 40 + Math.sin(xx / w * Math.PI) * 48;
      blot(c, xx, yy + 150, 170, 'rgba(255,170,80,.18)'); lantern2d(c, xx, yy, r as number, Math.sin(t * 1.2 + i * 1.3) * .07, word as string, BRUSH); });
    c.fillStyle = 'rgba(255,220,150,.8)'; for (let i = 0; i < 26; i++) { const [x, s, z] = FALL[i]!, k = Math.max(0, Math.sin(t * (1 + s) + z * 9)) ** 4; c.globalAlpha = k; c.beginPath(); c.arc(x * w, 380 + z * 200, 2 + s * 2, 0, 7); c.fill(); } c.globalAlpha = 1;
  } },
  paperFireworks: { label: 'Pháo hoa giấy lấp lánh', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#1C1F3A'], [1, '#3A2440']]); c.fillRect(0, 0, w, h);
    const cols = [TT.gold, '#FF8A80', TT.mai, TT.dao, '#FFFFFF'];
    for (let k = 0; k < 5; k++) { const p = (t * .32 + k * .21) % 1, cx = 140 + ((k * 197) % 700), cy = 120 + ((k * 89) % 220), rad = 40 + p * (90 + k * 8), a = Math.sin(p * Math.PI) ** .7;
      c.globalAlpha = a; c.fillStyle = cols[k]!;
      for (let i = 0; i < 22; i++) { const ang = i / 22 * Math.PI * 2 + k, dx = Math.cos(ang) * rad, dy = Math.sin(ang) * rad + p * p * 24; c.beginPath(); c.arc(cx + dx, cy + dy, 3.2 - p * 1.6, 0, 7); c.fill();
        c.beginPath(); c.arc(cx + dx * .62, cy + dy * .62, 1.6, 0, 7); c.fill(); } }
    c.globalAlpha = 1; c.fillStyle = '#120F1F'; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 70) c.lineTo(x, h - 70 - ((x * 13) % 40)); c.lineTo(w, h); c.fill(); // rooftops
    c.fillStyle = '#FFD27A'; for (let x = 40; x < w; x += 140) c.fillRect(x, h - 40, 10, 12);
  } },
  banhChungPot: { label: 'Nồi bánh chưng đêm ba mươi', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#2A1B14'], [1, '#4A2C1C']]); c.fillRect(0, 0, w, h);
    const px = w / 2, py = 360; blot(c, px, py + 120, 300, 'rgba(255,140,60,.35)');
    for (let i = 0; i < 7; i++) { const fx = px - 150 + i * 50, fh = 50 + Math.sin(t * 9 + i * 2) * 14 + (i % 2) * 18; c.fillStyle = i % 2 ? '#FFB547' : '#FF7A2E'; c.beginPath(); c.moveTo(fx - 22, py + 170); c.quadraticCurveTo(fx, py + 170 - fh * 1.6, fx + 22, py + 170); c.fill(); }
    c.fillStyle = '#6E6E70'; for (const dx of [-190, 150]) { rrect(c, px + dx, py + 140, 40, 70, 8); c.fill(); } // hearth bricks
    c.fillStyle = '#3A3A3C'; rrect(c, px - 170, py - 80, 340, 230, 30); c.fill(); c.fillStyle = '#56565A'; c.fillRect(px - 190, py - 96, 380, 26);
    c.fillStyle = '#4A7A30'; for (let i = 0; i < 4; i++) { c.save(); c.translate(px - 105 + i * 70, py - 104); c.rotate((i - 1.5) * .1); c.fillRect(-28, -18, 56, 30); c.strokeStyle = '#CDB57A'; c.lineWidth = 3; c.strokeRect(-28, -18, 56, 30); c.restore(); }
    for (let i = 0; i < 9; i++) { const p = (t * .25 + i / 9) % 1, sx = px - 120 + (i * 37) % 240 + Math.sin(t + i) * 18 * p; c.fillStyle = `rgba(255,255,255,${.28 * Math.sin(p * Math.PI)})`; c.beginPath(); c.arc(sx, py - 130 - p * 260, 20 + p * 50, 0, 7); c.fill(); }
    c.fillStyle = 'rgba(255,240,220,.85)'; c.font = `400 40px ${BRUSH}`; c.textAlign = 'center'; c.fillText('Thức canh nồi bánh', w / 2, 70); c.textAlign = 'left';
  } },
  luckyMoney: { label: 'Bao lì xì mở ra', draw(c, w, h, t) {
    fibre(c, w, h, '#FBE9CF', 41); flecks(c, w, h, 300, 3, .6);
    const p = (t * .25) % 1, open = Math.min(1, Math.max(0, (p - .15) / .3)), rise = Math.min(1, Math.max(0, (p - .4) / .3)), ex = w / 2 - 150, ey = 210;
    c.fillStyle = '#F2E2B8'; rrect(c, ex + 40, ey + 20 - rise * 130, 220, 150, 10); c.fill(); c.strokeStyle = '#B88A3A'; c.lineWidth = 2; rrect(c, ex + 52, ey + 32 - rise * 130, 196, 126, 8); c.stroke(); // card (no currency art)
    c.fillStyle = TT.ink; c.font = `400 34px ${BRUSH}`; c.textAlign = 'center'; c.fillText('An khang', w / 2, ey + 108 - rise * 130);
    envelope(c, ex, ey + 40, 300, 280, open); c.fillStyle = TT.gold; c.beginPath(); c.arc(w / 2, ey + 200, 46, 0, 7); c.fill(); c.fillStyle = TT.red; c.font = `400 40px ${BRUSH}`; c.fillText('Lộc', w / 2, ey + 214);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + t * .5, k = Math.max(0, Math.sin(t * 3 + i * 1.7)) ** 6, x = w / 2 + Math.cos(a) * 210, y = ey + 170 + Math.sin(a) * 140;
      c.globalAlpha = k; c.fillStyle = '#FFF1B0'; c.beginPath(); c.moveTo(x, y - 14); c.lineTo(x + 4, y); c.lineTo(x, y + 14); c.lineTo(x - 4, y); c.fill(); c.beginPath(); c.moveTo(x - 14, y); c.lineTo(x, y + 4); c.lineTo(x + 14, y); c.lineTo(x, y - 4); c.fill(); }
    c.globalAlpha = 1; c.textAlign = 'left';
  } },
  courtyardMorning: { label: 'Sân nhà sáng mùng Một', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h * .62, [[0, '#CFE7F2'], [1, '#FFF0D2']]); c.fillRect(0, 0, w, h * .62); blot(c, w * .2, h * .16, 90, 'rgba(255,246,200,.9)');
    c.fillStyle = '#B5563A'; c.beginPath(); c.moveTo(220, 250); c.lineTo(490, 120); c.lineTo(760, 250); c.fill(); c.fillStyle = '#F3E3C3'; c.fillRect(260, 250, 460, 140); // house
    c.fillStyle = TT.wood; c.fillRect(440, 290, 100, 100); c.fillStyle = TT.red; c.fillRect(415, 280, 18, 100); c.fillRect(547, 280, 18, 100);
    c.fillStyle = vgrad(c, h * .62, h, [[0, '#C46A47'], [1, '#9C4A30']]); c.fillRect(0, h * .62, w, h * .38);
    c.strokeStyle = 'rgba(90,40,20,.35)'; c.lineWidth = 2; for (let y = h * .62; y < h; y += 34) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); } for (let x = 0; x < w; x += 60) { c.beginPath(); c.moveTo(x, h * .62); c.lineTo(x + (x - w / 2) * .4, h); c.stroke(); }
    c.fillStyle = TT.jade; rrect(c, 110, 420, 90, 70, 10); c.fill(); branch(c, 155, 420, 180, -1.3, 4, t); branch(c, 155, 420, 150, -2.0, 6, t);
    c.fillStyle = '#7A3B22'; rrect(c, 790, 440, 80, 52, 8); c.fill(); c.fillStyle = TT.leaf; c.beginPath(); c.arc(830, 400, 58, 0, 7); c.fill();
    c.fillStyle = '#F28C1B'; for (let i = 0; i < 14; i++) { c.beginPath(); c.arc(830 + Math.cos(i * 2.4) * 44 * ((i % 3 + 1) / 3), 400 + Math.sin(i * 2.4) * 44 * ((i % 3 + 1) / 3), 6, 0, 7); c.fill(); }
    lantern2d(c, 300, 250, 26, Math.sin(t * 1.3) * .08); lantern2d(c, 680, 250, 26, Math.sin(t * 1.3 + 1) * .08); petals(c, w, h, t, 30);
  } },
  photoPlaceholder: { label: 'Khung ảnh trống', draw(c, w, h) {
    fibre(c, w, h, '#FBEFD9', 29); c.strokeStyle = 'rgba(198,40,40,.5)'; c.lineWidth = 4; c.setLineDash([18, 12]); rrect(c, 30, 30, w - 60, h - 60, 22); c.stroke(); c.setLineDash([]);
    c.strokeStyle = 'rgba(224,165,38,.6)'; cloud(c, w / 2, h / 2 - 40, 2); const b = bloom(); flower5(c, 90, 90, 30, b.petal, b.heart); flower5(c, w - 90, h - 90, 30, b.petal, b.heart, 1);
    c.fillStyle = TT.inkSoft; c.font = `400 44px ${HAND}`; c.textAlign = 'center'; c.fillText('Thả ảnh vào đây', w / 2, h / 2 + 110); c.textAlign = 'left';
  } },
};
export default arts;
