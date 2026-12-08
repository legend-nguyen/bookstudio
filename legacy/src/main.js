// Entry point: scene, camera choreography, public "view" mode, and the app object the editor drives.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Book, PW, PH, CW, CH } from './core/book.js';
import { ToyManager } from './scene/toys.js';
import { Chat } from './ui/chat.js';
import { getTheme } from './themes/index.js';
import { loadDoc, saveDoc, History } from './core/store.js';
import { onImageLoaded, hitTest, tocLayout } from './core/render.js';
import { clamp, debounce, esc } from './core/util.js';
import { Editor } from './ui/editor.js';

const $ = id => document.getElementById(id);

/* ---------- boot ---------- */
await Promise.race([
  Promise.all(['800 40px "Inter Tight"', '400 20px Inter', 'italic 400 30px "Playfair Display"', '500 14px "JetBrains Mono"', '700 30px "Baloo 2"'].map(f => document.fonts.load(f, 'Aă'))),
  new Promise(r => setTimeout(r, 2500)),
]).catch(() => {});

let doc = await loadDoc();
let theme = getTheme(doc?.theme);
if (!doc || !doc.pages || !doc.cover) doc = theme.defaultDoc(theme);
doc.assets ||= {};

const canvas = $('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;

const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.05, 60);
camera.up.set(0, 0, -1); // keeps "screen up" = −z in every view, incl. straight top-down

const book = new Book(scene, renderer);
const toys = new ToyManager(scene);
const chat = new Chat($('chat'));
let env = null;

/* ---------- the app object (shared with editor.js) ---------- */
const app = {
  get doc() { return doc; }, get theme() { return theme; },
  book, toys, chat, camera, renderer, scene, canvas,
  mode: 'view', tab: 'page', paused: false,
  history: new History(),
  saveState: $('saveState'),
  // persist + undo point
  commit() {
    if (app.history.commit(doc)) { app.saveSoon(); app.editor?.syncUndo(); }
  },
  saveSoon: (() => { const d = debounce(() => saveDoc(doc).then(() => { app.saveState.textContent = 'Đã lưu ✓'; }).catch(() => { app.saveState.textContent = 'Lỗi lưu!'; }), 600); return () => { app.saveState.textContent = 'Đang lưu…'; d(); }; })(),
  // repaint page(s) after data change
  markDirty(id) { id ? book.markDirty(id) : book.markAll(); },
  rebuildBook() { book.build(doc, theme); updateHud(); },
  applySite,
  applyScene() { env.setSun(doc.scene.sunAzimuth, doc.scene.sunElevation, doc.scene.sunIntensity); },
  // swap in a whole document (undo / import / reset); assets are kept unless the new doc has them
  applyDoc(d, keepAssets = true) {
    if (keepAssets) d.assets = { ...(d.assets || {}), ...doc.assets };
    d.assets ||= {};
    const tKey = d.theme;
    doc = d;
    if (tKey !== theme.key) setTheme(getTheme(tKey)); else { book.build(doc, theme); toys.build(doc.toys, theme); }
    app.applyScene(); applySite(); updateHud();
    app.editor?.refresh();
  },
  setTheme(key) { doc.theme = key; setTheme(getTheme(key)); app.applyScene(); applySite(); app.editor?.refresh(); },
  goTo(s) { const r = book.goTo(s); updateHud(); app.editor?.onSpread(); return r; },
  toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2200); },
  follow(href) { return followHref(href); },
};
window.__app = app; // handy for debugging in the console

function setTheme(th) {
  theme = th;
  env?.dispose(); env = theme.buildEnvironment(scene, renderer);
  const ui = theme.ui, r = document.documentElement.style;
  r.setProperty('--accent', ui.accent); r.setProperty('--accent-ink', ui.accentInk); r.setProperty('--glass', ui.glass); r.setProperty('--ink', ui.ink);
  r.setProperty('--wood', theme.palette.wood);
  book.build(doc, theme); toys.build(doc.toys, theme);
}
setTheme(theme);
app.applyScene();
app.history.reset(doc);

onImageLoaded(() => book.markAll());
document.fonts.addEventListener?.('loadingdone', () => book.markAll());

/* ---------- public site chrome ---------- */
function applySite() {
  const s = doc.site;
  $('brand').textContent = s.brand;
  $('heroTitle').innerHTML = `${esc(s.title)}<br><em>${esc(s.accent)}</em>`;
  $('heroSub').textContent = s.sub;
  const cta = $('cta'); cta.textContent = s.cta; cta.style.display = s.cta ? '' : 'none';
  cta.href = s.ctaHref?.startsWith('#') ? '#' : (s.ctaHref || '#');
  cta.onclick = e => { if (app.mode === 'edit') { e.preventDefault(); return; } if (s.ctaHref?.startsWith('#')) { e.preventDefault(); followHref(s.ctaHref); } };
  document.title = `${s.brand} — ${s.title} ${s.accent}`;
  chat.update(doc.chat, doc);
}
applySite();

