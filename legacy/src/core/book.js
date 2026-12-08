// The 3D picture book: hard cover + N paper leaves with a page-curl deformation.
// Every page surface is a CanvasTexture painted from document data by render.js.
import * as THREE from 'three';
import { mkCanvas, clamp, lerp, ease, PX, PY } from './util.js';
import { renderPage, isAnimated } from './render.js';

export const PW = 1.6, PH = 1.0, SEG = 40, E = 0.0035, CT = 0.035, CW = PW + 0.05, CH = PH + 0.08;
export const COVER_H = Math.round(PX * CH / CW); // cover canvas keeps the board's aspect

class Leaf {
  constructor(book, k, frontId, backId) {
    this.k = k; this.theta = 0; this.dirty = true;
    this.ry = book.pageTop0 + (book.NL - k) * E; this.ly = book.coverP + k * E;
    const g = new THREE.BufferGeometry(), n = (SEG + 1) * 2;
    const pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
    for (let j = 0; j < 2; j++) for (let i = 0; i <= SEG; i++) { const v = j * (SEG + 1) + i; uv[v * 2] = i / SEG; uv[v * 2 + 1] = j === 0 ? 1 : 0; }
    for (let i = 0; i < SEG; i++) { const a = i, b = i + 1, c = SEG + 1 + i, d = SEG + 2 + i; idx.push(a, c, b, b, c, d); }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    this.geo = g;
    const mk = (id, side) => {
      const s = book.surface(id); book.setMirror(s, side === THREE.BackSide);
      const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: s.tex, side, roughness: .88, color: '#e6e1d9' }));
      m.castShadow = m.receiveShadow = true; m.userData = { surfId: id, back: side === THREE.BackSide };
      book.group.add(m); book.pickables.push(m); return m;
    };
    this.front = mk(frontId, THREE.FrontSide); this.back = mk(backId, THREE.BackSide);
    this.frontId = frontId; this.backId = backId;
    this.update();
  }
  update() {
    const th = this.theta, bend = .75 * Math.sin(2 * th), y0 = lerp(this.ry, this.ly, th / Math.PI) + Math.sin(th) * .01;
    const p = this.geo.attributes.position, ds = PW / SEG; let x = 0, y = 0;
    for (let i = 0; i <= SEG; i++) {
      if (i > 0) { const u = (i - .5) / SEG, phi = clamp(th + bend * Math.pow(u, 1.3), 0, Math.PI); x += Math.cos(phi) * ds; y += Math.sin(phi) * ds; }
      p.setXYZ(i, x, y0 + y, -PH / 2); p.setXYZ(SEG + 1 + i, x, y0 + y, PH / 2);
    }
    p.needsUpdate = true; this.geo.computeVertexNormals(); this.geo.computeBoundingSphere();
  }
}

export class Book {
  constructor(scene, renderer) {
    this.scene = scene; this.aniso = renderer.capabilities.getMaxAnisotropy();
    this.group = new THREE.Group(); scene.add(this.group);
    this.surfaces = new Map(); this.dirty = new Set(); this.turns = []; this.pickables = [];
    this.spread = 0; this.tilt = .12;
    this.opts = { hint: true, skipId: null };
    this.hovered = null; this.playAll = false; this.playing = new Set(); this.frameAcc = 0;
  }
  surface(id, w = PX, h = PY) {
    let s = this.surfaces.get(id);
    if (!s) {
      const [cv, ctx] = mkCanvas(w, h), t = new THREE.CanvasTexture(cv);
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.aniso;
      s = { id, cv, ctx, tex: t, t: 1.4 }; this.surfaces.set(id, s);
    }
    return s;
  }
  setMirror(s, m) {
    const t = s.tex; t.wrapS = m ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
    t.repeat.x = m ? -1 : 1; t.offset.x = m ? 1 : 0; t.needsUpdate = true;
  }
  data(id) { return id === 'cover' ? this.doc.cover : this.doc.pages.find(p => p.id === id); }
  pageIndex(id) { return this.doc.pages.findIndex(p => p.id === id); }
  spreadOfPage(i) { return i < 0 ? 0 : i % 2 === 0 ? i / 2 + 1 : (i + 1) / 2 + 1; }

