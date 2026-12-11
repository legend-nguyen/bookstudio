// "Tranh động" of the love theme, drawn at design size 980×596 and animated with t (seconds).
import { seeded } from '@bs/shared';
import { rrect, type Ctx2D } from '../../core/canvas';
import type { ArtDef } from '../types';
import { blot, vgrad } from '../wedding/backgrounds';
import { fibre } from './backgrounds';
import { HAND, L } from './palette';

const R = seeded(71);
const DROPS = Array.from({ length: 55 }, () => [R(), R(), R()] as const);
const BOKEH = Array.from({ length: 26 }, () => [R(), R(), R(), R()] as const);
const room = (c: Ctx2D, w: number, h: number) => { c.fillStyle = vgrad(c, 0, h, [[0, '#EFE7DA'], [1, '#E2D5C2']]); c.fillRect(0, 0, w, h); };
/** Two hands meeting, as one continuous line (left hand from the left edge, right hand from the right). */
const HANDS: [number, number][] = [[40, 420], [200, 400], [330, 360], [400, 330], [440, 300], [470, 290], [482, 300], [470, 318], [440, 330], [470, 332], [486, 344], [470, 356],
  [436, 356], [466, 364], [478, 378], [462, 388], [430, 382], [418, 392], [440, 404], [490, 300], [500, 276], [520, 280], [516, 300], [498, 316], [520, 318], [540, 330],
  [524, 342], [550, 346], [560, 360], [540, 372], [570, 380], [580, 400], [560, 410], [520, 400], [600, 420], [680, 400], [800, 380], [940, 360]];
const SEG = HANDS.slice(1).map(([x, y], i) => Math.hypot(x - HANDS[i]![0], y - HANDS[i]![1])), LEN = SEG.reduce((a, b) => a + b);