function updateHud() {
  const s = book.spread, M = book.MAXS;
  $('hero').classList.toggle('hide', s > 0 && !(app.mode === 'edit' && app.tab === 'site'));
  $('hud').classList.toggle('show', s > 0);
  const vis = book.visibleSurfaces();
  $('pageLbl').textContent = s === 0 ? 'bìa' : s === M && vis.length < 2 ? 'hết' : vis.map(v => 'tr.' + String(book.pageIndex(v.id) + 1).padStart(2, '0')).join(' – ');
}
$('tocBtn').onclick = () => { const i = doc.pages.findIndex(p => p.elements.some(e => e.type === 'toc')); app.goTo(i >= 0 ? book.spreadOfPage(i) : 1); };
$('prevBtn').onclick = () => app.goTo(book.spread - 1);
$('nextBtn').onclick = () => app.goTo(book.spread + 1);
$('closeBtn').onclick = () => app.goTo(0);
$('home').onclick = e => { e.preventDefault(); if (app.mode === 'view') app.goTo(0); };
const pauseBtn = $('pauseBtn');
pauseBtn.onclick = () => { app.paused = !app.paused; pauseBtn.textContent = app.paused ? 'chạy tiếp' : 'tạm dừng'; };

function followHref(href) {
  if (!href) return false;
  if (href === '#next') return app.goTo(book.spread + 1), true;
  if (href === '#prev') return app.goTo(book.spread - 1), true;
  if (href === '#cover') return app.goTo(0), true;
  if (href === '#chat') return chat.toggle(true), true;
  if (href.startsWith('#page:')) {
    const k = href.slice(6); let i = doc.pages.findIndex(p => p.id === k);
    if (i < 0 && /^\d+$/.test(k)) i = clamp(+k, 0, doc.pages.length - 1);
    if (i >= 0) app.goTo(book.spreadOfPage(i));
    return true;
  }
  if (/^mailto:|^tel:/.test(href)) { location.href = href; return true; }
  if (/^https?:/.test(href)) { open(href, '_blank', 'noopener'); return true; }
  return false;
}

/* ---------- camera choreography ---------- */
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tPos = new THREE.Vector3(), tLook = new THREE.Vector3();
const mouse = new THREE.Vector2();
const cssVar = n => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(n)) || 0;
function cameraTarget() {
  const tanY = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)), tanX = tanY * camera.aspect, cam = theme.camera || {};
  const editing = app.mode === 'edit';
  if (editing && app.tab === 'page') {
    // straight top-down, page canvases map 1:1 onto screen rectangles between the panels
    const L = cssVar('--L'), R = cssVar('--R'), T = cssVar('--T'), B = 70;
    const availW = Math.max(200, innerWidth - L - R - 60), availH = Math.max(200, innerHeight - T - B - 50);
    let cx = 0, cz = 0, w = 2 * PW, h = PH;
    if (book.spread === 0) { const c = book.corners('cover'); cx = (c[0].x + c[2].x) / 2; cz = (c[0].z + c[2].z) / 2; w = CW; h = CH; }
    const wpp = Math.max(w * 1.04 / availW, h * 1.08 / availH);
    const d = wpp * innerHeight / (2 * tanY);
    const ox = (L + innerWidth - R) / 2 - innerWidth / 2, oy = (T + 10 + innerHeight - B) / 2 - innerHeight / 2;
    tLook.set(cx - ox * wpp, 0.04, cz - oy * wpp); tPos.set(tLook.x, 0.04 + d, tLook.z + 1e-4);
    return;
  }
  if (editing && app.tab === 'scene') {
    const L = cssVar('--L'), R = cssVar('--R');
    const frac = (innerWidth - L - R) / innerWidth, d = Math.max(9.5 / (2 * tanX * frac), 6.4 / (2 * tanY)), el = THREE.MathUtils.degToRad(60);
    const shift = ((L - R) / 2) / innerWidth * 2 * tanX * d;
    tLook.set(.1 - shift, 0, -.1); tPos.set(tLook.x, Math.sin(el) * d, tLook.z + Math.cos(el) * d);
    return;
  }
  const open = book.spread > 0;
  if (!open) {
    const d = Math.max(7.2, 3.9 / tanX * .78), el = THREE.MathUtils.degToRad(cam.overviewEl || 56);
    tLook.set(.25, 0, -.45); tPos.set(tLook.x + .2, Math.sin(el) * d, tLook.z + Math.cos(el) * d);
  } else {
    const d = Math.max(3.5 / (2 * tanX), 1.3 / (2 * tanY)) * 1.16, el = THREE.MathUtils.degToRad(cam.openEl || 70);
    tLook.set(0, .04, .02); tPos.set(0, Math.sin(el) * d, tLook.z + Math.cos(el) * d);
  }
  if (app.mode === 'edit') { const L = cssVar('--L'), R = cssVar('--R'); const sh = (R - L) / innerWidth * 2 * tanX * tPos.distanceTo(tLook) * .5; tLook.x += sh; tPos.x += sh; }
  else { tPos.x += mouse.x * .12; tPos.z += mouse.y * .08; }
}
cameraTarget(); camPos.copy(tPos).add(new THREE.Vector3(0, 1.2, 1)); camLook.copy(tLook);
app.snapCamera = () => { cameraTarget(); camPos.copy(tPos); camLook.copy(tLook); };

