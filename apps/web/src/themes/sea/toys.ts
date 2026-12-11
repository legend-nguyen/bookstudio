// Sea toys: low-poly, rounded, every mesh casts a shadow (ToyManager sets it). Same contract as playroom's toys.
import * as THREE from 'three';
import { uid } from '@bs/shared';
import type { Toy, ToyProps } from '@bs/shared';
import { mkCanvas, type Ctx2D } from '../../core/canvas';
import type { Spinner, ToyDef, ToyField } from '../types';
import { P, SEA, paint, tex } from './palette';

const C = <K extends string>(k: K, l: string): ToyField<K> => [k, l, 'color'];
const X = <K extends string>(k: K, l: string): ToyField<K> => [k, l, 'text'];
// field keys must name real props (checked here; ToyDef itself stays covariant in its props)
const toy = <Pr extends ToyProps>(d: ToyDef<Pr> & { fields: ToyField<keyof Pr & string>[] }): ToyDef<Pr> => d;
const group = (...o: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...o); return g; };
/** n vertical bands cycling through cols (u runs along x). */
const bands = (cols: string[], n: number, w = 512, h = 64) => {
  const [cv, c] = mkCanvas(w, h);
  for (let i = 0; i < n; i++) { c.fillStyle = cols[i % cols.length]!; c.fillRect(i * w / n, 0, w / n + 1, h); }
  return [cv, c] as const;
};
const label = (c: Ctx2D, text: string, x: number, y: number, size: number, color: string) => {
  c.fillStyle = color; c.font = `800 ${size}px "Baloo 2"`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x, y);
};
/** Shape with UVs remapped so a canvas texture covers its [x0,x1]×[y0,y1] box (extrude/shape caps use raw shape coords). */
const fitTex = (t: THREE.Texture, x0: number, x1: number, y0: number, y1: number) => { t.repeat.set(1 / (x1 - x0), 1 / (y1 - y0)); t.offset.set(-x0 / (x1 - x0), -y0 / (y1 - y0)); return t; };