const arts: Record<string, ArtDef> = {
  vinyl: { label: 'Đĩa than quay', draw(c, w, h, t) {
    room(c, w, h); const cx = w * .45, cy = h * .52, r = 230;
    c.fillStyle = L.oak; rrect(c, cx - 290, cy - 260, 640, 520, 28); c.fill();
    c.save(); c.translate(cx, cy); c.rotate(t * 1.2);
    c.fillStyle = '#1C1A19'; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.06)'; c.lineWidth = 1; for (let k = 90; k < r; k += 7) { c.beginPath(); c.arc(0, 0, k, 0, 7); c.stroke(); }
    c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 10; c.beginPath(); c.arc(0, 0, r * .75, -.5, .1); c.stroke(); // sheen
    c.fillStyle = L.terracotta; c.beginPath(); c.arc(0, 0, 76, 0, 7); c.fill(); c.fillStyle = L.linen; c.fillRect(-30, -4, 60, 8);
    c.fillStyle = '#EDE6DA'; c.beginPath(); c.arc(0, 0, 7, 0, 7); c.fill(); c.restore();
    c.strokeStyle = '#BDB6AC'; c.lineWidth = 10; c.lineCap = 'round'; c.beginPath(); c.moveTo(cx + 300, cy - 210); c.lineTo(cx + 290, cy - 40); c.lineTo(cx + 150, cy + 80); c.stroke();
    c.fillStyle = '#8C8279'; c.beginPath(); c.arc(cx + 300, cy - 210, 26, 0, 7); c.fill(); c.fillStyle = L.ink; c.fillRect(cx + 130, cy + 70, 34, 22);
  } },
  coffeeSteam: { label: 'Cà phê bốc khói', draw(c, w, h, t) {
    room(c, w, h); c.fillStyle = L.oak; c.fillRect(0, h * .72, w, h * .28);
    const cx = w / 2, cy = h * .72;
    c.fillStyle = 'rgba(0,0,0,.08)'; c.beginPath(); c.ellipse(cx, cy + 6, 170, 26, 0, 0, 7); c.fill();
    c.fillStyle = L.terracotta; c.beginPath(); c.moveTo(cx - 110, cy - 190); c.lineTo(cx + 110, cy - 190); c.quadraticCurveTo(cx + 105, cy, cx + 70, cy); c.lineTo(cx - 70, cy); c.quadraticCurveTo(cx - 105, cy, cx - 110, cy - 190); c.fill();
    c.strokeStyle = L.terracotta; c.lineWidth = 22; c.beginPath(); c.arc(cx + 118, cy - 110, 46, -1.3, 1.3); c.stroke();
    c.fillStyle = '#4A3426'; c.beginPath(); c.ellipse(cx, cy - 190, 110, 16, 0, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 9; c.lineCap = 'round';
    for (let k = 0; k < 3; k++) { const ph = (t * .4 + k / 3) % 1; c.globalAlpha = Math.sin(ph * Math.PI) * .8; c.beginPath();
      for (let y = 0; y < 150; y += 6) c.lineTo(cx - 40 + k * 40 + Math.sin(y * .05 + t * 2 + k) * 14, cy - 210 - ph * 60 - y); c.stroke(); }
    c.globalAlpha = 1;
  } },
  curtainBreeze: { label: 'Rèm bay trong gió', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#CFD9DF'], [.65, '#F6E2C8'], [1, '#F2CFA8']]); c.fillRect(0, 0, w, h);
    blot(c, w * .3, h * .35, 200, 'rgba(255,230,190,.9)');
    c.fillStyle = L.oak; c.fillRect(0, 0, w, 18); c.fillRect(0, h - 40, w, 40); c.fillRect(w / 2 - 8, 0, 16, h);
    for (const [x0, s] of [[0, 1], [w, -1]] as const) for (let k = 0; k < 4; k++) {
      c.fillStyle = `rgba(247,243,236,${.45 + k * .1})`; c.beginPath(); c.moveTo(x0, 18);
      const W0 = 120 + k * 50; c.lineTo(x0 + s * W0, 18);
      for (let y = 18; y <= h - 40; y += 12) c.lineTo(x0 + s * (W0 + Math.sin(y * .015 + t * 1.2 + k) * 22 * (y / h) + (y / h) ** 2 * 60 * Math.sin(t * .7 + k * .5)), y);
      c.lineTo(x0, h - 40); c.fill();
    }
  } },
  rainWindow: { label: 'Mưa trên kính', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, '#262B3A'], [1, L.night]]); c.fillRect(0, 0, w, h);
    BOKEH.forEach(([a, b, r, k]) => blot(c, a * w, h * (.35 + b * .6), 20 + r * 50, ['rgba(255,217,160,.55)', 'rgba(201,139,107,.5)', 'rgba(200,210,230,.35)'][Math.floor(k * 3)]!, .6 + .4 * Math.sin(t + k * 9)));
    c.fillStyle = 'rgba(220,230,245,.55)';
    DROPS.forEach(([a, b, v]) => { const x = a * w, y = ((b * h + t * (20 + v * 80)) % (h + 40)) - 20, r = 3 + v * 4;
      c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.fillRect(x - .7, y - r * 6, 1.4, r * 6); });
    c.strokeStyle = '#3B3633'; c.lineWidth = 16; c.strokeRect(8, 8, w - 16, h - 16); c.beginPath(); c.moveTo(w / 2, 0); c.lineTo(w / 2, h); c.stroke();
  } },
  filmRoll: { label: 'Cuộn phim trôi', draw(c, w, h, t) {
    room(c, w, h); const y0 = h * .25, fh = h * .5, fw = 230, off = (t * 40) % (fw + 20);
    c.fillStyle = '#1E1C1B'; c.fillRect(0, y0 - 34, w, fh + 68);
    c.fillStyle = '#EFE7DA'; for (let x = -off; x < w; x += 26) { rrect(c, x, y0 - 24, 14, 12, 3); c.fill(); rrect(c, x, y0 + fh + 12, 14, 12, 3); c.fill(); }
    const tones: [string, string][] = [[L.oak, L.terracotta], [L.sage, '#D5DCC6'], ['#E9C9A8', L.warmGrey], [L.terracotta, L.oat], ['#6F7D5C', L.oak]];
    for (let i = -1, x = -off; x < w; i++, x += fw + 20) { const [a, b] = tones[((i % 5) + 5) % 5]!;
      c.fillStyle = vgrad(c, y0, y0 + fh, [[0, a], [1, b]]); rrect(c, x + 10, y0, fw, fh, 6); c.fill();
      c.fillStyle = 'rgba(46,42,39,.25)'; c.beginPath(); c.arc(x + 10 + fw * .5, y0 + fh * .45, fh * .16, 0, 7); c.fill(); }
  } },
  handsLine: { label: 'Hai bàn tay (nét liền)', draw(c, w, h, t) {
    fibre(c, w, h, L.linen, 23);
    const k = Math.min(1, (t % 7) / 5) * LEN; // draw for 5 s, hold, loop
    c.strokeStyle = L.ink; c.lineWidth = 4; c.lineCap = c.lineJoin = 'round'; c.beginPath(); c.moveTo(...HANDS[0]!);
    let acc = 0;
    for (let i = 1; i < HANDS.length && acc < k; i++) { const s = SEG[i - 1]!, f = Math.min(1, (k - acc) / s), [x0, y0] = HANDS[i - 1]!, [x1, y1] = HANDS[i]!; c.lineTo(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f); acc += s; }
    c.stroke();
    c.fillStyle = L.terracotta; c.globalAlpha = Math.max(0, Math.min(1, (t % 7 - 5) * 2)); c.beginPath(); c.arc(492, 250, 8, 0, 7); c.fill(); c.globalAlpha = 1;
  } },
  songCover: { label: 'Bìa bài hát', draw(c, w, h, t) {
    c.fillStyle = vgrad(c, 0, h, [[0, L.oat], [1, '#E3B79C']]); c.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h / 2, r = h * .42;
    c.save(); c.translate(cx, cy); c.rotate(t * .3);
    const g = c.createLinearGradient(-r, -r, r, r); g.addColorStop(0, L.terracotta); g.addColorStop(.5, L.oak); g.addColorStop(1, L.sage);
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, r, 0, 7); c.fill();
    c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = 2; for (let k = r * .3; k < r; k += 14) { c.beginPath(); c.arc(0, 0, k, 0, 7); c.stroke(); }
    c.restore(); c.fillStyle = L.linen; c.beginPath(); c.arc(cx, cy, r * .12, 0, 7); c.fill();
  } },
  photoPlaceholder: { label: 'Khung ảnh trống', draw(c, w, h) {
    fibre(c, w, h, '#EFE8DC', 29); c.strokeStyle = 'rgba(140,130,121,.5)'; c.lineWidth = 4; c.setLineDash([18, 12]); rrect(c, 30, 30, w - 60, h - 60, 22); c.stroke(); c.setLineDash([]);
    const cx = w / 2, cy = h / 2 - 30; c.fillStyle = 'rgba(94,86,80,.55)'; rrect(c, cx - 70, cy - 42, 140, 96, 16); c.fill(); rrect(c, cx - 26, cy - 60, 52, 24, 6); c.fill();
    c.fillStyle = '#EFE8DC'; c.beginPath(); c.arc(cx, cy + 6, 30, 0, 7); c.fill(); c.fillStyle = 'rgba(94,86,80,.55)'; c.beginPath(); c.arc(cx, cy + 6, 18, 0, 7); c.fill();
    c.fillStyle = L.inkSoft; c.font = `400 44px ${HAND}`; c.textAlign = 'center'; c.fillText('Thả ảnh của hai bạn vào đây', cx, cy + 120); c.textAlign = 'left';
  } },
};
export default arts;
