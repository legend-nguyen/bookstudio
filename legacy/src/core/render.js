// Draws a page (cover or inner page) of the document into a 2D canvas.
// Everything visible on a page is an "element" in doc data; this file is the only place that knows how to paint them.
import { rrect } from './util.js';

export const FONTS = { display: '"Inter Tight"', body: 'Inter', serif: '"Playfair Display"', mono: '"JetBrains Mono"', fun: '"Baloo 2"' };
export const FONT_OPTIONS = [['display', 'Inter Tight · đậm'], ['body', 'Inter · thường'], ['serif', 'Playfair · nghiêng'], ['mono', 'JetBrains Mono'], ['fun', 'Baloo 2 · vui nhộn']];
export const ANIMS = [['none', 'Không'], ['float', 'Lơ lửng'], ['wiggle', 'Lắc lư'], ['spin', 'Xoay tròn'], ['pulse', 'Nhịp đập'], ['bounce', 'Nảy']];
export const fontCss = (o, scale = 1) => `${o.italic ? 'italic ' : ''}${o.weight || 400} ${o.size * scale}px ${FONTS[o.font] || FONTS.body}`;

/* ---------- images ---------- */
const cache = new Map();
let onLoad = () => {};
export const onImageLoaded = f => { onLoad = f; };
export function resolveSrc(src, doc) {
  if (!src) return '';
  if (src.startsWith('asset:')) return doc?.assets?.[src.slice(6)] || '';
  return src;
}
export function getImage(src, doc) {
  if (!src || src.startsWith('art:')) return null;
  let im = cache.get(src);
  if (!im) {
    const real = resolveSrc(src, doc); if (!real) return null;
    im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => onLoad(src); im.src = real; cache.set(src, im);
  }
  return im.complete && im.naturalWidth ? im : null;
}

/* ---------- animation ---------- */
export function animTransform(el, t) {
  const o = { dx: 0, dy: 0, rot: 0, sc: 1 };
  if (t == null) return o;
  const ph = (el.x + el.y) * .01;
  switch (el.anim) {
    case 'float': o.dy = Math.sin(t * 2 + ph) * 8; break;
    case 'wiggle': o.rot = Math.sin(t * 6 + ph) * .09; break;
    case 'spin': o.rot = t * 1.6; break;
    case 'pulse': o.sc = 1 + Math.sin(t * 4 + ph) * .06; break;
    case 'bounce': o.dy = -Math.abs(Math.sin(t * 3 + ph)) * 18; break;
  }
  return o;
}
export const isAnimated = data => !!data?.elements?.some(e => (e.anim && e.anim !== 'none') || (e.type === 'image' && e.src?.startsWith('art:')));

/* ---------- text ---------- */
export function wrapLines(c, text, maxW) {
  const out = [];
  for (const para of String(text ?? '').split('\n')) {
    let line = '';
    for (const w of para.split(' ')) {
      const test = line ? line + ' ' + w : w;
      if (line && c.measureText(test).width > maxW) { out.push(line); line = w; } else line = test;
    }
    out.push(line);
  }
  return out;
}
function drawText(c, el, x, y, w, color) {
  c.font = fontCss(el); c.fillStyle = color ?? el.color; c.textBaseline = 'middle';
  c.textAlign = el.align || 'left';
  const lh = el.size * (el.lh || 1.15), ax = el.align === 'center' ? x + w / 2 : el.align === 'right' ? x + w : x;
  wrapLines(c, el.text, w).forEach((l, i) => c.fillText(l, ax, y + i * lh + lh / 2));
  c.textAlign = 'left';
}