/* ---------- picking (view mode) ---------- */
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
app.ray = ray;
app.setNdc = e => { ndc.set(e.clientX / innerWidth * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(ndc, camera); return ray; };
let drag = null, down = null, hoverToy = null;
function pagePx() {
  const m = book.group.matrixWorld, a = new THREE.Vector3(0, .05, 0).applyMatrix4(m).project(camera), b = new THREE.Vector3(PW, .05, 0).applyMatrix4(m).project(camera);
  return Math.abs(b.x - a.x) * innerWidth / 2;
}
// what's under the pointer on a page: element link / toc row
function linkAt(p) {
  if (!p?.surfId) return null;
  const data = book.data(p.surfId); if (!data) return null;
  const h = hitTest(data, p.x, p.y);
  if (!h) return null;
  if (h.el.type === 'button' && h.el.href) return { href: h.el.href };
  if (h.el.href) return { href: h.el.href };
  if (h.el.type === 'toc') { const r = (tocLayout.get(h.el.id) || []).find(r => h.ly >= r.y0 && h.ly < r.y1); if (r) return { href: '#page:' + doc.pages[r.pageIndex].id }; }
  return null;
}
canvas.addEventListener('pointerdown', e => {
  if (app.mode !== 'view') return app.editor?.canvasDown(e);
  app.setNdc(e); down = [e.clientX, e.clientY];
  const p = book.pick(ray);
  if (p && p.surfId && p.surfId !== 'cover' && book.spread > 0) {
    if (p.right && p.u > .8 && book.spread < book.MAXS) drag = { t: book.turns[book.spread], idx: book.spread, x: e.clientX, th0: 0, moved: false };
    else if (!p.right && p.u < .2) drag = { t: book.turns[book.spread - 1], idx: book.spread - 1, x: e.clientX, th0: Math.PI, moved: false };
  }
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove', e => {
  if (app.mode !== 'view') return app.editor?.canvasMove(e);
  app.setNdc(e); mouse.set(ndc.x, -ndc.y);
  if (drag) {
    const dx = e.clientX - drag.x; if (Math.abs(dx) > 6) drag.moved = true;
    if (drag.moved) { drag.t.tw = null; drag.t.theta = clamp(drag.th0 - dx / (pagePx() * 1.6) * Math.PI, 0, Math.PI); drag.t.dirty = true; }
    return;
  }
  const p = book.pick(ray);
  book.hovered = p?.surfId && p.surfId !== 'cover' ? p.surfId : (p?.surfId === 'cover' ? 'cover' : null);
  const toy = toys.pick(ray);
  if (toy && toy !== hoverToy) toys.hop(toy);
  hoverToy = toy;
  canvas.style.cursor = linkAt(p) || p || toy ? 'pointer' : 'default';
});
canvas.addEventListener('pointerleave', () => { book.hovered = null; mouse.set(0, 0); });
canvas.addEventListener('pointerup', e => {
  if (app.mode !== 'view') return app.editor?.canvasUp(e);
  if (drag && drag.moved) {
    const t = drag.t, done = t.theta > Math.PI / 2;
    t.tw = { from: t.theta, to: done ? Math.PI : 0, start: performance.now() / 1000, dur: .45 };
    book.spread = done ? drag.idx + 1 : drag.idx; updateHud(); drag = null; return;
  }
  drag = null;
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  app.setNdc(e);
  const p = book.pick(ray); if (!p) return;
  if (book.spread === 0) { app.goTo(1); return; }
  const link = linkAt(p);
  if (link && followHref(link.href)) return;
  app.goTo(book.spread + (p.right ? 1 : -1));
});
addEventListener('keydown', e => {
  if (app.mode !== 'view' || e.target.closest?.('input,textarea')) return;
  if (e.key === 'ArrowRight') app.goTo(book.spread + 1);
  if (e.key === 'ArrowLeft') app.goTo(book.spread - 1);
  if (e.key === 'Escape') app.goTo(0);
});

/* ---------- editor ---------- */
app.editor = new Editor(app);
$('editBtn').onclick = () => app.editor.enter();
app.updateHud = updateHud;
app.cameraTarget = cameraTarget;

/* ---------- loop ---------- */
addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });
const clock = new THREE.Clock(); let elapsed = 0, first = true;
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), .05);
  if (!app.paused) elapsed += dt;
  const flat = app.mode === 'edit' && app.tab === 'page';
  book.update(dt, flat);
  cameraTarget();
  const k = 1 - Math.exp(-dt * (app.mode === 'edit' ? 4.5 : 2.4));
  camPos.lerp(tPos, k); camLook.lerp(tLook, k);
  camera.position.copy(camPos); camera.lookAt(camLook); camera.updateMatrixWorld();
  book.tick(dt, app.paused);
  toys.update(dt, app.paused);
  env.update(dt, elapsed, app.paused, doc.scene.motes !== false);
  app.editor.frame(dt);
  renderer.render(scene, camera);
  if (first) { first = false; $('loader').classList.add('done'); }
});
updateHud();