const toys: Record<string, ToyDef> = {
  ball: toy({ label: 'Bóng bãi biển', icon: '🏐', props: { c1: SEA.coral, c2: SEA.sun, c3: SEA.ocean }, fields: [C('c1', 'Múi 1'), C('c2', 'Múi 2'), C('c3', 'Múi 3')],
    build(p) {
      const [cv, c] = bands([p.c1, SEA.white, p.c2, SEA.white, p.c3, SEA.white], 6, 512, 256);
      c.fillStyle = SEA.white; c.fillRect(0, 0, 512, 16); c.fillRect(0, 240, 512, 16);
      const m = new THREE.Mesh(new THREE.SphereGeometry(.26, 32, 20), new THREE.MeshPhysicalMaterial({ map: tex(cv), roughness: .3, clearcoat: .8 }));
      m.position.y = .26; m.rotation.set(.35, .2, .15); return group(m);
    } }),
  bucket: toy({ label: 'Xô & xẻng', icon: '🪣', props: { bucket: SEA.coral, spade: SEA.sun }, fields: [C('bucket', 'Xô'), C('spade', 'Xẻng')],
    build(p) {
      const b = paint(p.bucket, .5); b.side = THREE.DoubleSide;
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(.17, .13, .28, 28, 1, true), b); wall.position.y = .14;
      const bottom = new THREE.Mesh(new THREE.CircleGeometry(.13, 28).rotateX(-Math.PI / 2), b); bottom.position.y = .004;
      const rim = new THREE.Mesh(new THREE.TorusGeometry(.17, .014, 8, 28).rotateX(Math.PI / 2), b); rim.position.y = .28;
      const handle = new THREE.Mesh(new THREE.TorusGeometry(.17, .007, 6, 24, Math.PI), paint('#f4f4f4', .4)); handle.position.y = .28; handle.rotation.y = .5;
      const s = paint(p.spade, .45);
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(.016, .016, .34, 10).rotateZ(Math.PI / 2), s); stick.position.set(.1, .02, 0);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(.03, .03, .1), s); grip.position.set(-.08, .02, 0);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(.15, .012, .13), s); blade.position.set(.33, .015, 0); blade.rotation.z = .08;
      const spade = group(stick, grip, blade); spade.position.set(.2, 0, .2); spade.rotation.y = -.6;
      return group(wall, bottom, rim, handle, spade);
    } }),
  starfish: toy({ label: 'Sao biển', icon: '⭐', props: { color: SEA.coral, dots: '#ffe2cf' }, fields: [C('color', 'Màu'), C('dots', 'Chấm')],
    build(p) {
      const s = new THREE.Shape();
      for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? .075 : .2; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .02, bevelEnabled: true, bevelSize: .025, bevelThickness: .022, bevelSegments: 4 }), paint(p.color, .55));
      m.rotation.x = -Math.PI / 2; m.position.y = .022;
      const g = group(m), dot = new THREE.SphereGeometry(.013, 8, 6), dm = paint(p.dots, .5);
      for (let k = 0; k < 5; k++) for (const d of [.06, .12]) { const a = k / 5 * Math.PI * 2 - Math.PI / 2, o = new THREE.Mesh(dot, dm); o.position.set(Math.cos(a) * d, .066, -Math.sin(a) * d); g.add(o); }
      return g;
    } }),
  shell: toy({ label: 'Vỏ sò', icon: '🐚', props: { color: '#ffe3d6', ribs: SEA.coral }, fields: [C('color', 'Màu vỏ'), C('ribs', 'Gân')],
    build(p) {
      const s = new THREE.Shape(); s.moveTo(-.04, -.03); s.lineTo(-.03, 0);
      for (let i = 0; i <= 40; i++) { const a = Math.PI * (.85 - i / 40 * .7), r = .17 + .012 * Math.abs(Math.sin(i / 40 * Math.PI * 7)); s.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      s.lineTo(.03, 0); s.lineTo(.04, -.03); s.lineTo(-.04, -.03);
      const [cv, c] = mkCanvas(256, 256); c.fillStyle = p.color; c.fillRect(0, 0, 256, 256);
      c.strokeStyle = p.ribs; c.globalAlpha = .7; c.lineWidth = 5; c.lineCap = 'round';
      for (let k = 0; k <= 8; k++) { const a = Math.PI * (.82 - k / 8 * .64); c.beginPath(); c.moveTo(128, 205); c.lineTo(128 + Math.cos(a) * 150, 205 - Math.sin(a) * 150); c.stroke(); }
      const t = fitTex(tex(cv), -.2, .2, -.05, .35);
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .015, bevelEnabled: true, bevelSize: .02, bevelThickness: .03, bevelSegments: 4 }), new THREE.MeshPhysicalMaterial({ map: t, roughness: .4, clearcoat: .6 }));
      m.rotation.x = -Math.PI / 2; m.position.y = .03; return group(m);
    } }),
  umbrella: toy({ label: 'Ô che nắng', icon: '⛱', props: { c1: SEA.coral, c2: SEA.white, tilt: .25 }, fields: [C('c1', 'Sọc 1'), C('c2', 'Sọc 2'), ['tilt', 'Độ nghiêng', 'range', 0, .6, .01]],
    build(p) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, 1.35, 10), paint('#f4efe6', .5)); pole.position.y = .675;
      const [cv] = bands([p.c1, p.c2], 8);
      const canopy = new THREE.Mesh(new THREE.ConeGeometry(.8, .3, 16, 1, true), new THREE.MeshStandardMaterial({ map: tex(cv), side: THREE.DoubleSide, roughness: .8 }));
      canopy.position.y = 1.27;
      const tip = new THREE.Mesh(new THREE.SphereGeometry(.03, 12, 8), paint(p.c1)); tip.position.y = 1.43;
      // `??` because props come from user JSON
      const stand = group(pole, canopy, tip); stand.rotation.z = (p.tilt as number | undefined) ?? .25;
      return group(stand);
    } }),
  castle: toy({ label: 'Lâu đài cát', icon: '🏰', props: { flag: SEA.coral, text: 'BIỂN', sand: '#e8c48a' }, fields: [X('text', 'Chữ trên cờ'), C('flag', 'Màu cờ'), C('sand', 'Màu cát')],
    build(p) {
      const sand = new THREE.MeshStandardMaterial({ color: p.sand, roughness: 1 }), g = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(.52, .16, .42), sand); base.position.y = .08; g.add(base);
      ([[-.22, -.17], [.22, -.17], [-.22, .17], [.22, .17]] as const).forEach(([x, z]) => {
        const t = new THREE.Mesh(new THREE.CylinderGeometry(.07, .085, .3, 14), sand); t.position.set(x, .15, z);
        const cap = new THREE.Mesh(new THREE.ConeGeometry(.085, .12, 14), sand); cap.position.set(x, .36, z); g.add(t, cap);
      });
      const keep = new THREE.Mesh(new THREE.CylinderGeometry(.12, .14, .4, 18), sand); keep.position.y = .2; g.add(keep);
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, b = new THREE.Mesh(new THREE.BoxGeometry(.05, .05, .05), sand); b.position.set(Math.cos(a) * .1, .42, Math.sin(a) * .1); b.rotation.y = -a; g.add(b); }
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .34, 8), paint('#f4efe6')); mast.position.y = .57; g.add(mast);
      const [cv, c] = mkCanvas(256, 140); c.fillStyle = p.flag; c.fillRect(0, 0, 256, 140); label(c, String(p.text).slice(0, 8), 128, 74, 64, SEA.white);
      const flag = new THREE.Mesh(new THREE.PlaneGeometry(.24, .13), new THREE.MeshStandardMaterial({ map: tex(cv), side: THREE.DoubleSide, roughness: .8 }));
      flag.position.set(.12, .67, 0); g.add(flag); return g;
    } }),
  surfboard: toy({ label: 'Ván lướt sóng', icon: '🏄', props: { c1: SEA.white, c2: SEA.ocean, text: 'SÓNG' }, fields: [C('c1', 'Màu ván'), C('c2', 'Sọc'), X('text', 'Chữ')],
    build(p) {
      const pts: THREE.Vector2[] = [];
      for (let i = 0; i <= 48; i++) { const a = i / 48 * Math.PI * 2, x = Math.cos(a) * .65; pts.push(new THREE.Vector2(x, Math.sin(a) * .19 * (1 - .3 * Math.max(0, Math.cos(a)) ** 2))); } // pointier nose
      const [cv, c] = mkCanvas(1024, 300); c.fillStyle = p.c1; c.fillRect(0, 0, 1024, 300);
      c.fillStyle = p.c2; c.fillRect(0, 128, 1024, 44); c.fillRect(0, 108, 1024, 8); c.fillRect(0, 184, 1024, 8);
      c.fillStyle = p.c1; c.beginPath(); c.ellipse(512, 150, 150, 48, 0, 0, 7); c.fill(); label(c, String(p.text).slice(0, 10), 512, 154, 62, p.c2);
      const t = fitTex(tex(cv), -.65, .65, -.19, .19);
      const m = new THREE.Mesh(new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: .02, bevelEnabled: true, bevelSize: .014, bevelThickness: .014, bevelSegments: 3 }), new THREE.MeshPhysicalMaterial({ map: t, roughness: .25, clearcoat: 1 }));
      m.rotation.x = -Math.PI / 2; m.position.y = .015; return group(m);
    } }),
  lifering: toy({ label: 'Phao bơi', icon: '🛟', props: { c1: SEA.coral, c2: SEA.white }, fields: [C('c1', 'Màu 1'), C('c2', 'Màu 2')],
    build(p) {
      const [cv] = bands([p.c1, p.c2], 8);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(.2, .07, 16, 40), new THREE.MeshPhysicalMaterial({ map: tex(cv), roughness: .4, clearcoat: .5 }));
      const rope = new THREE.Mesh(new THREE.TorusGeometry(.272, .009, 6, 48), new THREE.MeshStandardMaterial({ color: '#efe6d2', roughness: .9 }));
      const g = group(ring, rope); g.rotation.x = -Math.PI / 2; g.position.y = .07; return group(g);
    } }),
  flipflops: toy({ label: 'Dép tông', icon: '🩴', props: { sole: SEA.sun, strap: SEA.coral }, fields: [C('sole', 'Đế'), C('strap', 'Quai')],
    build(p) {
      const s = new THREE.Shape();
      for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, x = Math.cos(a) * .14, w = (.05 + .012 * Math.cos(a)) * (1 - .2 * Math.exp(-Math.pow((x + .01) / .045, 2))); if (i) s.lineTo(x, Math.sin(a) * w); else s.moveTo(x, 0); }
      const sole = new THREE.ExtrudeGeometry(s, { depth: .014, bevelEnabled: true, bevelSize: .006, bevelThickness: .006, bevelSegments: 2 }), sm = paint(p.sole, .7), st = paint(p.strap, .5);
      const flop = (z: number, ry: number) => {
        const m = new THREE.Mesh(sole, sm); m.rotation.x = -Math.PI / 2; m.position.y = .006;
        const strap = (side: number) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(.085, .026, 0), new THREE.Vector3(.04, .06, .02 * side), new THREE.Vector3(-.03, .03, .05 * side)]), 16, .008, 6), st);
        const f = group(m, strap(1), strap(-1)); f.position.z = z; f.rotation.y = ry; return f;
      };
      return group(flop(-.07, .08), flop(.08, -.12));
    } }),
  crab: toy({ label: 'Cua bò ngang', icon: '🦀', props: { color: '#ef5b3b' }, fields: [C('color', 'Màu mai')],
    build(p) {
      // faces +z (towards the camera), scuttles along x; every 8 s cycle it stops once, rears up and raises its snapping claws
      const shell = paint(p.color, .5), dark = paint('#1d1d1d', .3);
      const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
        const d = b.clone().sub(a), m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * .8, d.length(), 8), shell);
        m.position.copy(a).add(b).multiplyScalar(.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return m;
      };
      const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
      const body = new THREE.Mesh(new THREE.SphereGeometry(.12, 24, 16), shell); body.scale.set(1.25, .5, .9);
      const torso = group(body); torso.position.y = .08;
      const legs: { g: THREE.Group; s: number; k: number }[] = [], arms: { g: THREE.Group; jaw: THREE.Group; s: number }[] = [];
      for (const s of [-1, 1]) {
        for (let k = 0; k < 4; k++) {
          const g = group(rod(V(0, 0, 0), V(s * .09, .035, 0), .012), rod(V(s * .09, .035, 0), V(s * .15, -.07, 0), .01));
          g.position.set(s * .11, .07, .045 - k * .035); legs.push({ g, s, k });
        }
        const eye = new THREE.Mesh(new THREE.SphereGeometry(.017, 10, 8), dark); eye.position.set(s * .045, .08, .085);
        torso.add(rod(V(s * .035, 0, .07), V(s * .045, .07, .085), .007), eye);
        const jaw = group(new THREE.Mesh(new THREE.ConeGeometry(.013, .07, 8).rotateX(Math.PI / 2).translate(0, 0, .035), shell)); jaw.position.set(-s * .013, .025, .125);
        const finger = new THREE.Mesh(new THREE.ConeGeometry(.015, .075, 8).rotateX(Math.PI / 2), shell); finger.position.set(s * .013, .025, .16);
        const palm = new THREE.Mesh(new THREE.SphereGeometry(.036, 14, 10), shell); palm.scale.set(.85, .7, 1.3); palm.position.set(0, .025, .1);
        const g = group(rod(V(0, 0, 0), V(0, .02, .07), .018), palm, finger, jaw); g.position.set(s * .1, 0, .06);
        torso.add(g); arms.push({ g, jaw, s });
      }
      const rig = group(torso, ...legs.map(l => l.g)), A = .3;
      const ease = (u: number) => u * u * (3 - 2 * u);
      const tick = (t: number) => {
        const f = t % 8, out = f < 3, back = f >= 4.5 && f < 7.5;
        const u = out ? f / 3 : back ? (f - 4.5) / 3 : 0, walk = Math.sin(Math.PI * u); // 0 at both ends of a walk
        rig.position.x = out ? -A + 2 * A * ease(u) : back ? A - 2 * A * ease(u) : f < 4.5 ? A : -A;
        const r = f >= 3 && f < 4.5 ? Math.min(1, (f - 3) / .3, (4.5 - f) / .3) : 0; // threat pose envelope
        torso.position.y = .08 + Math.abs(Math.sin(t * 14)) * .008 * walk + r * .02; torso.rotation.x = -.25 * r;
        legs.forEach(({ g, s, k }) => { const ph = t * 16 + k * Math.PI / 2 + (s > 0 ? 0 : Math.PI);
          g.rotation.set(0, -s * (1.5 - k) * .32 + Math.sin(ph) * .2 * walk, s * Math.max(0, Math.cos(ph)) * .35 * walk); });
        arms.forEach(({ g, jaw, s }) => { g.rotation.set(.15 - r * 1.4, -s * .5 + s * r * .9, s * r * .2);
          jaw.rotation.y = -s * (.12 + r * (.35 + .25 * Math.sin(t * 20))); });
      };
      tick(0);
      const g = group(rig); g.userData.tick = tick; return g;
    } }),
  sailboat: toy({ label: 'Thuyền buồm nhỏ', icon: '⛵', props: { hull: SEA.coral, sail: SEA.white, text: 'Hè' }, fields: [C('hull', 'Thân thuyền'), C('sail', 'Cánh buồm'), X('text', 'Chữ trên buồm')],
    build(p) {
      const hull = new THREE.Mesh(new THREE.SphereGeometry(.2, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), paint(p.hull, .35)); hull.scale.set(1.6, .6, .7);
      const deck = new THREE.Mesh(new THREE.CircleGeometry(.2, 20).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#d9a066', roughness: .8 })); deck.scale.set(1.6, 1, .7);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(.01, .012, .58, 8), paint('#8a5a2b', .6)); mast.position.set(.02, .29, 0);
      const tri = new THREE.Shape(); tri.moveTo(0, 0); tri.lineTo(0, .46); tri.lineTo(-.28, 0); tri.lineTo(0, 0);
      const [cv, c] = mkCanvas(256, 384); c.fillStyle = p.sail; c.fillRect(0, 0, 256, 384); c.fillStyle = SEA.ocean; c.fillRect(0, 330, 256, 14); label(c, String(p.text).slice(0, 4), 170, 250, 72, p.hull);
      const sail = new THREE.Mesh(new THREE.ShapeGeometry(tri), new THREE.MeshStandardMaterial({ map: fitTex(tex(cv), -.3, 0, 0, .48), side: THREE.DoubleSide, roughness: .8 }));
      sail.position.set(0, .07, 0);
      const pennant = new THREE.Mesh(new THREE.ConeGeometry(.02, .09, 4).rotateZ(Math.PI / 2), paint(P.yellow)); pennant.position.set(.06, .56, 0);
      const rock = group(hull, deck, mast, sail, pennant); rock.position.y = .05;
      const g = group(rock);
      const spinners: Spinner[] = [{ obj: rock, axis: 'z', speed: 1.4, amp: .09 }, { obj: rock, axis: 'x', speed: .95, amp: .06 }];
      g.userData.spinners = spinners;
      return g;
    } }),
  chair: toy({ label: 'Ghế bãi biển', icon: '🪑', props: { c1: SEA.coral, c2: SEA.white, frame: '#c8935a' }, fields: [C('c1', 'Sọc 1'), C('c2', 'Sọc 2'), C('frame', 'Khung gỗ')],
    build(p) {
      // folding deck chair, side profile in x–y (faces +x): two crossed rails per side, a striped sling sagging between the rungs
      const W = .46, wood = paint(p.frame, .6), g = new THREE.Group();
      const bar = (x0: number, y0: number, x1: number, y1: number, z: number) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(x1 - x0, y1 - y0), .035, .025), wood);
        m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z); m.rotation.z = Math.atan2(y1 - y0, x1 - x0); return m;
      };
      const rung = (x: number, y: number) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(.014, .014, W + .1, 8).rotateX(Math.PI / 2), wood); m.position.set(x, y, 0); return m; };
      for (const s of [1, -1]) g.add(bar(.3, .015, -.36, .72, s * W / 2), bar(-.3, .015, .34, .32, s * (W / 2 + .03)));
      g.add(rung(-.36, .72), rung(.34, .32), rung(.06, .29));
      const curve = new THREE.CatmullRomCurve3([[-.355, .71], [-.24, .45], [-.08, .25], [.1, .21], [.26, .26], [.335, .32]].map(([x, y]) => new THREE.Vector3(x, y, 0)));
      // plane u runs across the sling (stripes run along it), v is remapped onto the curve
      const geo = new THREE.PlaneGeometry(W - .02, 1, 1, 30), pos = geo.attributes.position!;
      for (let i = 0; i < pos.count; i++) { const q = curve.getPoint(pos.getY(i) + .5); pos.setXYZ(i, q.x, q.y, pos.getX(i)); }
      geo.computeVertexNormals();
      const [cv] = bands([p.c1, p.c2], 7);
      g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex(cv), side: THREE.DoubleSide, roughness: .85 })));
      return g;
    } }),
};
export default toys;

