// Love toys: rounded low-poly, every mesh casts a shadow (ToyManager sets it); parts merged per material (palette.ts merge).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { uid } from '@bs/shared';
import type { Toy, ToyProps } from '@bs/shared';
import { mkCanvas } from '../../core/canvas';
import { shared } from '../../core/dispose';
import type { Spinner, ToyDef, ToyField } from '../types';
import { glow } from '../wedding/toys';
import { glass, metal } from '../wedding/palette';
import { ROOM, room } from './environment';
import { HAND, L, merge, placed, satin, tex } from './palette';

const C = <K extends string>(k: K, l: string): ToyField<K> => [k, l, 'color'];
const X = <K extends string>(k: K, l: string): ToyField<K> => [k, l, 'text'];
const R = <K extends string>(k: K, l: string, a: number, b: number, s: number): ToyField<K> => [k, l, 'range', a, b, s];
const toy = <Pr extends ToyProps>(d: ToyDef<Pr> & { fields: ToyField<keyof Pr & string>[] }): ToyDef<Pr> => d;
const group = (...o: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...o); return g; };
const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); return o; };
const num = (v: string | number | undefined, d: number) => (typeof v === 'number' && isFinite(v) ? v : d); // props come from user JSON
const str = (v: string | number | undefined, d: string) => (typeof v === 'string' ? v : d);
const vc = (rough = .6, metalness = 0) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness });
const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => new THREE.Mesh(g, m);
const shade = (c: string, k: number) => '#' + new THREE.Color(c).multiplyScalar(k).getHexString();
type Part = [THREE.BufferGeometry, THREE.ColorRepresentation];
const rb = (w: number, h: number, d: number, x: number, y: number, z: number, col: THREE.ColorRepresentation, r = .02): Part => [new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)).translate(x, y, z), col];
const cyl = (r0: number, r1: number, h: number, x: number, y: number, z: number, col: THREE.ColorRepresentation, seg = 16): Part => [new THREE.CylinderGeometry(r0, r1, h, seg).translate(x, y, z), col];
/** Cylinder facing +z (lens, pedal disc). */
const disc = (r: number, h: number, x: number, y: number, z: number, col: THREE.ColorRepresentation, seg = 16): Part => [new THREE.CylinderGeometry(r, r, h, seg).rotateX(Math.PI / 2).translate(x, y, z), col];
const lathe = (pts: [number, number][], seg = 28) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
const up = new THREE.Vector3(0, 1, 0);
/** Thin tube from a to b (stems, bike frame). */
const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number, col: THREE.ColorRepresentation): Part => { const d = b.clone().sub(a);
  return [new THREE.CylinderGeometry(r * .8, r, d.length(), 6).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), col]; };
/** Soft rising wisps (additive sprites); returns a tick for userData. */
const steam = (g: THREE.Group, spots: [number, number, number][]) => {
  const s = spots.flatMap(([x, y, z]) => [0, 1, 2].map(k => ({ sp: at(glow('#FFFFFF', .07, 0), x, y, z), x, y, z, ph: k / 3 })));
  s.forEach(q => g.add(q.sp));
  return (t: number) => s.forEach((q, i) => { const f = (t * .35 + q.ph) % 1; q.sp.position.set(q.x + Math.sin(t * 1.3 + i) * .012 * f, q.y + f * .2, q.z); q.sp.scale.setScalar(.04 + f * .1); q.sp.material.opacity = .1 * Math.sin(f * Math.PI); });
};
const FLAME_GEO = shared(new THREE.ConeGeometry(.012, .045, 8).translate(0, .022, 0)), FLAME_MAT = shared(new THREE.MeshBasicMaterial({ color: '#FFD9A0', toneMapped: false }));
const flame = () => mesh(FLAME_GEO, FLAME_MAT); // shared by every candle
/** Orange-tabby fur: wavy dark bands across v (rings around a pole-aligned sphere), fading out near the poles. */
const tabby = (fur: string) => {
  const [cv, c] = mkCanvas(128, 256); c.fillStyle = fur; c.fillRect(0, 0, 128, 256); c.strokeStyle = shade(fur, .72); c.lineCap = 'round';
  for (let y = 10; y < 250; y += 15) { c.globalAlpha = Math.min(1, Math.max(0, (Math.sin(Math.PI * y / 256) - .4) * 2.5)); c.lineWidth = 3 + (y % 4); c.beginPath(); for (let x = 0; x <= 128; x += 8) c.lineTo(x, y + Math.sin(x * .09 + y) * 4); c.stroke(); }
  return new THREE.MeshStandardMaterial({ map: tex(cv), roughness: .9 });
};
/** Violin-shaped fig leaf on a 4×8 grid: cupped across, drooping at the tip; base at origin, tip toward +y. */
const figLeaf = (len: number) => {
  const g = new THREE.PlaneGeometry(1, 1, 4, 8), p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i), v = p.getY(i) + .5, w = len * .62 * Math.sqrt(Math.sin(Math.PI * (v * .9 + .05))) * (.45 + .65 * v), x = u * w;
    p.setXYZ(i, x, v * len, x * x * 3 - v * v * len * .35); }
  g.computeVertexNormals(); return g;
};

