// Places theme toys (doc.toys) into the scene, keeps them in sync with data, handles hop / spin / selection ring.
import * as THREE from 'three';

export class ToyManager {
  constructor(scene) {
    this.scene = scene; this.root = new THREE.Group(); scene.add(this.root);
    this.objs = new Map();
    this.ring = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 48).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: '#F6BD22', transparent: true, opacity: .9, depthWrite: false }));
    this.ring.visible = false; this.ring.renderOrder = 2; scene.add(this.ring);
    this.ringFor = null;
  }
  build(list, theme) {
    this.theme = theme;
    for (const id of [...this.objs.keys()]) this.remove(id);
    list.forEach(t => this.add(t));
  }
  add(t) {
    const def = this.theme.toys[t.type]; if (!def) return;
    const outer = new THREE.Group(), inner = def.build({ ...def.props, ...t.props });
    inner.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
    outer.add(inner); outer.userData = { id: t.id, inner, hop: 0 };
    this.root.add(outer); this.objs.set(t.id, outer); this.sync(t);
  }
  sync(t) {
    const o = this.objs.get(t.id); if (!o) return;
    o.position.set(t.x, t.y || 0, t.z); o.rotation.y = t.ry || 0; o.scale.setScalar(t.s || 1);
    o.userData.baseY = t.y || 0;
  }
  rebuild(t) { this.remove(t.id); this.add(t); }
  remove(id) {
    const o = this.objs.get(id); if (!o) return;
    o.traverse(m => { if (m.isMesh) { m.geometry.dispose(); [].concat(m.material).forEach(mt => { mt.map?.dispose(); mt.dispose(); }); } });
    this.root.remove(o); this.objs.delete(id);
  }
  pick(ray) {
    const h = ray.intersectObjects(this.root.children, true)[0]; if (!h) return null;
    let o = h.object; while (o && !o.userData?.id) o = o.parent;
    return o ? o.userData.id : null;
  }
  hop(id) { const o = this.objs.get(id); if (o && o.userData.hop <= 0) o.userData.hop = 1; }
  showRing(id) { this.ringFor = id; this.ring.visible = !!id; }
  update(dt, paused) {
    for (const o of this.objs.values()) {
      const u = o.userData;
      if (u.hop > 0) { u.hop = Math.max(0, u.hop - dt * 1.7); const s = Math.sin((1 - u.hop) * Math.PI); u.inner.position.y = s * .2; u.inner.rotation.y += dt * 3 * s; }
      if (!paused) (u.inner.userData.spinners || []).forEach(sp => { sp.obj.rotation[sp.axis] += sp.speed * dt; });
    }
    if (this.ringFor) {
      const o = this.objs.get(this.ringFor);
      if (!o) { this.showRing(null); return; }
      const box = new THREE.Box3().setFromObject(o), size = box.getSize(new THREE.Vector3());
      const r = Math.max(size.x, size.z) * .62 + .06;
      this.ring.position.set((box.min.x + box.max.x) / 2, .004, (box.min.z + box.max.z) / 2); this.ring.scale.setScalar(r);
      this.ring.material.opacity = .65 + Math.sin(performance.now() / 180) * .25;
    }
  }
}