/* ---------- backgrounds ---------- */
export function drawBackground(c, bg, w, h, ctx) {
  bg = bg || { type: 'color', color: '#FFF5E0' };
  if (bg.type === 'preset') {
    const f = ctx.theme.backgrounds[bg.name] || ctx.theme.backgrounds.paper;
    f.draw(c, w, h, ctx.t ?? 0);
  } else if (bg.type === 'gradient') {
    const a = (bg.angle ?? 90) * Math.PI / 180, cx = w / 2, cy = h / 2, r = Math.hypot(w, h) / 2;
    const g = c.createLinearGradient(cx - Math.cos(a) * r, cy - Math.sin(a) * r, cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    g.addColorStop(0, bg.from); g.addColorStop(1, bg.to); c.fillStyle = g; c.fillRect(0, 0, w, h);
  } else if (bg.type === 'image') {
    c.fillStyle = '#FFF5E0'; c.fillRect(0, 0, w, h);
    const im = getImage(bg.src, ctx.doc);
    if (im) fitImage(c, im, 0, 0, w, h, 'cover');
    if (bg.dim) { c.fillStyle = `rgba(0,0,0,${bg.dim})`; c.fillRect(0, 0, w, h); }
  } else { c.fillStyle = bg.color || '#FFF5E0'; c.fillRect(0, 0, w, h); }
}
function fitImage(c, im, x, y, w, h, fit) {
  const iw = im.naturalWidth || im.width, ih = im.naturalHeight || im.height;
  const k = fit === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
  c.drawImage(im, x + (w - iw * k) / 2, y + (h - ih * k) / 2, iw * k, ih * k);
}

/* ---------- elements ---------- */
export const tocLayout = new Map(); // element id -> rows [{y0,y1,pageIndex}] in element-local px

function drawEl(c, el, ctx) {
  const a = animTransform(el, ctx.playing ? ctx.t : null);
  c.save();
  c.globalAlpha = el.opacity ?? 1;
  c.translate(el.x + el.w / 2 + a.dx, el.y + el.h / 2 + a.dy);
  c.rotate((el.rot || 0) * Math.PI / 180 + a.rot); c.scale(a.sc, a.sc);
  c.translate(-el.w / 2, -el.h / 2);
  const { w, h } = el;
  switch (el.type) {
    case 'text': drawText(c, el, 0, 0, w); break;
    case 'button': {
      c.fillStyle = el.bg; rrect(c, 0, 0, w, h, el.radius ?? 999); c.fill();
      if (el.borderW) { c.strokeStyle = el.borderC || el.fg; c.lineWidth = el.borderW; c.stroke(); }
      c.font = fontCss(el); c.fillStyle = el.fg; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(el.label, w / 2, h / 2 + 1); c.textAlign = 'left'; break;
    }
    case 'image': {
      c.save(); rrect(c, 0, 0, w, h, el.radius || 0); c.clip();
      if (el.src?.startsWith('art:')) {
        const art = ctx.theme.arts[el.src.slice(4)];
        if (art) { const k = Math.max(w / 980, h / 596); c.translate((w - 980 * k) / 2, (h - 596 * k) / 2); c.scale(k, k); art.draw(c, 980, 596, ctx.t ?? 1.4); }
      } else {
        const im = getImage(el.src, ctx.doc);
        if (im) fitImage(c, im, 0, 0, w, h, el.fit || 'cover');
        else {
          c.fillStyle = 'rgba(110,63,24,.08)'; c.fillRect(0, 0, w, h);
          c.setLineDash([10, 8]); c.strokeStyle = 'rgba(110,63,24,.45)'; c.lineWidth = 3; rrect(c, 6, 6, w - 12, h - 12, Math.max(0, (el.radius || 0) - 4)); c.stroke(); c.setLineDash([]);
          c.fillStyle = 'rgba(110,63,24,.75)'; c.textAlign = 'center'; c.textBaseline = 'middle';
          c.font = `600 ${Math.max(14, Math.min(w, h) * .09)}px Inter`; c.fillText(el.src ? 'Đang tải ảnh…' : '＋ Kéo ảnh vào đây', w / 2, h / 2); c.textAlign = 'left';
        }
      }
      c.restore();
      if (el.borderW) { c.strokeStyle = el.borderC || '#fff'; c.lineWidth = el.borderW; rrect(c, el.borderW / 2, el.borderW / 2, w - el.borderW, h - el.borderW, Math.max(0, (el.radius || 0) - el.borderW / 2)); c.stroke(); }
      break;
    }
    case 'sticker': { const s = ctx.theme.stickers[el.shape]; if (s) s.draw(c, w, h, el.color, el.color2, ctx.t ?? 0); break; }
    case 'shape': {
      c.fillStyle = el.fill || 'transparent'; c.beginPath();
      if (el.kind === 'circle') c.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      else if (el.kind === 'blob') {
        const n = 9; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, r = .42 + .08 * Math.sin(a * 3 + 1) + .04 * Math.cos(a * 5); const px = w / 2 + Math.cos(a) * w * r, py = h / 2 + Math.sin(a) * h * r; i ? c.lineTo(px, py) : c.moveTo(px, py); }
        c.closePath();
      } else rrect(c, 0, 0, w, h, el.radius || 0);
      if (el.fill && el.fill !== 'transparent') c.fill();
      if (el.strokeW) { c.strokeStyle = el.stroke || '#000'; c.lineWidth = el.strokeW; c.stroke(); }
      break;
    }
    case 'bubble': {
      const r = Math.min(28, h / 2), tail = el.tail || 'left';
      c.fillStyle = el.bg; c.shadowColor = 'rgba(60,25,5,.18)'; c.shadowBlur = 14; c.shadowOffsetY = 4;
      rrect(c, 0, 0, w, h, r); c.fill();
      if (tail !== 'none') { c.beginPath(); const tx = tail === 'left' ? 34 : w - 34, d = tail === 'left' ? -1 : 1; c.moveTo(tx - 14, h - 2); c.lineTo(tx + d * 22, h + 22); c.lineTo(tx + 14, h - 2); c.fill(); }
      c.shadowColor = 'transparent';
      const pad = Math.max(16, el.size * .7);
      drawText(c, { ...el, lh: el.lh || 1.25 }, pad, pad * .7, w - pad * 2, el.fg); break;
    }
    case 'toc': drawToc(c, el, ctx); break;
  }
  c.restore();
}