  build(doc, theme) {
    this.doc = doc; this.theme = theme;
    this.group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); [].concat(o.material).forEach(m => m.dispose()); } });
    this.group.clear(); this.pickables = [];
    const keep = new Set(['cover', 'endpaper', 'endpaperM', ...doc.pages.map(p => p.id)]);
    for (const [id, s] of this.surfaces) if (!keep.has(id)) { s.tex.dispose(); this.surfaces.delete(id); }

    const n = doc.pages.length;
    this.NL = Math.max(1, Math.ceil(n / 2));
    this.MAXS = n % 2 === 0 ? this.NL + 1 : this.NL;
    this.pageTop0 = CT + 0.001; this.coverP = this.pageTop0 + this.NL * E + 0.0015;

    const bk = doc.book || {};
    const cloth = new THREE.MeshStandardMaterial({ color: bk.cloth || '#2569c2', roughness: .8 });
    for (const id of ['endpaper', 'endpaperM']) { const s = this.surface(id); this.setMirror(s, id === 'endpaperM'); theme.backgrounds.endpaper.draw(s.ctx, PX, PY, 0); s.tex.needsUpdate = true; }
    const endTex = this.surface('endpaper').tex;
    const endMat = () => new THREE.MeshStandardMaterial({ map: endTex, roughness: .9 });

    const board = new THREE.Mesh(new THREE.BoxGeometry(CW, CT, CH), [cloth, cloth, endMat(), cloth, cloth, cloth]);
    board.position.set(CW / 2 - .01, CT / 2, 0); board.castShadow = board.receiveShadow = true; board.userData = { book: true };
    const pageBlock = new THREE.Mesh(new THREE.BoxGeometry(PW - .004, .0015, PH - .004),
      [0, 1, 2, 3, 4, 5].map(i => i === 2 ? endMat() : new THREE.MeshStandardMaterial({ color: '#f3e6c8', roughness: 1 })));
    pageBlock.position.set(PW / 2, CT - .0005, 0);
    this.spine = new THREE.Mesh(new THREE.BoxGeometry(0.022, 1, CH), new THREE.MeshStandardMaterial({ color: bk.spine || '#E2452C', roughness: .7 }));
    this.spine.position.x = -0.012; this.spine.castShadow = true;
    this.group.add(board, pageBlock, this.spine);

    this.coverPivot = new THREE.Group(); this.coverPivot.position.set(0, this.coverP, 0); this.group.add(this.coverPivot);
    const cs = this.surface('cover', PX, COVER_H);
    const coverBox = new THREE.Mesh(new THREE.BoxGeometry(CW, CT, CH),
      [cloth, cloth, new THREE.MeshStandardMaterial({ map: cs.tex, roughness: .7 }), endMat(), cloth, cloth]);
    coverBox.position.set(CW / 2 - .01, CT / 2, 0); coverBox.castShadow = coverBox.receiveShadow = true;
    coverBox.userData = { surfId: 'cover', cover: true }; this.coverPivot.add(coverBox);
    const pivot = this.coverPivot;
    const coverTurn = { theta: 0, dirty: true, update() { pivot.rotation.z = this.theta; } };
    this.pickables.push(coverBox, board);

    const leaves = [];
    for (let k = 1; k <= this.NL; k++) {
      const f = doc.pages[2 * k - 2], b = doc.pages[2 * k - 1];
      leaves.push(new Leaf(this, k, f.id, b ? b.id : 'endpaperM'));
    }
    this.leaves = leaves;
    this.turns = [coverTurn, ...leaves];
    this.spread = clamp(this.spread, 0, this.MAXS);
    this.turns.forEach((t, i) => { t.theta = i < this.spread ? Math.PI : 0; t.tw = null; t.dirty = true; });
    this.paintAll();
  }

  /* ---- painting ---- */
  markDirty(id) { if (id) this.dirty.add(id); }
  markAll() { this.dirty.add('cover'); this.doc.pages.forEach(p => this.dirty.add(p.id)); }
  paint(id, playing = false) {
    const data = this.data(id); if (!data) return;
    const s = this.surface(id, PX, id === 'cover' ? COVER_H : PY);
    renderPage(s.ctx, data, { theme: this.theme, doc: this.doc, t: s.t, playing, hint: this.opts.hint && id !== 'cover', surfId: id, skipId: this.opts.skipId });
    s.tex.needsUpdate = true;
  }
  paintAll() { this.markAll(); this.flush(); }
  flush() { for (const id of this.dirty) this.paint(id, this.playing.has(id)); this.dirty.clear(); }

  // hovered / previewed pages play their animations at 30 fps
  tick(dt, paused) {
    const want = new Set();
    if (!paused) {
      const ids = this.playAll ? this.visibleSurfaces().map(v => v.id) : this.hovered ? [this.hovered] : [];
      ids.forEach(id => { if (isAnimated(this.data(id))) want.add(id); });
    }
    for (const id of this.playing) if (!want.has(id)) { this.playing.delete(id); this.dirty.add(id); }
    for (const id of want) { this.playing.add(id); this.surface(id).t += dt; }
    this.frameAcc += dt;
    if (this.frameAcc > 1 / 30) { this.frameAcc = 0; for (const id of this.playing) this.dirty.add(id); }
    this.flush();
  }

  /* ---- turning ---- */
  goTo(s) {
    s = clamp(s, 0, this.MAXS); if (s === this.spread) return false;
    const now = performance.now() / 1000, dir = s > this.spread ? 1 : -1, list = [];
    if (dir > 0) for (let i = this.spread; i < s; i++) list.push(i); else for (let i = this.spread - 1; i >= s; i--) list.push(i);
    list.forEach((idx, k) => { const t = this.turns[idx]; t.tw = { from: t.theta, to: dir > 0 ? Math.PI : 0, start: now + k * .13, dur: idx === 0 ? 1.1 : .9 }; });
    this.spread = s; return true;
  }
  isTurning() { return this.turns.some(t => t.tw || (t.theta > 1e-3 && t.theta < Math.PI - 1e-3)); }
  update(dt, flat) {
    const now = performance.now() / 1000;
    for (const t of this.turns) {
      if (t.tw) { const p = clamp((now - t.tw.start) / t.tw.dur, 0, 1); if (p > 0) { t.theta = lerp(t.tw.from, t.tw.to, ease(p)); t.dirty = true; } if (p >= 1) t.tw = null; }
      if (t.dirty) { t.update(); t.dirty = false; }
    }
    const open = this.turns[0].theta / Math.PI;
    this.tilt += ((flat ? 0 : .12) - this.tilt) * (1 - Math.exp(-dt * 5));
    this.group.position.x = -CW / 2 * (1 - open) * .98; this.group.rotation.y = this.tilt * (1 - open);
    this.spine.scale.y = lerp(this.coverP + CT, this.pageTop0, open); this.spine.position.y = this.spine.scale.y / 2;
    this.group.updateMatrixWorld(true);
  }

  /* ---- geometry queries ---- */
  visibleSurfaces() {
    const s = this.spread, pages = this.doc.pages, out = [];
    if (s === 0) return [{ id: 'cover', side: 'cover' }];
    const L = pages[2 * s - 3], Rp = pages[2 * s - 2];
    if (L) out.push({ id: L.id, side: 'left' });
    if (Rp) out.push({ id: Rp.id, side: 'right' });
    return out;
  }
  // world-space corners TL, TR, BR, BL of a visible surface (canvas orientation)
  corners(side) {
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    let pts, m = this.group.matrixWorld;
    if (side === 'cover') { m = this.coverPivot.matrixWorld; pts = [V(-.01, CT, -CH / 2), V(CW - .01, CT, -CH / 2), V(CW - .01, CT, CH / 2), V(-.01, CT, CH / 2)]; }
    else if (side === 'right') { const lf = this.leaves[this.spread - 1]; const yy = lf ? lf.ry : this.pageTop0; pts = [V(0, yy, -PH / 2), V(PW, yy, -PH / 2), V(PW, yy, PH / 2), V(0, yy, PH / 2)]; }
    else { const lf = this.leaves[this.spread - 2]; const yy = lf ? lf.ly : this.coverP; pts = [V(-PW, yy, -PH / 2), V(0, yy, -PH / 2), V(0, yy, PH / 2), V(-PW, yy, PH / 2)]; }
    return pts.map(p => p.applyMatrix4(m));
  }
  pick(ray) {
    const h = ray.intersectObjects(this.pickables, false)[0]; if (!h) return null;
    const ud = h.object.userData;
    let surfId = ud.surfId || null;
    if (ud.cover && h.face?.materialIndex !== 2) surfId = null;
    if (surfId === 'endpaperM') surfId = null;
    const s = surfId ? this.surface(surfId) : null;
    const u = h.uv ? (ud.back ? 1 - h.uv.x : h.uv.x) : 0, v = h.uv ? 1 - h.uv.y : 0;
    return { hit: h, surfId, x: s ? u * s.cv.width : 0, y: s ? v * s.cv.height : 0, u, right: this.group.worldToLocal(h.point.clone()).x > 0, back: !!ud.back, cover: !!ud.cover || !!ud.book };
  }
}