const toys: Record<string, ToyDef> = {
  mugs: toy({ label: 'Đôi cốc', icon: '☕', props: { c1: L.terracotta, c2: '#E8E1D5', i1: 'N', i2: 'L', steam: 1 },
    fields: [C('c1', 'Cốc 1'), C('c2', 'Cốc 2'), X('i1', 'Chữ cốc 1'), X('i2', 'Chữ cốc 2'), R('steam', 'Hơi nóng (0 tắt · 1 bật)', 0, 1, 1)],
    build(p) {
      const g = new THREE.Group();
      ([[-.075, str(p.c1, L.terracotta), str(p.i1, ''), -.1], [.075, str(p.c2, '#E8E1D5'), str(p.i2, ''), .25]] as const).forEach(([x, col, ini, ry], k) => {
        const m = mesh(merge([cyl(.056, .05, .12, 0, .06, 0, col, 24), cyl(.051, .05, .012, 0, .006, 0, '#B9A58E', 24), [new THREE.TorusGeometry(.03, .01, 6, 14, Math.PI).rotateZ(-Math.PI / 2).translate(.055, .064, 0), col],
          cyl(.05, .05, .004, 0, .108, 0, '#4A3426', 24)]), vc(.4));
        const cup = at(group(m), x, 0, k ? .03 : -.03); cup.rotation.y = ry; g.add(cup);
        const t = [...ini.trim()].slice(0, 2).join('');
        if (t) { // embossed initial on a curved band facing +z
          const lum = new THREE.Color(col).getHSL({ h: 0, s: 0, l: 0 }).l, [cv, c] = mkCanvas(128, 96);
          c.font = '600 72px Georgia, "Times New Roman", serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = shade(col, lum > .6 ? .72 : 1.35); c.fillText(t, 64, 52);
          cup.add(mesh(new THREE.CylinderGeometry(.0575, .0555, .06, 16, 1, true, -.6, 1.2).translate(0, .065, 0), new THREE.MeshStandardMaterial({ map: tex(cv), transparent: true, alphaTest: .3, roughness: .4 })));
        }
      });
      if (num(p.steam, 1) >= .5) g.userData.tick = steam(g, [[-.075, .12, -.03], [.075, .12, .03]]);
      return g;
    } }),
  recordPlayer: toy({ label: 'Máy hát đĩa than', icon: '💿', props: { labelColor: L.terracotta, speed: 1 }, fields: [C('labelColor', 'Màu nhãn đĩa'), R('speed', 'Tốc độ quay', 0, 3, .1)],
    build(p) {
      const base = mesh(merge([rb(.5, .1, .4, 0, .05, 0, L.oak, .03), cyl(.012, .012, .02, -.2, .1, .16, L.ink, 8), cyl(.012, .012, .02, -.16, .1, .16, L.ink, 8)]), vc(.5));
      const disc = mesh(merge([cyl(.17, .17, .008, 0, 0, 0, '#1C1A19', 36), [new THREE.TorusGeometry(.12, .002, 4, 36).rotateX(Math.PI / 2), '#2E2B29'], cyl(.055, .055, .009, 0, 0, 0, str(p.labelColor, L.terracotta), 24), cyl(.006, .006, .02, 0, 0, 0, '#ccc', 8)]), vc(.3));
      const platter = at(group(disc), -.05, .106, 0);
      const arm = mesh(merge([cyl(.02, .024, .04, .19, .12, -.13, '#BDB6AC', 12), [new THREE.CylinderGeometry(.005, .005, .23, 6).rotateX(Math.PI / 2).rotateY(.5).translate(.14, .145, -.03), '#BDB6AC'], rb(.02, .015, .035, .09, .14, .07, L.ink, .004)]), vc(.3));
      // smoked dust cover, propped open on its back hinge
      const lid = at(group(mesh(new RoundedBoxGeometry(.5, .07, .38, 2, .01).translate(0, -.035, .19), glass('#2A2624', .12))), 0, .1, -.19); lid.rotation.x = -1.5;
      const spinners: Spinner[] = [{ obj: platter, axis: 'y', speed: -3.5 * num(p.speed, 1), music: true }]; // ~33 rpm at 1
      const g = group(base, platter, arm, lid); g.userData.spinners = spinners; return g;
    } }),
  plant: toy({ label: 'Cây bàng Singapore', icon: '🪴', props: { pot: '#B8673F', size: 1 }, fields: [C('pot', 'Màu chậu'), R('size', 'Kích thước', .4, 2, .05)],
    build(p) {
      const pc = str(p.pot, '#B8673F'), parts: Part[] = [], greens = ['#3F5A32', '#4E6B3A', '#5C7A44'];
      const trunk = [new THREE.Vector3(0, .3, 0), new THREE.Vector3(.03, .9, .02), new THREE.Vector3(-.02, 1.55, .03)];
      parts.push(rod(trunk[0]!, trunk[1]!, .022, '#6B5640'), rod(trunk[1]!, trunk[2]!, .016, '#6B5640'));
      for (let i = 0; i < 24; i++) {
        const f = i / 23, a = i * 2.4, y = .55 + f * 1.05, x = .03 - f * .05, len = .36 + Math.sin(i * 1.7) * .05 + (1 - f) * .08;
        parts.push([figLeaf(len).rotateX(1.25 - f * .75).rotateY(a).translate(x + Math.sin(a) * .03, y, Math.cos(a) * .03), greens[i % 3]!]);
      }
      const pot = mesh(merge([[lathe([[0, 0], [.15, 0], [.2, .33], [.218, .335], [.218, .37], [.2, .37], [.195, .35], [0, .35]]), pc], cyl(.192, .192, .006, 0, .35, 0, '#4A3A2E', 24)]), vc(.85));
      const leaves = mesh(merge(parts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45, side: THREE.DoubleSide }));
      const g = group(pot, leaves); g.scale.setScalar(num(p.size, 1)); return group(g);
    } }),
  cat: toy({ label: 'Mèo mướp', icon: '🐈', props: { fur: '#D9894A', patch: '#F4EBDD', pose: 0 }, fields: [C('fur', 'Màu lông'), C('patch', 'Màu đốm'), R('pose', 'Dáng (0 cuộn tròn · 1 ngồi)', 0, 1, 1)],
    build(p) {
      const fur = str(p.fur, '#D9894A'), patch = str(p.patch, '#F4EBDD'), sit = num(p.pose, 0) >= .5, furMat = tabby(fur);
      const tail = <G extends THREE.BufferGeometry>(g: G) => { const uv = g.attributes.uv!; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), .25 + uv.getX(i) * .5); return g; }; // stripes across the tail
      const furMesh = (gs: THREE.BufferGeometry[]) => { const m = mergeGeometries(gs.map(g => g.index ? g.toNonIndexed() : g)); if (!m) throw new Error('cat: merge failed'); return mesh(m, furMat); };
      if (sit) {
        const ear = (x: number, y: number, z: number, r: [number, number, number]) => placed(new THREE.ConeGeometry(.03, .055, 4), x, y, z, r);
        const cat = group(furMesh([placed(new THREE.SphereGeometry(.12, 16, 12), 0, .12, 0, [0, 0, 0], [1, 1.2, .9]), new THREE.SphereGeometry(.085, 14, 10).translate(0, .3, .03), ear(-.045, .38, .03, [0, 0, .3]), ear(.045, .38, .03, [0, 0, -.3]),
          tail(new THREE.TorusGeometry(.12, .022, 6, 14, Math.PI)).rotateX(Math.PI / 2).translate(0, .02, 0)]),
          mesh(merge([[placed(new THREE.SphereGeometry(.07, 10, 8), 0, .17, .08, [0, 0, 0], [1, 1.4, .7]), patch], [placed(new THREE.SphereGeometry(.03, 8, 6), 0, .285, .1, [0, 0, 0], [1.3, .9, .7]), patch]]), vc(.85))), g = group(cat);
        g.userData.tick = (t: number) => { const b = 1 + Math.sin(t * 1.6) * .025; cat.scale.set(1, b, 1 + (b - 1) * .5); };
        return g;
      }
      // Curled asleep: crescent body hugging its tapered tail, head tucked on the front paws, face (+z of `head`) toward the viewer.
      const bodyGeo = new THREE.SphereGeometry(.15, 28, 18).rotateZ(Math.PI / 2).scale(1.3, .62, 1), bp = bodyGeo.attributes.position!;
      for (let i = 0; i < bp.count; i++) { const x = bp.getX(i); bp.setZ(i, bp.getZ(i) + 1.6 * x * x); } // bend both ends toward +z
      bodyGeo.computeVertexNormals();
      const curve = new THREE.CatmullRomCurve3([[-.2, .05, -.03], [-.215, .03, .08], [-.11, .022, .17], [.03, .022, .205], [.12, .026, .2]].map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      const tube = new THREE.TubeGeometry(curve, 32, .026, 10), tp = tube.attributes.position!, c = new THREE.Vector3(), v = new THREE.Vector3();
      for (let i = 0; i <= 32; i++) { curve.getPointAt(i / 32, c); for (let j = 0; j <= 10; j++) { const n = i * 11 + j; v.fromBufferAttribute(tp, n).sub(c).multiplyScalar(1 - .5 * i / 32).add(c); tp.setXYZ(n, v.x, v.y, v.z); } } // taper to the tip
      tube.computeVertexNormals();
      const body = group(furMesh([bodyGeo.translate(0, .085, 0), placed(new THREE.SphereGeometry(.1, 16, 12).rotateZ(Math.PI / 2), -.11, .1, -.03, [0, 0, 0], [1, .8, 1.05]), tail(tube), new THREE.SphereGeometry(.013, 8, 6).translate(.12, .026, .2)]),
        mesh(merge([[placed(new THREE.SphereGeometry(.06, 12, 10), .07, .065, .145, [0, -.3, 0], [1.1, .6, .4]), patch], ...[[.12, .15], [.21, .14]].map(([x, z]) => [placed(new THREE.SphereGeometry(.026, 10, 8), x!, .022, z!, [0, -.35, 0], [1, .62, 1.6]), patch] as Part)]), vc(.85)));
      const face: Part[] = [...[-1, 1].map(s => [placed(new THREE.SphereGeometry(.024, 12, 8), s * .016, -.024, .06, [0, 0, 0], [1, .8, .9]), patch] as Part), [placed(new THREE.SphereGeometry(.03, 10, 8), 0, -.045, .045, [0, 0, 0], [1.2, .6, .9]), patch],
        [placed(new THREE.SphereGeometry(.009, 8, 6), 0, -.008, .08, [0, 0, 0], [1.25, .75, .8]), '#C98B7B'],
        ...[-1, 1].map(s => [new THREE.TorusGeometry(.013, .003, 4, 10, Math.PI).rotateZ(Math.PI + s * .2).rotateY(s * .45).translate(s * .03, .016, .073), '#2E221A'] as Part), // closed eyes ∪
        ...[-1, 1].flatMap(s => [-1, 0, 1].map(k => rod(new THREE.Vector3(s * .028, -.026, .062), new THREE.Vector3(s * .1, -.03 + k * .014, .045), .0011, '#EFE6D8')))];
      const pink = new THREE.MeshStandardMaterial({ color: '#D9A08E', roughness: .9 }), earMat = new THREE.MeshStandardMaterial({ color: fur, roughness: .9 });
      const ears = [-1, 1].map(s => { const flick = group(mesh(new THREE.ConeGeometry(.034, .062, 12).translate(0, .031, 0).scale(1, 1, .45), earMat), mesh(new THREE.ConeGeometry(.022, .044, 10).translate(0, .022, .009).scale(1, 1, .35), pink));
        at(group(flick), s * .042, .05, -.012).rotation.set(-.3, 0, -s * .42); return flick; });
      const H = new THREE.Vector3(.17, .1, .1), head = at(group(mesh(new THREE.SphereGeometry(.078, 22, 16).rotateZ(Math.PI / 2).scale(1.08, .9, 1), furMat), mesh(merge(face), vc(.85)), ...ears.map(e => e.parent!)), H.x, H.y, H.z);
      head.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(.5, -.25, 1).normalize());
      // Floating "z z Z" above the head (sprites: no shadow, not pickable).
      const zs = ['z', 'z', 'Z'].map((ch, k) => { const [cv, cx] = mkCanvas(64, 64); cx.font = `bold 50px ${HAND}`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.lineWidth = 6; cx.strokeStyle = 'rgba(255,250,240,.85)'; cx.strokeText(ch, 32, 34); cx.fillStyle = '#6B5A4E'; cx.fillText(ch, 32, 34);
        const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex(cv), transparent: true, depthWrite: false, opacity: 0 })); s.raycast = () => {}; return { s, ph: k / 3 }; });
      const g = group(body, head, ...zs.map(z => z.s));
      g.userData.tick = (t: number) => {
        const b = Math.sin(t * 1.1); body.scale.set(1, 1 + b * .03, 1 + b * .012); head.position.y = H.y + b * .003; // slow breathing
        ears.forEach((e, k) => { const f = (t + k * 2.7) % 7; e.rotation.z = f < .35 ? Math.sin(f / .35 * Math.PI * 2) * .3 : 0; }); // ear flick now and then
        zs.forEach(({ s, ph }) => { const f = (t / 3.2 + ph) % 1; s.position.set(H.x + .04 + f * .18 + Math.sin(f * 6 + ph * 9) * .02, H.y + .12 + f * .45, H.z - f * .08); s.scale.setScalar(.08 + f * .1); s.material.opacity = Math.sin(f * Math.PI) * .9; });
      };
      return g;
    } }),
  cushion: toy({ label: 'Đệm ngồi', icon: '🟤', props: { color: '#C9B79C' }, fields: [C('color', 'Màu vải')],
    build(p) {
      const col = str(p.color, '#C9B79C');
      return group(mesh(merge([[lathe([[0, 0], [.32, 0], [.36, .02], [.38, .06], [.37, .095], [.33, .122], [.22, .132], [.06, .125], [0, .118]], 36), col],
        [new THREE.TorusGeometry(.378, .008, 5, 48).rotateX(Math.PI / 2).translate(0, .06, 0), shade(col, .85)], [placed(new THREE.SphereGeometry(.022, 8, 6), 0, .12, 0, [0, 0, 0], [1, .5, 1]), shade(col, .8)]]), vc(.95)));
    } }),
  slippers: toy({ label: 'Đôi dép đi trong nhà', icon: '🩴', props: { color: '#D9CDBB' }, fields: [C('color', 'Màu dép')],
    build(p) {
      const col = str(p.color, '#D9CDBB'), sh = new THREE.Shape(); // sole outline, heel at y 0, toe at y .28
      sh.moveTo(0, 0); sh.bezierCurveTo(.05, 0, .045, .06, .045, .1); sh.bezierCurveTo(.045, .16, .058, .2, .055, .24); sh.bezierCurveTo(.05, .29, -.05, .29, -.055, .24);
      sh.bezierCurveTo(-.058, .2, -.045, .16, -.045, .1); sh.bezierCurveTo(-.045, .06, -.05, 0, 0, 0);
      const sole = (h: number) => new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: true, bevelThickness: .004, bevelSize: .004, bevelSegments: 2, curveSegments: 8 }).rotateX(-Math.PI / 2).translate(0, .004, .14);
      return group(mesh(merge([-1, 1].flatMap(s => { const r: [number, number, number] = [0, s * .12, 0], x = s * .065, z = s * .025;
        return [[placed(sole(.008), x, 0, z, r), '#8C7F72'], [placed(sole(.012), x, .012, z, r, [.97, 1, .97]), col],
          [placed(new THREE.SphereGeometry(.056, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, .5, 1.15).translate(0, 0, -.068), x, .024, z, r), shade(col, .9)]] as Part[]; })), vc(.95)));
    } }),
  filmCamera: toy({ label: 'Máy ảnh phim', icon: '📷', props: { body: '#232120' }, fields: [C('body', 'Màu thân máy')],
    build(p) {
      const b = str(p.body, '#232120'), ch = '#D3D6DA', k = '#151413';
      const leather = mesh(merge([rb(.31, .118, .09, 0, .076, 0, b, .012), [placed(new THREE.CylinderGeometry(.034, .052, .05, 4), 0, .205, 0, [0, Math.PI / 4, 0], [1.25, 1, .8]), b],
        disc(.045, .06, 0, .08, .085, k, 24), disc(.048, .02, 0, .08, .095, '#1E1C1B', 24)]), vc(.8));
      const chrome = mesh(merge([rb(.32, .05, .095, 0, .158, 0, ch, .012), rb(.32, .016, .095, 0, .012, 0, ch, .006), disc(.05, .018, 0, .08, .052, ch, 24), disc(.047, .008, 0, .08, .119, ch, 24),
        cyl(.022, .022, .014, .095, .19, 0, ch, 16), cyl(.018, .018, .018, -.1, .19, 0, k, 12), rb(.055, .006, .014, .125, .2, .018, ch, .003), cyl(.008, .008, .01, .06, .19, .02, ch, 10),
        ...[-1, 1].map(s => [new THREE.CylinderGeometry(.008, .008, .012, 8).rotateZ(Math.PI / 2).translate(s * .16, .15, 0), ch] as Part)]), vc(.3, .85));
      const lens = at(mesh(new THREE.CircleGeometry(.034, 24), new THREE.MeshStandardMaterial({ color: '#1E2A3C', roughness: .05, metalness: .4 })), 0, .08, .1235);
      return group(leather, chrome, lens);
    } }),
  books: toy({ label: 'Chồng sách', icon: '📚', props: { c1: L.sage, c2: L.terracotta, c3: L.oat }, fields: [C('c1', 'Gáy 1'), C('c2', 'Gáy 2'), C('c3', 'Gáy 3')],
    build(p) {
      const cols = [str(p.c1, L.sage), str(p.c2, L.terracotta), str(p.c3, L.oat)];
      return group(mesh(merge(cols.flatMap((c, i) => { const h = .045 - i * .006, y = [0, .045, .084][i]! + h / 2, r = [.08, -.12, .2][i]!;
        return [[placed(new RoundedBoxGeometry(.3 - i * .03, h, .21 - i * .015, 2, .006), 0, y, 0, [0, r, 0]), c], [placed(new THREE.BoxGeometry(.29 - i * .03, h * .8, .2 - i * .015), .006, y, 0, [0, r, 0]), '#F4EFE6']] as Part[]; })), vc(.75)));
    } }),
  candle: toy({ label: 'Nến thơm', icon: '🕯️', props: { jar: '#D8CBB8', flame: 1 }, fields: [C('jar', 'Màu nhãn hũ'), R('flame', 'Ngọn lửa (0 tắt · 1 bật)', 0, 1, 1)],
    build(p) {
      const wax = mesh(merge([cyl(.05, .05, .072, 0, .04, 0, '#F1E9DA', 24), [new THREE.CylinderGeometry(.0565, .0565, .042, 24, 1, true).translate(0, .05, 0), str(p.jar, '#D8CBB8')], cyl(.0015, .0015, .014, 0, .082, 0, L.ink, 4)]), vc(.7));
      const jar = mesh(merge([cyl(.055, .055, .11, 0, .055, 0, '#F2EDE4', 24), cyl(.05, .05, .004, 0, .002, 0, '#F2EDE4', 24)]), glass('#F2EDE4', .3)); jar.castShadow = false;
      const g = group(wax, jar);
      if (num(p.flame, 1) >= .5) { const f = at(flame(), 0, .087, 0); g.add(f, at(glow('#FFC88A', .25), 0, .11, 0)); const s: Spinner[] = [{ obj: f, axis: 'z', speed: 7, amp: .15 }]; g.userData.spinners = s; }
      return g;
    } }),
  floorLamp: toy({ label: 'Đèn cây', icon: '🛋️', props: { shade: L.linen, on: 0 }, fields: [C('shade', 'Màu chụp đèn'), R('on', 'Bật (0 tự động theo giờ · 1 luôn bật)', 0, 1, 1)],
    build(p) {
      const shade = new THREE.MeshStandardMaterial({ color: str(p.shade, L.linen), roughness: .8, side: THREE.DoubleSide, emissive: L.lamp, emissiveIntensity: 0 });
      const g = group(mesh(merge([cyl(.16, .18, .03, 0, .015, 0, L.ink, 20), cyl(.01, .01, 1.35, 0, .69, 0, L.ink, 8)]), vc(.4)), at(mesh(new THREE.CylinderGeometry(.13, .22, .26, 20, 1, true), shade), 0, 1.45, 0));
      const halo = at(glow(L.lamp, 1.2, 0), 0, 1.4, 0); g.add(halo);
      const forced = num(p.on, 0) >= .5;
      const set = () => { const k = forced ? 1 : room.night; shade.emissiveIntensity = .9 * k; halo.material.opacity = .7 * k; };
      set(); g.userData.tick = set; return g;
    } }),
  bicycle: toy({ label: 'Xe đạp mini', icon: '🚲', props: { frame: '#B8944F' }, fields: [C('frame', 'Màu khung')],
    build(p) {
      const f = str(p.frame, '#B8944F'), tube = (a: THREE.Vector3, b: THREE.Vector3) => rod(a, b, .008, f);
      const V = (x: number, y: number) => new THREE.Vector3(x, y, 0), rear = V(-.17, .09), front = V(.17, .09), crank = V(-.02, .09), seat = V(-.07, .22), head = V(.12, .22);
      return group(mesh(merge([...[rear, front].map(c => [new THREE.TorusGeometry(.085, .008, 6, 24).translate(c.x, c.y, 0), shade(f, .8)] as Part),
        tube(rear, crank), tube(crank, seat), tube(seat, rear), tube(seat, head), tube(crank, head), tube(head, front), tube(head, V(.11, .27)),
        [new THREE.CylinderGeometry(.006, .006, .12, 6).rotateX(Math.PI / 2).translate(.11, .27, 0), f], rb(.06, .015, .03, -.08, .235, 0, shade(f, .6), .006), disc(.03, .006, -.02, .09, .012, f),
        rb(.07, .045, .06, .19, .23, 0, f, .006)]), vc(.32, .75)));
    } }),
  photoFrame: toy({ label: 'Khung ảnh', icon: '🖼️', props: { frame: L.oak, mat: L.linen }, fields: [C('frame', 'Màu khung'), C('mat', 'Màu viền giấy')],
    build(p) {
      const [cv, c] = mkCanvas(96, 128), gr = c.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#E9C9A8'); gr.addColorStop(1, '#A3B18A'); c.fillStyle = gr; c.fillRect(0, 0, 96, 128);
      c.fillStyle = 'rgba(46,42,39,.55)'; for (const x of [34, 62]) { c.beginPath(); c.arc(x, 62, 11, 0, 7); c.fill(); c.fillRect(x - 13, 74, 26, 54); }
      const photo = at(mesh(new THREE.PlaneGeometry(.1, .135), new THREE.MeshStandardMaterial({ map: tex(cv), roughness: .5 })), 0, 0, .012);
      const face = group(mesh(merge([rb(.17, .22, .02, 0, 0, 0, str(p.frame, L.oak), .006), [new THREE.PlaneGeometry(.14, .19).translate(0, 0, .0105), str(p.mat, L.linen)]]), vc(.6)), photo);
      face.position.set(0, .11, 0); face.rotation.x = -.18;
      const leg = at(mesh(new THREE.BoxGeometry(.03, .2, .01), satin(str(p.frame, L.oak))), 0, .095, -.045); leg.rotation.x = .35;
      return group(face, leg);
    } }),
  keys: toy({ label: 'Đôi chìa khoá', icon: '🔑', props: { metal: 0 }, fields: [R('metal', 'Kim loại (0 đồng · 1 bạc)', 0, 1, 1)],
    build(p) {
      const brass = num(p.metal, 0) < .5, m = brass ? new THREE.MeshStandardMaterial({ color: '#C9A15A', metalness: .85, roughness: .3 }) : metal(false);
      const key = (rot: number): Part[] => [[placed(new THREE.TorusGeometry(.022, .007, 6, 16).rotateX(Math.PI / 2), .05, .004, 0, [0, rot, 0]), '#fff'],
        [placed(new THREE.BoxGeometry(.08, .005, .012).translate(.11, .004, 0), 0, 0, 0, [0, rot, 0]), '#fff'], [placed(new THREE.BoxGeometry(.012, .005, .015).translate(.135, .004, .012), 0, 0, 0, [0, rot, 0]), '#fff']];
      return group(mesh(merge([[new THREE.TorusGeometry(.03, .003, 5, 20).rotateX(Math.PI / 2).translate(0, .004, 0), '#fff'], ...key(.3), ...key(-.6)]), m),
        mesh(new THREE.CylinderGeometry(.018, .018, .006, 12).translate(-.035, .003, .02), satin(L.terracotta, .9)));
    } }),
};
export default toys;