const T = (type: string, x: number, z: number, ry = 0, extra: { y?: number; props?: ToyProps } = {}): Toy =>
  ({ id: uid('t'), type, x, z, y: 0, ry, s: 1, ...extra, props: { ...toys[type]!.props, ...(extra.props || {}) } });
/** ~20 toys around the book (|x| > 1.9 or |z| > .95) and on the sand (z > SHORE + .3), sailboats in the water. */
export function defaultToys(): Toy[] {
  return [
    T('umbrella', -3.1, -1.35, .3, { props: { tilt: .3 } }), T('umbrella', 3.75, -1.05, -.5, { props: { c1: SEA.ocean, c2: SEA.sun, tilt: .15 } }),
    T('ball', 2.75, -.25), T('ball', -1.5, -1.55, 0, { props: { c1: SEA.ocean, c2: SEA.coral, c3: SEA.sun } }),
    T('bucket', -2.6, .85, .4), T('castle', -3.35, .05, .3, { props: { text: 'HÈ' } }),
    T('surfboard', 3.3, 1.05, .45), T('lifering', 2.35, 1.25), T('flipflops', -1.15, 1.35, -.3),
    T('starfish', .35, 1.3, .4), T('starfish', -2.45, -.7, 1.1, { props: { color: SEA.sun } }), T('starfish', 2.2, -1.75, 2, { props: { color: '#ff9fb2' } }), T('starfish', -3.95, -.55, .6),
    T('shell', 1.25, 1.5, .3), T('shell', -.4, -1.3, -.5), T('shell', 1.0, -1.45, 2.1, { props: { color: '#fff3e6', ribs: SEA.ocean } }), T('shell', -3.7, 1.35, .8), T('shell', 3.95, .3, 1.4),
    T('chair', 3.05, -1.75, 2.2), T('crab', .6, -1.95, -.15),
    T('sailboat', -1.4, -3.05, .2), T('sailboat', 2.3, -3.3, -.4, { props: { hull: SEA.ocean, text: 'Biển' } }),
  ];
}
/** A random spot on the sand around the book (never on the book, never in the water). */
export const randomSpot = (): [number, number] => { const a = Math.random() * Math.PI * 2, r = 2.2 + Math.random() * 1.4; return [Math.cos(a) * r * 1.3, Math.sin(a) * r * .58]; }; // .58: ≥ .577 keeps r = 2.2 off the book at every angle, ≤ .583 keeps r = 3.6 out of the water
