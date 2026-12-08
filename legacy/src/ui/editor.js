// The editor: three tabs (page / 3D scene / website & theme), an HTML overlay "stage" laid exactly over
// every visible page of the 3D book, a toolbox, an inspector, drag-drop + upload, undo/redo, shortcuts.
import * as THREE from 'three';
import { PX, PY, clamp, uid, deepClone, esc, mkCanvas, debounce } from '../core/util.js';
import { COVER_H } from '../core/book.js';
import { ELEMENT_TYPES, newElement, TEMPLATES, newPage } from '../core/templates.js';
import { FONT_OPTIONS, ANIMS, toLocal, hitTest, fontCss, resolveSrc, renderPage } from '../core/render.js';
import { THEMES } from '../themes/index.js';
import { CHAT_ICONS, CHAT_ICON_LABELS } from './chat.js';
import { fileToDataURL, downloadJSON, readJSONFile, clearDoc } from '../core/store.js';

const $ = id => document.getElementById(id);
const GEO = new Set(['x', 'y', 'w', 'h', 'rot']);
const r1 = v => Math.round(v * 10) / 10;
const getPath = (o, k) => k.split('.').reduce((a, b) => a?.[b], o);
const setPath = (o, k, v) => { const ks = k.split('.'); const last = ks.pop(); const t = ks.reduce((a, b) => (a[b] ??= {}), o); t[last] = v; };
const toHex = c => /^#[0-9a-f]{6}$/i.test(c || '') ? c : /^#[0-9a-f]{3}$/i.test(c || '') ? '#' + [...c.slice(1)].map(x => x + x).join('') : '#ffffff';
const TYPE_INFO = { text: ['Chữ', 'T'], button: ['Nút bấm', '◉'], image: ['Ảnh', '🖼'], sticker: ['Hình dán', '★'], bubble: ['Bong bóng chat', '💬'], shape: ['Khối hình', '▢'], toc: ['Mục lục', '☰'] };
const elName = el => el.type === 'text' ? (el.text || '').split('\n')[0].slice(0, 26) || 'Chữ' : el.type === 'button' ? 'Nút: ' + el.label : el.type === 'bubble' ? '💬 ' + (el.text || '').slice(0, 22) : el.type === 'image' ? (el.src?.startsWith('art:') ? 'Tranh động · ' + el.src.slice(4) : el.src ? 'Ảnh' : 'Khung ảnh trống') : el.type === 'sticker' ? 'Hình dán · ' + el.shape : TYPE_INFO[el.type]?.[0] || el.type;