const T = (type: string, x: number, z: number, ry = 0, props: ToyProps = {}, y = 0, s = 1): Toy =>
  ({ id: uid('t'), type, x, z, y, ry, s, props: { ...toys[type]!.props, ...props } });
/** The reference corner: coffee-table setting, console record player, fig by the door, camera on the rug, cat on its pouf (all off the book: |x| > 1.9 or |z| > .95). */
export function defaultToys(): Toy[] {
  const { table: t, board: b } = ROOM;
  return [
    T('books', 1.45, -1.38, .15, { c1: '#6E5A48', c2: '#B89A78', c3: L.linen }, t.y), T('candle', 1.42, -.98, 0, {}, t.y), T('mugs', 1.85, -1, .45, {}, t.y),
    T('bicycle', 2.25, -1.38, -.3, {}, t.y, .7), T('photoFrame', 2.72, -1.3, -.5, {}, t.y, 1.1),
    T('recordPlayer', 2.45, -2.68, 0, {}, b.y),
    T('plant', -3.25, -1.95, .4, { size: .85 }),
    T('slippers', -3.35, -1.25, 1.4), T('slippers', -3.05, -.45, 1.2, { color: '#9C948B' }),
    T('filmCamera', -2.3, .4, .5),
    T('cushion', 3, .5), T('cat', 3, .5, -.6, {}, .12),
  ];
}
/** Anywhere on the floor except the rug centre around the book, the table, the cat's pouf and the fig corner. */
export function randomSpot(): [number, number] {
  for (;;) { const x = -3.5 + Math.random() * 7.1, z = -2.3 + Math.random() * 4.7;
    if ((Math.abs(x) > 2.1 || Math.abs(z) > 1.3) && !(x > 1 && x < 3.1 && z > -1.8 && z < -.6) && Math.hypot(x - 3, z - .5) > .5 && !(x < -2.6 && z < -1.5)) return [x, z]; }
}