function drawToc(c, el, ctx) {
  const pages = ctx.doc.pages, rows = [];
  const accents = ctx.theme.palette.dots;
  const rh = el.size * 2.05;
  let i = 0;
  pages.forEach((p, idx) => {
    if (!p.inToc || p.id === ctx.surfId) return;
    const y = i * rh; if (y + rh > el.h + 1) return;
    const mid = y + rh / 2;
    c.fillStyle = accents[i % accents.length]; c.beginPath(); c.arc(8, mid, el.size * .22, 0, 7); c.fill();
    c.textBaseline = 'middle';
    c.fillStyle = el.accent; c.font = `500 ${el.size * .58}px ${FONTS.mono}`; c.fillText(String(i + 1).padStart(2, '0'), 26, mid + 1);
    c.fillStyle = el.color; c.font = `700 ${el.size}px ${FONTS[el.font] || FONTS.display}`;
    const tx = 26 + el.size * 1.5; c.fillText(p.title, tx, mid);
    const nw = c.measureText(p.title).width;
    c.font = `500 ${el.size * .58}px ${FONTS.mono}`; const label = `tr.${String(idx + 1).padStart(2, '0')}`, lw = c.measureText(label).width;
    c.fillStyle = el.accent; c.globalAlpha *= .45;
    for (let x = tx + nw + 14; x < el.w - lw - 14; x += 10) c.fillRect(x, mid - 1, 3, 3);
    c.globalAlpha /= .45; c.fillStyle = el.color; c.fillText(label, el.w - lw, mid + 1);
    rows.push({ y0: y, y1: y + rh, pageIndex: idx });
    i++;
  });
  if (!rows.length) { c.fillStyle = el.accent; c.font = `italic 400 ${el.size * .8}px ${FONTS.serif}`; c.textBaseline = 'top'; c.fillText('(chưa có trang nào được đưa vào mục lục)', 0, 0); }
  tocLayout.set(el.id, rows);
}

/* ---------- page ---------- */
export function renderPage(c, data, ctx) {
  const w = c.canvas.width, h = c.canvas.height;
  c.save(); c.clearRect(0, 0, w, h);
  drawBackground(c, data.bg, w, h, ctx);
  for (const el of data.elements) if (el.id !== ctx.skipId && !el.hidden) drawEl(c, el, ctx);
  if (ctx.hint && !ctx.playing && isAnimated(data)) {
    c.font = `500 13px ${FONTS.mono}`; const label = '▶ di chuột để xem', tw = c.measureText(label).width + 28;
    c.fillStyle = 'rgba(20,12,6,.55)'; rrect(c, w - tw - 40, 40, tw, 30, 15); c.fill();
    c.fillStyle = '#fff'; c.textBaseline = 'middle'; c.fillText(label, w - tw - 26, 56);
  }
  c.restore();
}

/* ---------- hit testing (canvas px) ---------- */
export function toLocal(el, x, y) {
  const cx = el.x + el.w / 2, cy = el.y + el.h / 2, a = -(el.rot || 0) * Math.PI / 180;
  const dx = x - cx, dy = y - cy;
  return [dx * Math.cos(a) - dy * Math.sin(a) + el.w / 2, dx * Math.sin(a) + dy * Math.cos(a) + el.h / 2];
}
export function hitTest(data, x, y, edit = false) {
  for (let i = data.elements.length - 1; i >= 0; i--) {
    const el = data.elements[i]; if (el.hidden || (edit && el.locked)) continue;
    const [lx, ly] = toLocal(el, x, y);
    if (lx >= 0 && ly >= 0 && lx <= el.w && ly <= el.h) return { el, lx, ly };
  }
  return null;
}