/* ---------- tiny form builder (controls bind to the [data-o] section's target object) ---------- */
const opt = (v, cur, l) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(l)}</option>`;
const row = (l, ctl, col) => `<div class="row${col ? ' col' : ''}"><label>${l}</label><div class="ctl">${ctl}</div></div>`;
const F = {
  text: (k, l, v, ph = '') => row(l, `<input type="text" data-k="${k}" value="${esc(v ?? '')}" placeholder="${esc(ph)}">`),
  area: (k, l, v, rows = 3) => row(l, `<textarea data-k="${k}" rows="${rows}">${esc(v ?? '')}</textarea>`, true),
  range: (k, l, v, min, max, step = 1, t = 'num') => row(l, `<input type="range" data-k="${k}" data-t="${t}" min="${min}" max="${max}" step="${step}" value="${t === 'deg' ? Math.round((v || 0) * 180 / Math.PI) : v ?? 0}"><output>${t === 'deg' ? Math.round((v || 0) * 180 / Math.PI) + '°' : r1(v ?? 0)}</output>`),
  select: (k, l, v, opts) => row(l, `<select data-k="${k}">${opts.map(([a, b]) => opt(a, v, b)).join('')}</select>`),
  color: (k, l, v, sw) => row(l, `<div class="sw">${sw.map(c => `<button data-k="${k}" data-v="${c}" class="${c === v ? 'on' : ''}" title="${c}" style="background:${c === 'transparent' ? 'repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0 0/8px 8px' : c}"></button>`).join('')}</div><input type="color" data-k="${k}" value="${toHex(v)}">`),
  check: (k, l, v) => `<label class="check"><input type="checkbox" data-k="${k}" data-t="bool"${v ? ' checked' : ''}> ${l}</label>`,
  seg: (k, l, v, opts, t = '') => row(l, `<div class="seg">${opts.map(([a, b]) => `<button data-k="${k}" data-v="${a}"${t ? ` data-t="${t}"` : ''} class="${String(a) === String(v) ? 'on' : ''}">${b}</button>`).join('')}</div>`),
  xy: (obj, fields) => `<div class="xy">${fields.map(([k, l, step = 1, t = 'num']) => `<label>${l}<input type="number" data-k="${k}" data-t="${t}" step="${step}" value="${t === 'deg' ? Math.round((getPath(obj, k) || 0) * 180 / Math.PI) : r1(getPath(obj, k) ?? 0)}"></label>`).join('')}</div>`,
};
const parseCtl = c => { const t = c.dataset.t; if (c.type === 'checkbox') return c.checked; const v = c.value ?? c.dataset.v; return t === 'num' ? parseFloat(v) || 0 : t === 'deg' ? (parseFloat(v) || 0) * Math.PI / 180 : t === 'bool' ? v === 'true' : v; };

/* ---------- thumbnails (data URLs, cached per theme) ---------- */
const thumbs = new Map();
const thumb = (key, w, h, draw) => { if (!thumbs.has(key)) { const [c, x] = mkCanvas(w, h); try { draw(x, w, h); } catch (e) { console.warn(e); } thumbs.set(key, c.toDataURL()); } return thumbs.get(key); };

export class Editor {
  constructor(app) {
    this.app = app; this.book = app.book;
    this.sel = { surf: null, id: null }; this.hover = null; this.toySel = null;
    this.stages = new Map(); this.visKey = ''; this.ver = 0; this.guides = []; this.drag = null; this.inline = null;
    this.targets = {};
    this.left = $('left'); this.right = $('right');
    document.body.insertAdjacentHTML('beforeend', '<div class="scene-hint">Kéo đồ chơi để di chuyển · Shift + lăn chuột để xoay · Delete để xoá</div>');

    $('tabs').onclick = e => { const b = e.target.closest('button'); if (b) this.setTab(b.dataset.tab); };
    $('doneBtn').onclick = () => this.exit();
    $('undoBtn').onclick = () => this.undo();
    $('redoBtn').onclick = () => this.redo();
    $('animBtn').onclick = () => { this.book.playAll = !this.book.playAll; $('animBtn').classList.toggle('on', this.book.playAll); if (!this.book.playAll) this.book.markAll(); };
    $('epPrev').onclick = () => this.app.goTo(this.book.spread - 1);
    $('epNext').onclick = () => this.app.goTo(this.book.spread + 1);
    $('epAdd').onclick = () => this.addPage('blank');
    $('fileImg').onchange = e => { const f = [...e.target.files]; e.target.value = ''; this._fileCb?.(f); };
    $('fileJson').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) this.importJSON(f); };

    for (const p of [this.left, this.right]) {
      p.addEventListener('input', e => this.onInput(e, true));
      p.addEventListener('change', e => this.onInput(e, false));
      p.addEventListener('click', e => this.onClick(e));
      p.addEventListener('dragstart', e => { const t = e.target.closest('[data-add]'); if (!t) return; e.dataTransfer.setData('application/x-pb', t.dataset.add); e.dataTransfer.setData('text/plain', 'pinwheel'); e.dataTransfer.effectAllowed = 'copy'; });
    }
    // never let the browser navigate away when a file misses the drop zone
    addEventListener('dragover', e => e.preventDefault());
    addEventListener('drop', e => { e.preventDefault(); if (this.app.mode === 'edit' && e.dataTransfer.files.length && !e.target.closest('.stage,.upload')) this.app.toast('Thả ảnh lên một trang sách để chèn ảnh nhé 📖'); });
    addEventListener('keydown', e => this.onKey(e));
    this.canvasWheel = this.canvasWheel.bind(this);
    app.canvas.addEventListener('wheel', this.canvasWheel, { passive: false });
    this.rebuildBookSoon = debounce(() => this.app.rebuildBook(), 140);
    this.commitSoon = debounce(() => this.app.commit(), 400);
  }

  /* ================= mode / tabs ================= */
  enter() {
    const a = this.app; a.mode = 'edit'; document.body.classList.add('edit');
    this.book.opts.hint = false; this.book.hovered = null; this.book.markAll();
    a.chat.toggle(false); this.setTab(a.tab); this.syncUndo();
  }
  exit() {
    this.finishInline(); const a = this.app; a.mode = 'view'; document.body.classList.remove('edit');
    this.book.opts.hint = true; this.book.playAll = false; $('animBtn').classList.remove('on');
    this.book.markAll(); a.toys.showRing(null); this.sel.id = null; this.drag = null; this.siteBack = 0;
    a.updateHud(); a.toast('Chế độ xem — bấm “✎ Chỉnh sửa sách” để sửa tiếp');
  }
  setTab(t) {
    this.finishInline(); const a = this.app; a.tab = t;
    document.body.classList.remove('tab-page', 'tab-scene', 'tab-site'); document.body.classList.add('tab-' + t);
    document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    a.toys.showRing(t === 'scene' ? this.toySel : null);
    if (t !== 'page') { this.sel.id = null; this.book.playAll = false; $('animBtn').classList.remove('on'); }
    $('animBtn').style.display = t === 'page' ? '' : 'none';
    // the website tab previews the landing view (closed book + hero); come back to the same page afterwards
    if (t === 'site' && this.book.spread > 0) { this.siteBack = this.book.spread; a.goTo(0); }
    else if (t !== 'site' && this.siteBack) { const s = this.siteBack; this.siteBack = 0; if (this.book.spread === 0) a.goTo(s); }
    this.visKey = ''; this.refresh(); a.updateHud();
  }
  refresh() {
    const d = this.app.doc;
    if (this.sel.id && !this.selEl()) this.sel.id = null;
    if (this.toySel && !d.toys.find(t => t.id === this.toySel)) { this.toySel = null; this.app.toys.showRing(null); }
    this.ensureSurf(); this.ver++;
    this.renderLeft(); this.renderRight(); this.updatePager(); this.syncUndo();
  }
  onSpread() { if (this.app.mode !== 'edit') return; this.finishInline(); this.sel.id = null; this.sel.surf = null; this.ensureSurf(); this.updatePager(); if (this.app.tab === 'page') this.renderRight(); }
  ensureSurf() {
    const vis = this.book.visibleSurfaces();
    if (!vis.find(v => v.id === this.sel.surf)) this.sel.surf = (vis.find(v => v.side === 'right') || vis[0])?.id || null;
  }
  updatePager() {
    const b = this.book, vis = b.visibleSurfaces();
    $('epLbl').textContent = b.spread === 0 ? 'Bìa sách' : vis.map(v => 'Trang ' + (b.pageIndex(v.id) + 1)).join(' · ');
    $('epPrev').disabled = b.spread === 0; $('epNext').disabled = b.spread >= b.MAXS;
  }
  syncUndo() { $('undoBtn').disabled = !this.app.history.canUndo; $('redoBtn').disabled = !this.app.history.canRedo; }
  undo() { this.finishInline(); const d = this.app.history.undo(); if (d) { this.app.applyDoc(d); this.app.saveSoon(); this.app.toast('↶ Đã hoàn tác'); } this.syncUndo(); }
  redo() { this.finishInline(); const d = this.app.history.redo(); if (d) { this.app.applyDoc(d); this.app.saveSoon(); } this.syncUndo(); }

  /* ================= data helpers ================= */
  data(id = this.sel.surf) { return id ? this.book.data(id) : null; }
  selEl() { return this.data()?.elements.find(e => e.id === this.sel.id) || null; }
  selToy() { return this.app.doc.toys.find(t => t.id === this.toySel) || null; }
  surfH(id) { return id === 'cover' ? COVER_H : PY; }
  changed(surf = this.sel.surf) { this.book.markDirty(surf); }
  select(surf, id) { this.finishInline(); this.sel = { surf, id }; this.drawAll(); this.renderRight(); }

  /* ================= frame: keep stages glued to the 3D pages ================= */
  frame() {
    if (this.app.mode !== 'edit' || this.app.tab !== 'page') return;
    const vis = this.book.visibleSurfaces();
    const key = vis.map(v => v.id + ':' + v.side).join('|') + '#' + this.ver;
    if (key !== this.visKey) { this.visKey = key; this.buildStages(vis); }
    const cam = this.app.camera, turning = this.book.isTurning();
    for (const st of this.stages.values()) {
      const pts = this.book.corners(st.side).map(p => p.project(cam));
      const xs = pts.map(p => (p.x + 1) / 2 * innerWidth), ys = pts.map(p => (1 - p.y) / 2 * innerHeight);
      const l = Math.min(...xs), t = Math.min(...ys), w = Math.max(...xs) - l, h = Math.max(...ys) - t;
      const s = st.el.style; s.left = l + 'px'; s.top = t + 'px'; s.width = w + 'px'; s.height = h + 'px';
      st.sx = w / PX; st.sy = h / st.H;
      st.surf.style.transform = `scale(${st.sx},${st.sy})`; st.surf.style.setProperty('--s', st.sx);
      st.el.classList.toggle('turning', turning);
    }
  }
  buildStages(vis) {
    const root = $('stages'); root.innerHTML = ''; this.stages.clear();
    for (const v of vis) {
      const H = this.surfH(v.id), el = document.createElement('div'); el.className = 'stage'; el.dataset.surf = v.id;
      const idx = this.book.pageIndex(v.id), data = this.book.data(v.id);
      el.innerHTML = `<div class="tag">${v.id === 'cover' ? '📕 Bìa sách' : `Trang ${idx + 1} · ${esc(data?.title || '')}`}</div><div class="surf" style="width:${PX}px;height:${H}px"><div class="layer"></div></div>`;
      const st = { id: v.id, side: v.side, H, el, surf: el.querySelector('.surf'), layer: el.querySelector('.layer'), sx: 1, sy: 1 };
      el.addEventListener('pointerdown', e => this.stDown(e, st));
      el.addEventListener('pointermove', e => this.stMove(e, st));
      el.addEventListener('pointerup', e => this.stUp(e, st));
      el.addEventListener('pointerleave', () => { if (!this.drag && this.hover) { this.hover = null; this.draw(st); } });
      el.addEventListener('dblclick', e => this.stDbl(e, st));
      el.addEventListener('dragover', e => { e.preventDefault(); e.stopPropagation(); el.classList.add('drop'); e.dataTransfer.dropEffect = 'copy'; });
      el.addEventListener('dragleave', () => el.classList.remove('drop'));
      el.addEventListener('drop', e => this.stDrop(e, st));
      root.append(el); this.stages.set(v.id, st);
    }
    this.frame(); this.drawAll();
  }
  drawAll() { for (const st of this.stages.values()) this.draw(st); for (const st of this.stages.values()) st.el.classList.toggle('active', st.id === this.sel.surf); }
  draw(st) {
    const L = st.layer; L.innerHTML = '';
    const data = this.book.data(st.id); if (!data) return;
    const box = (el, cls) => { const b = document.createElement('div'); b.className = 'box ' + cls; b.style.cssText = `left:${el.x}px;top:${el.y}px;width:${el.w}px;height:${el.h}px;transform:rotate(${el.rot || 0}deg)`; L.append(b); return b; };
    if (this.hover?.surf === st.id && this.hover.id !== this.sel.id) { const el = data.elements.find(e => e.id === this.hover.id); if (el) box(el, 'hov'); }
    if (this.sel.surf === st.id && this.sel.id) {
      const el = data.elements.find(e => e.id === this.sel.id);
      if (el) {
        const b = box(el, 'sel' + (el.locked ? ' locked' : ''));
        if (!el.locked && !this.inline) b.innerHTML = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w', 'rot'].map(h => `<div class="h ${h}" data-h="${h}"></div>`).join('');
        if (!this.drag && !this.inline) {
          const a = (el.rot || 0) * Math.PI / 180, cx = el.x + el.w / 2, cy = el.y + el.h / 2;
          const ys = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => cy + sx * el.w / 2 * Math.sin(a) + sy * el.h / 2 * Math.cos(a));
          const xs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => cx + sx * el.w / 2 * Math.cos(a) - sy * el.h / 2 * Math.sin(a));
          const top = Math.min(...ys), left = clamp(Math.min(...xs), 0, PX - 200);
          const chip = document.createElement('div'); chip.className = 'chip';
          chip.style.cssText = `left:${left}px;top:${top}px;transform:translateY(calc(-100% - ${el.locked ? 10 : 44}px / var(--s)))`;
          chip.innerHTML = (['text', 'button', 'bubble'].includes(el.type) ? '<button data-act="edit" title="Sửa chữ (nhấp đúp)">✎</button>' : '') + (el.type === 'image' ? '<button data-act="img" title="Thay ảnh">🖼</button>' : '') +
            '<button data-act="dup" title="Nhân bản (Ctrl+D)">⧉</button><button data-act="up" title="Đưa lên trên">⬆</button><button data-act="down" title="Đưa xuống dưới">⬇</button>' +
            `<button data-act="lock" title="Khoá / mở khoá">${el.locked ? '🔒' : '🔓'}</button><button data-act="del" title="Xoá (Delete)">🗑</button>`;
          chip.onclick = e => { const b = e.target.closest('[data-act]'); if (b) this.act(b.dataset.act); };
          L.append(chip);
        }
      }
    }
    if (this.drag?.surf === st.id) for (const g of this.guides) { const d = document.createElement('div'); d.className = 'guide ' + (g.v != null ? 'v' : 'hz'); d.style[g.v != null ? 'left' : 'top'] = (g.v ?? g.h) + 'px'; L.append(d); }
  }
  toCanvas(e, st) { const r = st.el.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * PX, (e.clientY - r.top) / r.height * st.H]; }

  /* ================= stage pointer interaction ================= */
  stDown(e, st) {
    if (e.button !== 0 || e.target.closest('.chip,.ed')) return;
    this.finishInline();
    const data = this.book.data(st.id), [x, y] = this.toCanvas(e, st);
    const hnd = e.target.dataset?.h;
    let el = hnd ? this.selEl() : hitTest(data, x, y, true)?.el;
    if (!el) { const changed = this.sel.id || this.sel.surf !== st.id; this.sel = { surf: st.id, id: null }; if (changed) { this.drawAll(); this.renderRight(); } return; }
    if (this.sel.id !== el.id || this.sel.surf !== st.id) { this.sel = { surf: st.id, id: el.id }; this.renderRight(); }
    this.drag = { surf: st.id, mode: hnd ? (hnd === 'rot' ? 'rot' : 'size') : 'move', h: hnd, x0: x, y0: y, el0: { ...el }, moved: false };
    st.el.setPointerCapture(e.pointerId); this.drawAll();
  }
  stMove(e, st) {
    const data = this.book.data(st.id); if (!data) return;
    const [x, y] = this.toCanvas(e, st);
    if (!this.drag) {
      const h = hitTest(data, x, y, true);
      const id = h?.el.id || null;
      if (id !== this.hover?.id || this.hover?.surf !== st.id) { this.hover = id ? { surf: st.id, id } : null; this.draw(st); }
      st.el.style.cursor = e.target.dataset?.h ? '' : id ? 'move' : 'default';
      return;
    }
    const d = this.drag, el = this.selEl(); if (!el || el.locked) return;
    if (!d.moved && Math.hypot(x - d.x0, y - d.y0) * st.sx < 3) return;
    d.moved = true; const o = d.el0;
    this.guides = [];
    if (d.mode === 'move') {
      let nx = o.x + x - d.x0, ny = o.y + y - d.y0;
      if (!e.altKey) {
        const thr = 7 / st.sx, others = data.elements.filter(q => q.id !== el.id && !q.hidden);
        const tx = [0, PX / 2, PX, ...others.flatMap(q => [q.x, q.x + q.w / 2, q.x + q.w])], ty = [0, st.H / 2, st.H, ...others.flatMap(q => [q.y, q.y + q.h / 2, q.y + q.h])];
        const snap = (v, size, ts, key) => { let best = null; for (const off of [0, size / 2, size]) for (const t of ts) { const df = t - (v + off); if (Math.abs(df) < thr && (!best || Math.abs(df) < Math.abs(best.df))) best = { df, t }; } if (best) { this.guides.push({ [key]: best.t }); return v + best.df; } return v; };
        nx = snap(nx, o.w, tx, 'v'); ny = snap(ny, o.h, ty, 'h');
      }
      el.x = Math.round(nx); el.y = Math.round(ny);
    } else if (d.mode === 'rot') {
      const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
      let ang = Math.atan2(y - cy, x - cx) * 180 / Math.PI + 90; ang = ((ang + 540) % 360) - 180;
      if (e.shiftKey) ang = Math.round(ang / 15) * 15; else for (const s of [-180, -90, 0, 90, 180]) if (Math.abs(ang - s) < 4) ang = s;
      el.rot = Math.round(ang * 10) / 10;
    } else {
      const [lx, ly] = toLocal(o, x, y), h = d.h, min = 16;
      let x0 = 0, y0 = 0, x1 = o.w, y1 = o.h;
      if (h.includes('w')) x0 = Math.min(lx, x1 - min); if (h.includes('e')) x1 = Math.max(lx, x0 + min);
      if (h.includes('n')) y0 = Math.min(ly, y1 - min); if (h.includes('s')) y1 = Math.max(ly, y0 + min);
      if ((e.shiftKey || ['sticker'].includes(o.type)) && h.length === 2) {
        const k = Math.max((x1 - x0) / o.w, (y1 - y0) / o.h), nw = o.w * k, nh = o.h * k;
        if (h.includes('w')) x0 = x1 - nw; else x1 = x0 + nw; if (h.includes('n')) y0 = y1 - nh; else y1 = y0 + nh;
      }
      const nw = x1 - x0, nh = y1 - y0, dx = (x0 + x1) / 2 - o.w / 2, dy = (y0 + y1) / 2 - o.h / 2, a = (o.rot || 0) * Math.PI / 180;
      const cx = o.x + o.w / 2 + dx * Math.cos(a) - dy * Math.sin(a), cy = o.y + o.h / 2 + dx * Math.sin(a) + dy * Math.cos(a);
      el.w = Math.round(nw); el.h = Math.round(nh); el.x = Math.round(cx - nw / 2); el.y = Math.round(cy - nh / 2);
    }
    this.changed(st.id); this.draw(st); this.syncFields();
  }
  stUp(e, st) {
    const d = this.drag; if (!d) return;
    this.drag = null; this.guides = [];
    if (d.moved) this.app.commit();
    this.draw(st);
  }
  stDbl(e, st) {
    const [x, y] = this.toCanvas(e, st), h = hitTest(this.book.data(st.id), x, y, true); if (!h) return;
    this.sel = { surf: st.id, id: h.el.id };
    if (['text', 'button', 'bubble'].includes(h.el.type)) this.startInline(st, h.el);
    else if (h.el.type === 'image') this.act('img');
  }
  async stDrop(e, st) {
    e.preventDefault(); e.stopPropagation(); st.el.classList.remove('drop');
    const [x, y] = this.toCanvas(e, st);
    const files = [...e.dataTransfer.files].filter(f => f.type.startsWith('image/'));
    if (files.length) {
      const ups = await this.upload(files); if (!ups.length) return;
      const hit = hitTest(this.book.data(st.id), x, y, true);
      ups.forEach((u, i) => {
        if (i === 0 && hit?.el.type === 'image') { hit.el.src = 'asset:' + u.id; this.sel = { surf: st.id, id: hit.el.id }; this.changed(st.id); this.app.commit(); this.app.toast('Đã thay ảnh 🖼'); }
        else this.addElement({ kind: 'image', o: this.imgSize(u, { src: 'asset:' + u.id }) }, st.id, x + i * 30, y + i * 30);
      });
      this.drawAll(); this.renderRight(); return;
    }
    const raw = e.dataTransfer.getData('application/x-pb'); if (!raw) return;
    const spec = JSON.parse(raw);
    if (spec.kind === 'image' && spec.o?.src && !spec.o.src.startsWith('art:')) {
      const hit = hitTest(this.book.data(st.id), x, y, true);
      if (hit?.el.type === 'image') { hit.el.src = spec.o.src; this.sel = { surf: st.id, id: hit.el.id }; this.changed(st.id); this.app.commit(); this.drawAll(); this.renderRight(); return; }
    }
    this.addElement(spec, st.id, x, y);
  }
  imgSize(u, o) { const k = Math.min(360 / u.width, 300 / u.height, 1); return { ...o, w: Math.round(u.width * k) || 320, h: Math.round(u.height * k) || 240, borderW: 8 }; }

  /* ---- inline text editing: a textarea over the element, the canvas skips drawing it ---- */
  startInline(st, el) {
    this.finishInline();
    const key = el.type === 'button' ? 'label' : 'text', ta = document.createElement('textarea'); ta.className = 'ed'; ta.value = el[key] ?? '';
    const pad = el.type === 'bubble' ? Math.max(16, el.size * .7) : 0, lh = el.size * (el.lh || (el.type === 'bubble' ? 1.25 : 1.15));
    Object.assign(ta.style, {
      left: el.x + 'px', top: el.y + 'px', width: el.w + 'px', height: el.h + 'px', transform: `rotate(${el.rot || 0}deg)`, font: fontCss(el), lineHeight: (el.type === 'button' ? el.h : lh) + 'px',
      color: el.type === 'text' ? el.color : el.fg, textAlign: el.type === 'button' ? 'center' : el.align || 'left', padding: `${pad * .7}px ${pad}px`,
      background: el.type === 'button' ? el.bg : el.type === 'bubble' ? el.bg : 'rgba(255,255,255,.18)', borderRadius: el.type === 'button' ? Math.min(el.radius ?? 999, el.h / 2) + 'px' : el.type === 'bubble' ? '24px' : '0',
    });
    st.surf.append(ta);
    this.inline = { st, el, ta, key };
    this.book.opts.skipId = el.id; this.changed(st.id); this.draw(st);
    ta.addEventListener('input', () => { el[key] = ta.value; if (el.type === 'text') { const need = Math.max(lh, Math.round(ta.scrollHeight)); if (need > el.h) { el.h = need; ta.style.height = need + 'px'; } } this.syncFields(); });
    ta.addEventListener('keydown', e => { if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey || el.type === 'button'))) { e.preventDefault(); ta.blur(); } e.stopPropagation(); });
    ta.addEventListener('blur', () => this.finishInline());
    ta.addEventListener('pointerdown', e => e.stopPropagation());
    setTimeout(() => { ta.focus(); ta.select(); }, 0);
  }
  finishInline() {
    const i = this.inline; if (!i) return; this.inline = null;
    i.ta.remove(); this.book.opts.skipId = null; this.changed(i.st.id);
    this.app.commit(); this.draw(i.st); if (this.app.tab === 'page') this.renderRight();
  }

  /* ================= element & page operations ================= */
  addElement(spec, surfId = this.sel.surf, x, y) {
    if (!surfId) return this.app.toast('Hãy mở sách tới một trang trước đã');
    const data = this.book.data(surfId), H = this.surfH(surfId);
    const el = newElement(spec.kind, this.app.theme.palette, spec.o || {});
    if (spec.kind === 'toc' && data.elements.some(e => e.type === 'toc')) this.app.toast('Trang này đã có mục lục — thêm cái nữa cũng được 😉');
    x ??= PX / 2; y ??= H / 2;
    el.x = Math.round(clamp(x - el.w / 2, -el.w / 2, PX - el.w / 2)); el.y = Math.round(clamp(y - el.h / 2, -el.h / 2, H - el.h / 2));
    data.elements.push(el); this.sel = { surf: surfId, id: el.id };
    this.changed(surfId); this.app.commit(); this.drawAll(); this.renderRight();
    return el;
  }
  act(a) {
    const data = this.data(), el = this.selEl(); if (!el) return;
    const i = data.elements.indexOf(el);
    if (a === 'del') { data.elements.splice(i, 1); this.sel.id = null; }
    if (a === 'dup') { const c = { ...deepClone(el), id: uid('e'), x: el.x + 24, y: el.y + 24, locked: false }; data.elements.splice(i + 1, 0, c); this.sel.id = c.id; }
    if (a === 'up' && i < data.elements.length - 1) data.elements.splice(i + 1, 0, ...data.elements.splice(i, 1));
    if (a === 'down' && i > 0) data.elements.splice(i - 1, 0, ...data.elements.splice(i, 1));
    if (a === 'lock') el.locked = !el.locked;
    if (a === 'edit') { const st = this.stages.get(this.sel.surf); if (st) this.startInline(st, el); return; }
    if (a === 'img') return this.pickImages(ups => { if (!ups[0]) return; el.src = 'asset:' + ups[0].id; this.changed(); this.app.commit(); this.renderRight(); }, false);
    this.changed(); this.app.commit(); this.drawAll(); this.renderRight();
  }
  insertIndex() { const vis = this.book.visibleSurfaces().filter(v => v.id !== 'cover'); return vis.length ? Math.max(...vis.map(v => this.book.pageIndex(v.id))) + 1 : 0; }
  addPage(key, info) {
    const d = this.app.doc, idx = this.insertIndex(), p = newPage(this.app.theme, key, info);
    d.pages.splice(idx, 0, p); this.afterPages(idx, p.id); this.app.toast(`Đã thêm “${p.title}” — trang ${idx + 1}`);
  }
  afterPages(idx, surfId) {
    this.app.rebuildBook(); this.app.commit();
    const s = this.book.spreadOfPage(idx);
    if (!this.app.goTo(s)) this.onSpread();
    this.sel = { surf: surfId || this.sel.surf, id: null }; this.ver++; this.renderRight(); this.updatePager();
  }
  pageOp(op) {
    const d = this.app.doc, id = this.sel.surf, i = this.book.pageIndex(id); if (i < 0) return;
    if (op === 'dup') { const c = deepClone(d.pages[i]); c.id = uid('p'); c.title += ' (bản sao)'; c.elements.forEach(e => e.id = uid('e')); d.pages.splice(i + 1, 0, c); return this.afterPages(i + 1, c.id); }
    if (op === 'del') { if (d.pages.length <= 1) return this.app.toast('Sách cần ít nhất một trang'); if (!confirm(`Xoá trang “${d.pages[i].title}”? (Có thể hoàn tác bằng Ctrl+Z)`)) return; d.pages.splice(i, 1); this.sel.surf = null; return this.afterPages(Math.max(0, i - 1)); }
    if (op === 'left' && i > 0) { [d.pages[i - 1], d.pages[i]] = [d.pages[i], d.pages[i - 1]]; return this.afterPages(i - 1, id); }
    if (op === 'right' && i < d.pages.length - 1) { [d.pages[i + 1], d.pages[i]] = [d.pages[i], d.pages[i + 1]]; return this.afterPages(i + 1, id); }
  }

  /* ================= uploads ================= */
  pickImages(cb, multiple = true) { const f = $('fileImg'); f.multiple = multiple; this._fileCb = async files => cb(await this.upload(files)); f.click(); }
  async upload(files) {
    const out = [];
    for (const f of files) {
      if (!f.type.startsWith('image/')) continue;
      if (f.size > 15e6) { this.app.toast(`“${f.name}” lớn quá (>15MB)`); continue; }
      try { const r = await fileToDataURL(f); const id = uid('a'); this.app.doc.assets[id] = r.src; out.push({ id, width: r.width, height: r.height }); }
      catch { this.app.toast(`Không đọc được “${f.name}”`); }
    }
    if (out.length) { this.app.saveSoon(); if (this.app.tab === 'page') this.renderLeft(); }
    return out;
  }

  /* ================= 3D canvas (scene tab: move toys) ================= */
  floorHit(ray) { const p = new THREE.Vector3(); return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) ? p : null; }
  canvasDown(e) {
    const a = this.app;
    if (a.tab === 'page') { if (this.sel.id) { this.sel.id = null; this.drawAll(); this.renderRight(); } return; }
    if (a.tab !== 'scene') return;
    const ray = a.setNdc(e), id = a.toys.pick(ray);
    if (!id) { if (this.toySel) { this.toySel = null; a.toys.showRing(null); this.renderRight(); this.renderLeft(); } return; }
    const t = a.doc.toys.find(q => q.id === id), hit = this.floorHit(ray);
    if (this.toySel !== id) { this.toySel = id; a.toys.showRing(id); this.renderRight(); this.renderLeft(); }
    this.tdrag = { t, off: hit ? [t.x - hit.x, t.z - hit.z] : [0, 0], moved: false };
    a.canvas.setPointerCapture(e.pointerId);
  }
  canvasMove(e) {
    const a = this.app; if (a.tab !== 'scene') return;
    const ray = a.setNdc(e);
    if (this.tdrag) {
      const hit = this.floorHit(ray); if (!hit) return;
      const t = this.tdrag.t; t.x = r1(clamp(hit.x + this.tdrag.off[0], -7.5, 7.5) * 10) / 10; t.z = r1(clamp(hit.z + this.tdrag.off[1], -6, 6) * 10) / 10;
      t.x = Math.round(t.x * 100) / 100; t.z = Math.round(t.z * 100) / 100;
      this.tdrag.moved = true; a.toys.sync(t); this.syncFields(); return;
    }
    a.canvas.style.cursor = a.toys.pick(ray) ? 'grab' : 'default';
  }
  canvasUp() { if (this.tdrag?.moved) this.app.commit(); this.tdrag = null; }
  canvasWheel(e) {
    const a = this.app; if (a.mode !== 'edit' || a.tab !== 'scene' || !this.toySel || !e.shiftKey) return;
    e.preventDefault(); const t = this.selToy(); t.ry = ((t.ry || 0) + (e.deltaY || e.deltaX) * .004) % (Math.PI * 2); a.toys.sync(t); this.syncFields(); this.commitSoon();
  }
  addToy(type) {
    const a = this.app, def = a.theme.toys[type], [x, z] = a.theme.randomSpot();
    const t = { id: uid('t'), type, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, y: 0, ry: Math.round(Math.random() * 6 * 100) / 100, s: 1, props: deepClone(def.props) };
    a.doc.toys.push(t); a.toys.add(t); a.toys.hop(t.id); this.toySel = t.id; a.toys.showRing(t.id); a.commit(); this.renderRight(); this.renderLeft();
  }
  toyOp(op) {
    const a = this.app, t = this.selToy(); if (!t) return;
    if (op === 'del') { a.doc.toys.splice(a.doc.toys.indexOf(t), 1); a.toys.remove(t.id); this.toySel = null; a.toys.showRing(null); }
    if (op === 'dup') { const c = { ...deepClone(t), id: uid('t'), x: t.x + .5, z: t.z + .3 }; a.doc.toys.push(c); a.toys.add(c); this.toySel = c.id; a.toys.showRing(c.id); }
    if (op === 'hop') { a.toys.hop(t.id); return; }
    a.commit(); this.renderRight(); this.renderLeft();
  }

  /* ================= keyboard ================= */
  onKey(e) {
    const a = this.app; if (a.mode !== 'edit') return;
    if (e.target.closest?.('input,textarea,select')) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key;
    if (mod && k.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? this.redo() : this.undo(); return; }
    if (mod && k.toLowerCase() === 'y') { e.preventDefault(); this.redo(); return; }
    if (a.tab === 'page') {
      const el = this.selEl();
      if (el && (k === 'Delete' || k === 'Backspace')) { e.preventDefault(); this.act('del'); return; }
      if (el && mod && k.toLowerCase() === 'd') { e.preventDefault(); this.act('dup'); return; }
      if (el && k === 'Enter' && ['text', 'button', 'bubble'].includes(el.type)) { e.preventDefault(); this.act('edit'); return; }
      if (el && k.startsWith('Arrow') && !el.locked) {
        e.preventDefault(); const s = e.shiftKey ? 10 : 1;
        if (k === 'ArrowLeft') el.x -= s; if (k === 'ArrowRight') el.x += s; if (k === 'ArrowUp') el.y -= s; if (k === 'ArrowDown') el.y += s;
        this.changed(); this.drawAll(); this.syncFields(); this.commitSoon(); return;
      }
      if (!el && k === 'ArrowRight') a.goTo(this.book.spread + 1);
      if (!el && k === 'ArrowLeft') a.goTo(this.book.spread - 1);
      if (k === 'Escape') { if (el) this.select(this.sel.surf, null); else this.exit(); }
    } else if (a.tab === 'scene') {
      const t = this.selToy();
      if (t && (k === 'Delete' || k === 'Backspace')) { e.preventDefault(); this.toyOp('del'); }
      if (t && mod && k.toLowerCase() === 'd') { e.preventDefault(); this.toyOp('dup'); }
      if (t && k.startsWith('Arrow')) { e.preventDefault(); const s = e.shiftKey ? .25 : .05; if (k === 'ArrowLeft') t.x -= s; if (k === 'ArrowRight') t.x += s; if (k === 'ArrowUp') t.z -= s; if (k === 'ArrowDown') t.z += s; t.x = r1(t.x * 100) / 100; t.z = r1(t.z * 100) / 100; a.toys.sync(t); this.syncFields(); this.commitSoon(); }
      if (k === 'Escape') { if (t) { this.toySel = null; a.toys.showRing(null); this.renderRight(); } else this.exit(); }
    } else if (k === 'Escape') this.exit();
  }

  /* ================= form plumbing ================= */
  onInput(e, live) {
    const c = e.target.closest('[data-k]'); if (!c || c.tagName === 'BUTTON') return;
    const sec = c.closest('[data-o]'), tg = sec && this.targets[sec.dataset.o]; if (!tg) return;
    const k = c.dataset.k, v = parseCtl(c), obj = tg.get(); if (!obj) return;
    if (!k.startsWith('_')) setPath(obj, k, v);
    const out = c.parentElement.querySelector('output'); if (out) out.textContent = c.dataset.t === 'deg' ? Math.round(v * 180 / Math.PI) + '°' : r1(v);
    if (c.type === 'color') c.closest('.ctl')?.querySelectorAll('.sw button').forEach(b => b.classList.toggle('on', b.dataset.v === v));
    tg.change?.(k, v, live);
    if (!live) this.app.commit();
  }
  onClick(e) {
    const b = e.target.closest('button[data-k],[data-k].tile'); if (b) {
      const sec = b.closest('[data-o]'), tg = sec && this.targets[sec.dataset.o]; if (!tg) return;
      const k = b.dataset.k, v = parseCtl({ dataset: b.dataset, value: b.dataset.v, type: '' }), obj = tg.get(); if (!obj) return;
      if (!k.startsWith('_')) setPath(obj, k, v);
      b.parentElement.querySelectorAll(`[data-k="${k}"]`).forEach(x => x.classList.toggle('on', x === b));
      const ci = b.closest('.ctl')?.querySelector('input[type=color]'); if (ci && /^#/.test(v)) ci.value = toHex(v);
      tg.change?.(k, v, false); this.app.commit(); return;
    }
    const act = e.target.closest('[data-do]'); if (act) this.doAction(act.dataset.do, act);
  }
  syncFields() {
    for (const c of this.right.querySelectorAll('input[data-k]')) {
      if (c === document.activeElement || c.type === 'checkbox' || c.type === 'color') continue;
      const sec = c.closest('[data-o]'), tg = sec && this.targets[sec.dataset.o], obj = tg?.get(); if (!obj || c.dataset.k.startsWith('_')) continue;
      const v = getPath(obj, c.dataset.k); if (typeof v !== 'number') { if (c.type === 'text' && typeof v === 'string') c.value = v; continue; }
      const shown = c.dataset.t === 'deg' ? Math.round(v * 180 / Math.PI) : r1(v); c.value = shown;
      const out = c.parentElement.querySelector('output'); if (out) out.textContent = c.dataset.t === 'deg' ? shown + '°' : shown;
    }
    this.right.querySelectorAll('textarea[data-k]').forEach(t => { if (t !== document.activeElement) { const tg = this.targets[t.closest('[data-o]')?.dataset.o]; const v = tg?.get() && getPath(tg.get(), t.dataset.k); if (typeof v === 'string') t.value = v; } });
  }
  doAction(a, node) {
    const app = this.app, d = app.doc;
    switch (a) {
      case 'add': { const spec = JSON.parse(node.dataset.add); const el = this.selEl(); if (spec.kind === 'image' && spec.o?.src && el?.type === 'image') { el.src = spec.o.src; this.changed(); app.commit(); this.renderRight(); return; } this.addElement(spec); return; }
      case 'upload': this.pickImages(ups => ups.length && app.toast(`Đã thêm ${ups.length} ảnh — kéo thả vào trang nhé ✨`)); return;
      case 'tpl': this.addPage(node.dataset.v); return;
      case 'pageop': this.pageOp(node.dataset.v); return;
      case 'goto': { const i = +node.dataset.v; app.goTo(i < 0 ? 0 : this.book.spreadOfPage(i)); this.sel.surf = i < 0 ? 'cover' : d.pages[i].id; this.renderRight(); return; }
      case 'layer': this.select(this.sel.surf, node.dataset.v); return;
      case 'lhide': case 'llock': { const el = this.data().elements.find(e => e.id === node.dataset.v); if (a === 'lhide') el.hidden = !el.hidden; else el.locked = !el.locked; this.changed(); app.commit(); this.drawAll(); this.renderRight(); return; }
      case 'elact': this.act(node.dataset.v); return;
      case 'bgimg': this.pickImages(ups => { if (!ups[0]) return; this.data().bg = { type: 'image', src: 'asset:' + ups[0].id, dim: 0 }; this.changed(); app.commit(); this.renderRight(); }, false); return;
      case 'toy': this.addToy(node.dataset.v); return;
      case 'toysel': this.toySel = node.dataset.v; app.toys.showRing(this.toySel); app.toys.hop(this.toySel); this.renderRight(); this.renderLeft(); return;
      case 'toyop': this.toyOp(node.dataset.v); return;
      case 'theme': { const th = THEMES[node.dataset.v]; if (th.comingSoon) return app.toast(`Chủ đề “${th.name}” đang được vẽ — sắp có! 🎨`); if (th.key === d.theme) return; app.setTheme(th.key); app.commit(); return; }
      case 'chaticon': this.pickImages(ups => { if (!ups[0]) return; d.chat.icon = 'image'; d.chat.iconImage = 'asset:' + ups[0].id; app.applySite(); app.commit(); this.renderRight(); }, false); return;
      case 'chattry': app.chat.toggle(true); return;
      case 'export': downloadJSON(d, `${(d.site.brand || 'sach').replace(/\W+/g, '-')}-book.json`); return;
      case 'import': $('fileJson').click(); return;
      case 'reset': if (!confirm('Khôi phục toàn bộ sách về mẫu ban đầu của chủ đề? Ảnh đã tải lên vẫn được giữ. (Có thể Ctrl+Z)')) return; { const nd = app.theme.defaultDoc(app.theme); app.applyDoc(nd); app.commit(); app.toast('Đã khôi phục mẫu'); } return;
      case 'wipe': if (!confirm('Xoá dữ liệu đã lưu trong trình duyệt và tải lại?')) return; clearDoc().then(() => location.reload()); return;
    }
  }
  async importJSON(file) {
    try { const nd = await readJSONFile(file); if (!nd.pages || !nd.cover) throw 0; this.app.applyDoc(nd, false); this.app.commit(); this.app.saveSoon(); this.app.toast('Đã nhập sách ✓'); }
    catch { this.app.toast('File JSON không hợp lệ'); }
  }

  /* ================= LEFT PANEL ================= */
  renderLeft() {
    const a = this.app, th = a.theme, pal = th.palette, t = a.tab, d = a.doc;
    const tile = (spec, ic, label, extra = '') => `<div class="tile ${extra}" draggable="true" data-do="add" data-add='${esc(JSON.stringify(spec))}' title="${esc(label)} — bấm để thêm hoặc kéo vào trang">${ic}<span>${esc(label)}</span></div>`;
    let h = '';
    if (t === 'page') {
      h += `<div class="sec"><h3>Thành phần <small>kéo vào trang</small></h3><div class="grid">${Object.entries(ELEMENT_TYPES).map(([k, v]) => tile({ kind: k }, `<div class="ic">${v.icon}</div>`, v.label)).join('')}</div></div>`;
      const assets = Object.keys(d.assets || {}).reverse();
      h += `<div class="sec"><h3>Ảnh của bạn <small>${assets.length} ảnh</small></h3><div class="upload" data-do="upload">⬆ Tải ảnh lên<small>PNG, JPG, SVG… hoặc kéo ảnh từ máy thả thẳng lên trang</small></div>
        ${assets.length ? `<div class="grid" style="margin-top:8px">${assets.map(id => tile({ kind: 'image', o: { src: 'asset:' + id } }, `<img src="${d.assets[id]}" alt="">`, 'Ảnh', 'mini')).join('')}</div>` : ''}</div>`;
      h += `<div class="sec"><h3>Tranh động <small>chạy khi di chuột</small></h3><div class="grid g2">${Object.entries(th.arts).map(([k, v]) => tile({ kind: 'art', o: { src: 'art:' + k } }, `<img src="${thumb(th.key + ':art:' + k, 160, 97, x => { x.scale(160 / 980, 97 / 596); v.draw(x, 980, 596, 1.4); })}" alt="">`, v.label, 'mini')).join('')}</div></div>`;
      h += `<div class="sec"><h3>Hình dán</h3><div class="grid g4">${Object.entries(th.stickers).map(([k, v]) => tile({ kind: 'sticker', o: { shape: k, color: k === 'cloud' ? '#ffffff' : pal.dots[Object.keys(th.stickers).indexOf(k) % pal.dots.length], color2: pal.yellow } }, `<img src="${thumb(th.key + ':st:' + k, 80, 80, x => { x.fillStyle = '#fdf3e1'; x.fillRect(0, 0, 80, 80); v.draw(x, 80, 80, k === 'cloud' ? '#ffffff' : pal.dots[Object.keys(th.stickers).indexOf(k) % pal.dots.length], pal.yellow, 0); })}" alt="" style="height:40px;object-fit:contain">`, v.label, 'mini')).join('')}</div></div>`;
      h += `<div class="sec"><h3>Thêm trang theo mẫu</h3><div class="grid g2">${TEMPLATES.map(tp => `<div class="tile mini" data-do="tpl" data-v="${tp.key}" style="cursor:pointer"><img src="${this.tplThumb(tp.key)}" alt=""><span>${esc(tp.label)}</span></div>`).join('')}</div><p class="note">Trang mới được chèn ngay sau trang đang mở.</p></div>`;
    } else if (t === 'scene') {
      h += `<div class="sec"><h3>Đồ chơi 3D <small>bấm để thả vào phòng</small></h3><div class="grid">${Object.entries(th.toys).map(([k, v]) => `<div class="tile" data-do="toy" data-v="${k}" style="cursor:pointer"><div class="ic">${v.icon}</div><span>${esc(v.label)}</span></div>`).join('')}</div>
        <p class="note">Mỗi đồ chơi đổi được màu, chữ, kích thước. Kéo trên sàn để di chuyển, <b>Shift + lăn chuột</b> để xoay.</p></div>`;
      h += `<div class="sec"><h3>Trong phòng <small>${d.toys.length} món</small></h3><div class="layers">${d.toys.map(q => `<div class="layer ${q.id === this.toySel ? 'on' : ''}" data-do="toysel" data-v="${q.id}"><b class="t">${th.toys[q.type]?.icon || '?'}</b><span>${esc(th.toys[q.type]?.label || q.type)}</span></div>`).join('')}</div></div>`;
    } else {
      h += `<div class="sec"><h3>Chủ đề · bối cảnh</h3>${Object.values(THEMES).map(x => `<div class="theme-card ${x.key === d.theme ? 'on' : ''} ${x.comingSoon ? 'soon' : ''}" data-do="theme" data-v="${x.key}"><div class="pv">${x.preview.map(c => `<i style="background:${c}"></i>`).join('')}</div><div><b>${esc(x.name)}</b><small>${esc(x.tagline)}</small></div><span class="tag">${x.key === d.theme ? 'Đang dùng' : x.comingSoon ? 'Sắp có' : 'Chọn'}</span></div>`).join('')}
        <p class="note">Mỗi chủ đề mang theo sàn/nền 3D, ánh sáng, bộ đồ chơi, nền trang, tranh động và hình dán riêng — nội dung trang của bạn được giữ nguyên.</p></div>`;
      h += `<div class="sec" data-o="book"><h3>Bìa sách 3D</h3>${F.color('cloth', 'Vải bìa', d.book.cloth, [...th.swatches.slice(0, 8)])}${F.color('spine', 'Gáy sách', d.book.spine, th.swatches.slice(0, 8))}</div>`;
      h += `<div class="sec"><h3>Dữ liệu</h3><div class="btns"><button class="btn" data-do="export">⬇ Xuất JSON</button><button class="btn" data-do="import">⬆ Nhập JSON</button></div><div class="btns" style="margin-top:6px"><button class="btn warn" data-do="reset">↺ Khôi phục mẫu</button></div><p class="note">Mọi thay đổi tự lưu trong trình duyệt (IndexedDB). Xuất JSON để sao lưu hoặc chuyển máy.</p></div>`;
    }
    this.left.innerHTML = h;
    this.targets.book = { get: () => this.app.doc.book, change: () => this.rebuildBookSoon() };
    const up = this.left.querySelector('.upload');
    if (up) {
      up.addEventListener('dragover', e => { e.preventDefault(); e.stopPropagation(); up.classList.add('over'); });
      up.addEventListener('dragleave', () => up.classList.remove('over'));
      up.addEventListener('drop', async e => { e.preventDefault(); e.stopPropagation(); up.classList.remove('over'); const ups = await this.upload([...e.dataTransfer.files]); if (ups.length) this.app.toast(`Đã thêm ${ups.length} ảnh ✨`); });
    }
  }
  tplThumb(key) {
    const th = this.app.theme;
    return thumb(th.key + ':tpl:' + key, 160, 100, x => {
      const p = newPage(th, key), [c, cx] = mkCanvas(PX, PY);
      renderPage(cx, p, { theme: th, doc: this.app.doc, t: 1.4, playing: false, hint: false, surfId: p.id });
      x.drawImage(c, 0, 0, 160, 100);
    });
  }

  /* ================= RIGHT PANEL ================= */
  renderRight() {
    const t = this.app.tab;
    this.right.innerHTML = t === 'page' ? this.rPage() : t === 'scene' ? this.rScene() : this.rSite();
  }
  rPage() {
    const el = this.selEl();
    return el ? this.rElement(el) : this.rPagePanel();
  }
  rElement(el) {
    const a = this.app, th = a.theme, sw = th.swatches, d = a.doc, [lab, ic] = TYPE_INFO[el.type] || [el.type, '?'];
    const fonts = FONT_OPTIONS, W = [[400, 'Thường'], [600, 'Vừa'], [800, 'Đậm']];
    this.targets.el = {
      get: () => this.selEl(),
      change: (k, v, live) => {
        const e = this.selEl(); if (!e) return;
        if (k === '_href') { e.href = v === 'custom' ? (e.href?.startsWith('#') ? 'https://' : e.href) : v; this.renderRight(); }
        if (k === '_art') { e.src = v ? 'art:' + v : ''; }
        if (k === 'shape' || k === 'kind' || k === 'type') this.renderRight();
        this.changed(); if (GEO.has(k) || k === 'locked' || k === 'hidden') this.drawAll();
        if (!live && (k === 'locked' || k === 'hidden')) this.renderRight();
      },
    };
    let h = `<div class="sec" data-o="el"><h3>${ic} ${lab} <small>${this.sel.surf === 'cover' ? 'trên bìa' : 'trang ' + (this.book.pageIndex(this.sel.surf) + 1)}</small></h3>`;
    const txt = () => F.select('font', 'Phông chữ', el.font, fonts) + F.range('size', 'Cỡ chữ', el.size, 8, 180) + F.seg('weight', 'Độ đậm', el.weight, W, 'num');
    if (el.type === 'text') h += F.area('text', 'Nội dung <small>(nhấp đúp lên trang để sửa trực tiếp)</small>', el.text) + txt() + F.color('color', 'Màu chữ', el.color, sw) + F.seg('align', 'Căn lề', el.align || 'left', [['left', '⇤'], ['center', '↔'], ['right', '⇥']]) + F.range('lh', 'Giãn dòng', el.lh || 1.15, .8, 2.2, .05) + F.check('italic', 'Chữ nghiêng', el.italic);
    if (el.type === 'button') {
      const pages = d.pages.map((p, i) => ['#page:' + p.id, `→ Trang ${i + 1}: ${p.title}`]);
      const opts = [['#next', 'Lật sang trang sau'], ['#prev', 'Lật về trang trước'], ['#cover', 'Gấp về bìa'], ['#chat', 'Mở khung chat'], ...pages, ['custom', '🔗 Liên kết ngoài / email…']];
      const cur = opts.some(o => o[0] === el.href) ? el.href : 'custom';
      h += F.text('label', 'Chữ trên nút', el.label) + F.select('_href', 'Khi bấm', cur, opts) + (cur === 'custom' ? F.text('href', 'Địa chỉ', el.href, 'https://… hoặc mailto:…') : '') +
        txt() + F.color('bg', 'Màu nền', el.bg, sw) + F.color('fg', 'Màu chữ', el.fg, sw) + F.range('radius', 'Bo góc', Math.min(el.radius ?? 999, 100), 0, 100) + F.range('borderW', 'Viền', el.borderW || 0, 0, 12) + (el.borderW ? F.color('borderC', 'Màu viền', el.borderC || el.fg, sw) : '');
    }
    if (el.type === 'image') {
      const isArt = el.src?.startsWith('art:'), real = isArt ? '' : resolveSrc(el.src, d);
      h += `<div class="row">${real ? `<img src="${real}" style="width:72px;height:52px;object-fit:cover;border-radius:8px">` : ''}<div class="btns" style="flex:1"><button class="btn pri" data-do="elact" data-v="img">⬆ ${el.src && !isArt ? 'Thay ảnh' : 'Tải ảnh lên'}</button></div></div>` +
        F.select('_art', 'Tranh động', isArt ? el.src.slice(4) : '', [['', isArt ? '— bỏ tranh —' : '— (đang dùng ảnh) —'], ...Object.entries(th.arts).map(([k, v]) => [k, v.label])]) +
        F.seg('fit', 'Cách vừa khung', el.fit || 'cover', [['cover', 'Lấp đầy'], ['contain', 'Vừa khít']]) + F.range('radius', 'Bo góc', el.radius || 0, 0, 160) + F.range('borderW', 'Viền', el.borderW || 0, 0, 30) + (el.borderW ? F.color('borderC', 'Màu viền', el.borderC || '#ffffff', sw) : '') +
        `<p class="note">Mẹo: kéo ảnh từ máy (hoặc từ “Ảnh của bạn”) thả thẳng lên khung này để thay.</p>`;
    }
    if (el.type === 'sticker') h += `<div class="row col"><label>Hình</label><div class="grid g4">${Object.entries(th.stickers).map(([k, v]) => `<div class="tile mini ${k === el.shape ? 'sel' : ''}" data-k="shape" data-v="${k}" title="${esc(v.label)}"><img src="${thumb(th.key + ':st:' + k, 80, 80, x => { x.fillStyle = '#fdf3e1'; x.fillRect(0, 0, 80, 80); v.draw(x, 80, 80, k === 'cloud' ? '#ffffff' : th.palette.dots[Object.keys(th.stickers).indexOf(k) % th.palette.dots.length], th.palette.yellow, 0); })}" style="height:34px;object-fit:contain"></div>`).join('')}</div></div>` + F.color('color', 'Màu chính', el.color, sw) + F.color('color2', 'Màu phụ', el.color2 || th.palette.yellow, sw);
    if (el.type === 'bubble') h += F.area('text', 'Lời thoại', el.text) + txt() + F.color('bg', 'Màu bong bóng', el.bg, sw) + F.color('fg', 'Màu chữ', el.fg, sw) + F.seg('tail', 'Đuôi', el.tail || 'left', [['left', '◣ Trái'], ['none', 'Không'], ['right', 'Phải ◢']]) + F.check('italic', 'Chữ nghiêng', el.italic);
    if (el.type === 'shape') h += F.seg('kind', 'Dạng', el.kind, [['rect', '▢ Chữ nhật'], ['circle', '◯ Tròn'], ['blob', '☁ Mềm']]) + F.color('fill', 'Màu nền', el.fill, ['transparent', ...sw]) + (el.kind === 'rect' ? F.range('radius', 'Bo góc', el.radius || 0, 0, 200) : '') + F.range('strokeW', 'Viền', el.strokeW || 0, 0, 20) + (el.strokeW ? F.color('stroke', 'Màu viền', el.stroke, sw) : '');
    if (el.type === 'toc') h += `<p class="note">Mục lục tự liệt kê các trang có bật “Hiện trong mục lục”. Khách bấm vào dòng nào sẽ lật tới trang đó.</p>` + F.select('font', 'Phông chữ', el.font, fonts) + F.range('size', 'Cỡ chữ', el.size, 14, 44) + F.color('color', 'Màu chữ', el.color, sw) + F.color('accent', 'Màu số trang', el.accent, sw);
    h += `</div><div class="sec" data-o="el"><h3>Vị trí & chuyển động</h3>${F.xy(el, [['x', 'X'], ['y', 'Y'], ['w', 'Rộng'], ['h', 'Cao']])}
      ${F.range('rot', 'Xoay', el.rot || 0, -180, 180)}${F.range('opacity', 'Độ rõ', el.opacity ?? 1, .05, 1, .05)}${F.select('anim', 'Hiệu ứng', el.anim || 'none', ANIMS)}
      ${F.check('locked', 'Khoá (không kéo nhầm)', el.locked)}${F.check('hidden', 'Ẩn tạm thời', el.hidden)}
      <div class="btns" style="margin-top:10px"><button class="btn" data-do="elact" data-v="dup">⧉ Nhân bản</button><button class="btn" data-do="elact" data-v="up">⬆ Lên</button><button class="btn" data-do="elact" data-v="down">⬇ Xuống</button></div>
      <div class="btns" style="margin-top:6px"><button class="btn warn full" data-do="elact" data-v="del">🗑 Xoá thành phần</button></div></div>
      <div class="sec"><p class="note">⌨ Mũi tên: dịch 1px (Shift: 10px) · Ctrl+D: nhân bản · Enter: sửa chữ · Esc: bỏ chọn</p></div>`;
    return h;
  }
  rPagePanel() {
    const a = this.app, th = a.theme, d = a.doc, id = this.sel.surf, data = this.data();
    if (!data) return `<div class="empty"><span class="big">📖</span>Mở sách tới một trang để chỉnh sửa.<br>Dùng thanh ← → ở dưới.</div>`;
    const isCover = id === 'cover', idx = this.book.pageIndex(id), bg = data.bg || { type: 'color', color: '#fff' };
    this.targets.page = {
      get: () => this.data(),
      change: (k, v, live) => {
        const p = this.data();
        if (k === '_bgType') { const cur = p.bg || {}; p.bg = v === 'preset' ? { type: 'preset', name: 'paper' } : v === 'color' ? { type: 'color', color: cur.color || th.palette.cream } : v === 'gradient' ? { type: 'gradient', from: th.palette.yellow, to: th.palette.red, angle: 90 } : { type: 'image', src: cur.src || '', dim: 0 }; this.renderRight(); if (v === 'image' && !p.bg.src) this.doAction('bgimg'); }
        if (k === 'title' || k === 'inToc') { this.book.markAll(); if (!live) { this.ver++; this.renderRight(); } return; }
        this.changed();
        if (k === 'bg.name' && !live) this.renderRight();
      },
    };
    let h = `<div class="sec" data-o="page"><h3>${isCover ? '📕 Bìa sách' : `📄 Trang ${idx + 1}`} <small>bấm vào thành phần để sửa</small></h3>`;
    if (!isCover) h += F.text('title', 'Tên trang', data.title) + F.check('inToc', 'Hiện trong mục lục', data.inToc);
    h += F.seg('_bgType', 'Nền trang', bg.type, [['preset', 'Mẫu'], ['color', 'Màu'], ['gradient', 'Chuyển'], ['image', 'Ảnh']]);
    if (bg.type === 'preset') h += `<div class="grid" style="margin-top:8px">${Object.entries(th.backgrounds).filter(([k]) => k !== 'endpaper').map(([k, v]) => `<div class="tile mini ${k === bg.name ? 'sel' : ''}" data-k="bg.name" data-v="${k}" title="${esc(v.label)}"><img src="${thumb(th.key + ':bg:' + k, 120, 75, x => { x.scale(120 / PX, 75 / PY); v.draw(x, PX, PY, 1); })}" alt=""><span>${esc(v.label)}</span></div>`).join('')}</div>`;
    if (bg.type === 'color') h += F.color('bg.color', 'Màu nền', bg.color, th.swatches);
    if (bg.type === 'gradient') h += F.color('bg.from', 'Từ màu', bg.from, th.swatches) + F.color('bg.to', 'Đến màu', bg.to, th.swatches) + F.range('bg.angle', 'Hướng', bg.angle ?? 90, 0, 360, 5);
    if (bg.type === 'image') h += `<div class="btns" style="margin-top:8px"><button class="btn pri" data-do="bgimg">⬆ ${bg.src ? 'Đổi ảnh nền' : 'Chọn ảnh nền'}</button></div>` + F.range('bg.dim', 'Làm tối', bg.dim || 0, 0, .8, .05);
    h += `</div>`;
    const els = [...data.elements].reverse();
    h += `<div class="sec"><h3>Các lớp <small>${els.length} thành phần · trên cùng ở đầu</small></h3><div class="layers">${els.map(e => `<div class="layer" data-do="layer" data-v="${e.id}"><b class="t">${TYPE_INFO[e.type]?.[1] || '?'}</b><span style="${e.hidden ? 'opacity:.4' : ''}">${esc(elName(e))}</span><i data-do="lhide" data-v="${e.id}" title="Ẩn/hiện">${e.hidden ? '◌' : '👁'}</i><i data-do="llock" data-v="${e.id}" title="Khoá">${e.locked ? '🔒' : '·'}</i></div>`).join('') || '<div class="empty">Trang trống — kéo thành phần từ bên trái vào.</div>'}</div></div>`;
    if (!isCover) h += `<div class="sec"><h3>Thao tác trang</h3><div class="btns"><button class="btn" data-do="pageop" data-v="left">← Dời</button><button class="btn" data-do="pageop" data-v="dup">⧉ Nhân đôi</button><button class="btn" data-do="pageop" data-v="right">Dời →</button></div><div class="btns" style="margin-top:6px"><button class="btn warn full" data-do="pageop" data-v="del">🗑 Xoá trang này</button></div></div>`;
    h += `<div class="sec"><h3>Mục lục sách <small>${d.pages.length} trang</small></h3><div class="pagelist"><div class="pg ${isCover ? 'on' : ''}" data-do="goto" data-v="-1"><b>bìa</b><span>Bìa sách</span></div>${d.pages.map((p, i) => `<div class="pg ${p.id === id ? 'on' : ''}" data-do="goto" data-v="${i}"><b>tr.${String(i + 1).padStart(2, '0')}</b><span>${esc(p.title)}</span>${p.inToc ? '' : '<small title="không hiện trong mục lục">◌</small>'}</div>`).join('')}</div></div>`;
    return h;
  }
  rScene() {
    const a = this.app, th = a.theme, t = this.selToy(), d = a.doc;
    if (t) {
      const def = th.toys[t.type];
      this.targets.toyp = { get: () => this.selToy()?.props, change: () => { const q = this.selToy(); if (q) { a.toys.rebuild(q); } } };
      this.targets.toy = { get: () => this.selToy(), change: () => { const q = this.selToy(); if (q) a.toys.sync(q); } };
      const fields = def.fields.map(([k, l, type, min, max, step]) => type === 'color' ? F.color(k, l, t.props[k], th.swatches) : type === 'range' ? F.range(k, l, t.props[k], min, max, step) : F.text(k, l, t.props[k])).join('');
      return `<div class="sec" data-o="toyp"><h3>${def.icon} ${esc(def.label)} <small>tuỳ biến</small></h3>${fields}</div>
        <div class="sec" data-o="toy"><h3>Vị trí trong phòng</h3>${F.range('x', 'Trái ↔ phải', t.x, -7.5, 7.5, .05)}${F.range('z', 'Xa ↕ gần', t.z, -6, 6, .05)}${F.range('y', 'Độ cao', t.y || 0, 0, 1.5, .01)}${F.range('ry', 'Xoay', t.ry || 0, 0, 360, 1, 'deg')}${F.range('s', 'Kích thước', t.s || 1, .3, 3, .05)}
        <div class="btns" style="margin-top:10px"><button class="btn" data-do="toyop" data-v="hop">🦘 Nhảy thử</button><button class="btn" data-do="toyop" data-v="dup">⧉ Nhân bản</button></div><div class="btns" style="margin-top:6px"><button class="btn warn full" data-do="toyop" data-v="del">🗑 Cất đồ chơi đi</button></div></div>`;
    }
    this.targets.scene = { get: () => this.app.doc.scene, change: () => a.applyScene() };
    return `<div class="sec" data-o="scene"><h3>☀ Nắng chiều qua cửa sổ</h3>${F.range('sunAzimuth', 'Hướng nắng', d.scene.sunAzimuth, 0, 360)}${F.range('sunElevation', 'Độ cao', d.scene.sunElevation, 12, 80)}${F.range('sunIntensity', 'Độ sáng', d.scene.sunIntensity, .2, 2, .05)}${F.check('motes', 'Bụi nắng lấp lánh', d.scene.motes !== false)}</div>
      <div class="empty"><span class="big">🧸</span>Bấm vào một đồ chơi trong phòng để đổi màu, kích thước, xoay — hoặc thêm đồ chơi mới từ bên trái.</div>`;
  }
  rSite() {
    const a = this.app, d = a.doc, s = d.site, c = d.chat, sw = a.theme.swatches;
    this.targets.site = { get: () => this.app.doc.site, change: () => a.applySite() };
    this.targets.chat = {
      get: () => this.app.doc.chat,
      change: (k, v, live) => {
        const ch = this.app.doc.chat;
        if (k === '_replies') ch.replies = v.split(',').map(x => x.trim()).filter(Boolean);
        if (k === 'icon' && v === 'image' && !ch.iconImage) return this.doAction('chaticon');
        a.applySite(); if (!live && (k === 'icon' || k === 'enabled')) this.renderRight();
      },
    };
    const icons = Object.keys(CHAT_ICONS).map(k => `<button data-k="icon" data-v="${k}" class="${c.icon === k ? 'on' : ''}" title="${CHAT_ICON_LABELS[k]}" style="background:${c.color};color:#2a1606">${CHAT_ICONS[k]}</button>`).join('') +
      `<button data-k="icon" data-v="image" class="${c.icon === 'image' ? 'on' : ''}" title="Ảnh tải lên" style="background:${c.color}">${c.iconImage ? `<img src="${resolveSrc(c.iconImage, d)}">` : '⬆'}</button>`;
    return `<div class="sec" data-o="site"><h3>🏠 Trang chủ</h3>${F.text('brand', 'Tên thương hiệu', s.brand)}${F.text('title', 'Tiêu đề', s.title)}${F.text('accent', 'Chữ nghiêng', s.accent)}${F.text('sub', 'Dòng phụ', s.sub)}${F.text('cta', 'Nút góc phải', s.cta)}${F.text('ctaHref', 'Liên kết nút', s.ctaHref, 'mailto:… / https://… / #page:… / #chat')}</div>
      <div class="sec" data-o="chat"><h3>💬 Nút chat</h3>${F.check('enabled', 'Hiện nút chat', c.enabled)}
        ${c.enabled ? `<div class="row col"><label>Biểu tượng</label><div class="ico-pick">${icons}</div></div>${c.icon === 'image' ? '<div class="btns" style="margin-top:6px"><button class="btn" data-do="chaticon">⬆ Đổi ảnh biểu tượng</button></div>' : ''}
        ${F.color('color', 'Màu nút', c.color, sw)}${F.seg('side', 'Vị trí', c.side, [['left', '◧ Trái'], ['right', 'Phải ◨']])}${F.text('title', 'Tiêu đề khung', c.title)}${F.area('greeting', 'Lời chào', c.greeting)}${F.text('_replies', 'Gợi ý nhanh', (c.replies || []).join(', '), 'cách nhau bằng dấu phẩy')}${F.area('autoReply', 'Trả lời tự động', c.autoReply, 2)}
        <div class="btns" style="margin-top:10px"><button class="btn pri" data-do="chattry">💬 Mở thử khung chat</button></div>` : ''}</div>`;
  }
}
