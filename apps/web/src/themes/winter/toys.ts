// Winter toys: soft low-poly, parts merged per material (palette.ts merge); every mesh casts a shadow (ToyManager sets it).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { uid } from '@bs/shared';
import type { Toy, ToyProps } from '@bs/shared';
import { mkCanvas } from '../../core/canvas';
import { shared } from '../../core/dispose';
import type { ToyDef, ToyField } from '../types';
import { glow } from '../wedding/toys';
import { glass } from '../wedding/palette';
import { ROOM, room } from './environment';
import { HAND, WN, merge, placed, tex } from './palette';

const C = <K extends string>(k: K, l: string): ToyField<K> => [k, l, 'color'];
const X = <K extends string>(k: K, l: string): ToyField<K> => [k, l, 'text'];
const R = <K extends string>(k: K, l: string, a: number, b: number, s: number): ToyField<K> => [k, l, 'range', a, b, s];
const toy = <Pr extends ToyProps>(d: ToyDef<Pr> & { fields: ToyField<keyof Pr & string>[] }): ToyDef<Pr> => d;
const group = (...o: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...o); return g; };
const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); return o; };
const num = (v: string | number | undefined, d: number) => (typeof v === 'number' && isFinite(v) ? v : d); // props come from user JSON
const str = (v: string | number | undefined, d: string) => (typeof v === 'string' ? v : d);
const vc = (rough = .6, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, ...extra });
const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => new THREE.Mesh(g, m);
type Part = [THREE.BufferGeometry, THREE.ColorRepresentation];
const rb = (w: number, h: number, d: number, x: number, y: number, z: number, col: THREE.ColorRepresentation, r = .015): Part => [new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)).translate(x, y, z), col];
const cyl = (r0: number, r1: number, h: number, x: number, y: number, z: number, col: THREE.ColorRepresentation, seg = 16): Part => [new THREE.CylinderGeometry(r0, r1, h, seg).translate(x, y, z), col];
const ball = (r: number, x: number, y: number, z: number, col: THREE.ColorRepresentation, sc: [number, number, number] | number = 1, seg = 14): Part => [placed(new THREE.SphereGeometry(r, seg, Math.max(6, seg * .7 | 0)), x, y, z, [0, 0, 0], sc), col];
const unlit = (color: string) => new THREE.MeshBasicMaterial({ color, toneMapped: false });
const FLAME_GEO = shared(new THREE.ConeGeometry(.012, .045, 8).translate(0, .022, 0)), FLAME_MAT = shared(unlit('#FFD9A0')); // every candle flame
/** A short text label on a small plane facing +z (gift tag, stocking cuff). */
const label = (text: string, w: number, h: number, ink: string, bg: string | null) => {
  const [cv, c] = mkCanvas(256, Math.round(256 * h / w)); if (bg) { c.fillStyle = bg; c.fillRect(0, 0, cv.width, cv.height); }
  c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle'; let s = cv.height * .62; c.font = `${s}px ${HAND}`;
  while (c.measureText(text).width > cv.width * .9 && s > 10) { s -= 2; c.font = `${s}px ${HAND}`; }
  c.fillText(text, cv.width / 2, cv.height / 2 + 2);
  return mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex(cv), transparent: !bg, roughness: .9 }));
};
/** Candle flames that flicker (returns the tick). */
const flames = (g: THREE.Group, tips: THREE.Vector3[], halo = .25) => {
  const f = tips.map(p => at(mesh(FLAME_GEO, FLAME_MAT), p.x, p.y, p.z));
  const h = tips.map(p => at(glow('#FFC27A', halo, .35), p.x, p.y + .03, p.z)); g.add(...f, ...h);
  return (t: number) => f.forEach((m, i) => { m.scale.y = 1 + Math.sin(t * 9 + i * 3) * .15 + Math.sin(t * 14 + i) * .07; m.rotation.z = Math.sin(t * 5 + i) * .1; h[i]!.material.opacity = .3 + Math.sin(t * 7 + i) * .05; });
};
/** Rising steam wisps; returns a tick. */
const steam = (g: THREE.Group, spots: [number, number, number][]) => {
  const s = spots.flatMap(([x, y, z]) => [0, 1, 2].map(k => ({ sp: at(glow('#FFFFFF', .07, 0), x, y, z), x, y, z, ph: k / 3 }))); s.forEach(q => g.add(q.sp));
  return (t: number) => s.forEach((q, i) => { const f = (t * .35 + q.ph) % 1; q.sp.position.set(q.x + Math.sin(t * 1.3 + i) * .012 * f, q.y + f * .2, q.z); q.sp.scale.setScalar(.04 + f * .1); q.sp.material.opacity = .1 * Math.sin(f * Math.PI); });
};
const BULB_COLS = ['#FF6B5A', '#7FD0FF', '#B7F28A', '#FFB0E0'];

const toys: Record<string, ToyDef> = {
  tree: toy({ label: 'Cây thông', icon: '🎄', props: { bulb: '#FFD27A', bulbs: 24, star: 1 },
    fields: [C('bulb', 'Màu đèn'), R('bulbs', 'Số bóng đèn', 0, 48, 4), R('star', 'Ngôi sao (0 tắt · 1 bật)', 0, 1, 1)],
    build(p) {
      const tiers = [0, 1, 2, 3].map(i => ({ y0: .12 + i * .17, rad: .3 * (1 - i / 4.6), h: .32 }));
      const g = group(mesh(merge([...tiers.map((t, i) => [new THREE.ConeGeometry(t.rad, t.h, 10).rotateY(i).translate(0, t.y0 + t.h / 2, 0), i % 2 ? '#2B5446' : WN.pine] as Part),
        cyl(.03, .035, .14, 0, .07, 0, '#5A3A22', 8), cyl(.11, .13, .1, 0, .05, 0, WN.berry, 14)]), vc(.85, { flatShading: true })));
      const n = Math.round(Math.min(48, Math.max(0, num(p.bulbs, 24)))), base = new THREE.Color(str(p.bulb, '#FFD27A')), cols = [base, ...BULB_COLS.map(c => new THREE.Color(c))];
      if (n) {
        const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(.014, 6, 5), new THREE.MeshBasicMaterial({ toneMapped: false }), n), m = new THREE.Matrix4();
        for (let i = 0; i < n; i++) { const y = .16 + i / n * .6, t = tiers.filter(q => y >= q.y0 && y <= q.y0 + q.h).at(-1) ?? tiers[0]!, r = t.rad * (1 - (y - t.y0) / t.h) + .01, a = i * 2.4;
          bulbs.setMatrixAt(i, m.makeTranslation(Math.cos(a) * r, y, Math.sin(a) * r)); bulbs.setColorAt(i, cols[i % 3 ? 0 : 1 + (i / 3 | 0) % 4]!); }
        g.add(bulbs); const c = new THREE.Color(); g.userData.tickNoShadow = true; // bulbs only change colour
        g.userData.tick = (t: number) => { for (let i = 0; i < n; i++) bulbs.setColorAt(i, c.copy(cols[i % 3 ? 0 : 1 + (i / 3 | 0) % 4]!).multiplyScalar(.4 + .6 * (.5 + .5 * Math.sin(t * (1.2 + i % 5 * .3) + i * 2.1)))); bulbs.instanceColor!.needsUpdate = true; };
      }
      if (num(p.star, 1) >= .5) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + i * Math.PI / 5, k = i % 2 ? .022 : .055; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * k, Math.sin(a) * k); }
        g.add(at(mesh(new THREE.ExtrudeGeometry(s, { depth: .012, bevelEnabled: false }).translate(0, 0, -.006), new THREE.MeshStandardMaterial({ color: WN.gold, metalness: .6, roughness: .3, emissive: WN.gold, emissiveIntensity: .6 })), 0, .82, 0), at(glow('#FFE2A0', .25, .45), 0, .82, .02)); }
      return g;
    } }),
  gift: toy({ label: 'Hộp quà', icon: '🎁', props: { paper: WN.berry, ribbon: WN.gold, tag: 'Gửi bạn' },
    fields: [C('paper', 'Giấy gói'), C('ribbon', 'Ruy băng'), X('tag', 'Thẻ tên')],
    build(p) {
      const pa = str(p.paper, WN.berry), ri = str(p.ribbon, WN.gold), w = .26, h = .2;
      const g = group(mesh(merge([rb(w, h, w, 0, h / 2, 0, pa, .01), rb(w + .02, .045, w + .02, 0, h - .01, 0, pa, .01), rb(w + .006, h + .006, .035, 0, h / 2, 0, ri, .004), rb(.035, h + .006, w + .006, 0, h / 2, 0, ri, .004),
        ...[-1, 1].map(s => [new THREE.TorusGeometry(.038, .012, 6, 12).scale(1, .75, 1).rotateZ(s * .5).translate(s * .035, h + .03, 0), ri] as Part), ball(.016, 0, h + .02, 0, ri),
        ...[-1, 1].map(s => rb(.022, .003, .08, s * .03, h + .004, .06, ri, .001))]), vc(.55)));
      const text = str(p.tag, '').trim().slice(0, 18);
      if (text) { const tg = label(text, .11, .06, WN.ink, WN.cream); tg.rotation.z = -.15; g.add(at(tg, .06, h * .55, w / 2 + .012)); }
      return g;
    } }),
  stocking: toy({ label: 'Tất Giáng sinh', icon: '🧦', props: { color: WN.berry, name: 'An' }, fields: [C('color', 'Màu tất'), X('name', 'Tên trên cổ tất')],
    build(p) {
      const boot = new THREE.Shape(); boot.moveTo(-.07, 0); boot.lineTo(.07, 0); boot.lineTo(.07, -.26); boot.quadraticCurveTo(.07, -.31, .13, -.33); boot.quadraticCurveTo(.19, -.36, .17, -.4);
      boot.quadraticCurveTo(.14, -.44, .04, -.42); boot.quadraticCurveTo(-.07, -.4, -.07, -.31); boot.lineTo(-.07, 0);
      const top = .58, col = str(p.color, WN.berry);
      const g = group(mesh(merge([cyl(.018, .02, top + .04, -.16, (top + .04) / 2, 0, '#7A4E2D', 8), rb(.26, .025, .22, -.06, .0125, 0, '#6A4327', .008), rb(.24, .02, .02, -.04, top + .03, 0, '#7A4E2D', .006),
        [new THREE.ExtrudeGeometry(boot, { depth: .04, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2 }).translate(0, top - .02, -.02), col],
        ...[-.2, -.32].map(y => rb(.16, .012, .07, .005, top + y, 0, WN.snow, .004)), rb(.18, .08, .08, 0, top - .03, .005, WN.snow, .03), cyl(.004, .004, .05, 0, top + .015, 0, WN.gold, 4)]), vc(.85)));
      const text = str(p.name, '').trim().slice(0, 10);
      if (text) g.add(at(label(text, .16, .06, WN.berry, null), 0, top - .03, .048));
      return g;
    } }),
  snowGlobe: toy({ label: 'Quả cầu tuyết', icon: '🔮', props: { scene: WN.pine }, fields: [C('scene', 'Màu cảnh trong cầu')],
    build(p) {
      const sc = str(p.scene, WN.pine), R0 = .12, cy = .06 + R0 * .85;
      const g = group(mesh(merge([cyl(.1, .12, .06, 0, .03, 0, WN.wood, 24), cyl(.09, .1, .02, 0, .07, 0, WN.gold, 24), cyl(.095, .095, .01, 0, .078, 0, WN.snow, 24),
        [new THREE.ConeGeometry(.04, .1, 8).translate(-.03, .13, -.01), sc], [new THREE.ConeGeometry(.025, .065, 8).translate(.05, .11, .02), sc], rb(.04, .035, .035, .015, .1, .04, WN.berry, .004),
        [new THREE.ConeGeometry(.032, .025, 4).rotateY(Math.PI / 4).translate(.015, .13, .04), WN.snow]]), vc(.6, { flatShading: true })),
        at(mesh(new THREE.SphereGeometry(R0, 24, 16), glass('#EAF3FA', .22)), 0, cy, 0));
      const N = 70, pos = new Float32Array(N * 3), seeds = Array.from({ length: N }, (_, i) => ({ a: i * 2.4, r: ((i * 37) % 100) / 100, y: ((i * 53) % 100) / 100 }));
      const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      const flakes = new THREE.Points(pg, new THREE.PointsMaterial({ color: '#FFFFFF', size: .008, transparent: true, opacity: .9, depthWrite: false })); g.add(flakes);
      let swirl = .25, last = 0;
      // each flake blends between its resting spot on the base and a swirling orbit, weighted by `swirl` (decays after a shake)
      const tick = (t: number) => { const dt = Math.min(.1, Math.max(0, t - last)); last = t;
        swirl = g.position.y > .001 ? 1 : Math.max(.08, swirl - dt * .3); // ToyManager's hover hop lifts this group: that is the "shake"
        seeds.forEach((s, i) => { const r = (R0 - .025) * Math.sqrt(s.r), a = s.a + t * (.2 + swirl * 2.2), lift = swirl * (.5 + .5 * Math.sin(t * 1.3 + i));
          pos.set([Math.cos(a) * r, .085 + (s.y * R0 * 1.4 + .005) * lift, Math.sin(a) * r], i * 3); });
        pg.attributes.position!.needsUpdate = true; };
      tick(0); g.userData.tick = tick; g.userData.tickNoShadow = true; // flakes are points
      return g;
    } }),
  gingerbread: toy({ label: 'Nhà bánh gừng', icon: '🏠', props: {}, fields: [],
    build() {
      const gb = '#A8652F', ic = '#FBF6EE', w = .22, d = .18, h = .13, roof = .1;
      const gable = new THREE.Shape(); gable.moveTo(-w / 2, 0); gable.lineTo(w / 2, 0); gable.lineTo(w / 2, h); gable.lineTo(0, h + roof); gable.lineTo(-w / 2, h); gable.lineTo(-w / 2, 0);
      const wall = (z: number): Part => [new THREE.ExtrudeGeometry(gable, { depth: .015, bevelEnabled: false }).translate(0, 0, z - .0075), gb];
      const slope = Math.hypot(w / 2, roof) + .03, ang = Math.atan2(roof, w / 2);
      return group(mesh(merge([wall(d / 2), wall(-d / 2), rb(.015, h, d, -w / 2 + .0075, h / 2, 0, gb, .003), rb(.015, h, d, w / 2 - .0075, h / 2, 0, gb, .003),
        ...[-1, 1].map(s => [placed(new RoundedBoxGeometry(slope, .018, d + .05, 2, .006), s * w / 4, h + roof / 2 + .01, 0, [0, 0, -s * ang]), gb] as Part),
        ...[-1, 1].map(s => [placed(new RoundedBoxGeometry(slope, .008, d + .055, 2, .004), s * w / 4 + s * -.002, h + roof / 2 + .022, 0, [0, 0, -s * ang]), ic] as Part),
        rb(.05, .075, .006, 0, .0375, d / 2 + .009, '#6E3E1C', .004), rb(.04, .04, .006, -.065, .085, d / 2 + .009, '#FFE29A', .003), rb(.04, .04, .006, .065, .085, d / 2 + .009, '#FFE29A', .003),
        ...[-.065, .065].map(x => rb(.05, .006, .008, x, .085, d / 2 + .013, ic, .002)), ...[-.065, .065].map(x => rb(.006, .05, .008, x, .085, d / 2 + .013, ic, .002)),
        ...[-.08, -.04, 0, .04, .08].map((x, i) => ball(.009, x, h + .005, d / 2 + .012, [WN.berry, '#7FC08A', '#F6D365'][i % 3]!, 1, 8)),
        rb(w + .08, .012, d + .08, 0, .006, 0, ic, .005), ...[-1, 1].map(s => cyl(.008, .008, .07, s * (w / 2 + .025), .04, d / 2 + .025, WN.berry, 8))]), vc(.75)));
    } }),
  candles: toy({ label: 'Cụm nến', icon: '🕯️', props: { count: 3 }, fields: [R('count', 'Số nến', 1, 5, 1)],
    build(p) {
      const n = Math.round(Math.min(5, Math.max(1, num(p.count, 3)))), spots = [[0, 0, .2], [.07, .03, .14], [-.065, .025, .16], [.02, -.07, .11], [-.03, .075, .09]].slice(0, n) as [number, number, number][];
      const g = group(mesh(merge([cyl(.13, .13, .012, 0, .006, 0, WN.gold, 24), ...spots.flatMap(([x, z, h]) => [cyl(.03, .03, h, x, .012 + h / 2, z, WN.cream, 14), cyl(.002, .002, .015, x, .012 + h + .007, z, WN.ink, 4)] as Part[]),
        ...[0, 1, 2, 3, 4, 5].map(i => { const a = i * 1.05 + .3; return [placed(new THREE.SphereGeometry(.03, 6, 4), Math.cos(a) * .115, .02, Math.sin(a) * .115, [0, -a, 0], [1, .35, .5]), WN.pine] as Part; }),
        ...[0, 1, 2].map(i => ball(.012, Math.cos(i * 2.1 + 1) * .12, .03, Math.sin(i * 2.1 + 1) * .12, WN.berry, 1, 8))]), vc(.6)));
      g.userData.tick = flames(g, spots.map(([x, z, h]) => new THREE.Vector3(x, .012 + h + .012, z))); g.userData.tickNoShadow = true;
      return g;
    } }),
  cocoa: toy({ label: 'Đôi cốc ca cao', icon: '☕', props: { c1: WN.berry, c2: WN.cream }, fields: [C('c1', 'Cốc 1'), C('c2', 'Cốc 2')],
    build(p) {
      const g = group(mesh(merge(([[-.075, str(p.c1, WN.berry), -.03], [.075, str(p.c2, WN.cream), .03]] as const).flatMap(([x, col, z]) => [cyl(.055, .05, .12, x, .06, z, col, 24), cyl(.05, .05, .004, x, .108, z, '#5A3424', 24),
        [new THREE.TorusGeometry(.03, .01, 6, 14, Math.PI).rotateZ(-Math.PI / 2).translate(x + .055, .064, z), col] as Part, ...[[-.018, .01], [.016, -.012], [.004, .02]].map(([dx, dz]) => rb(.018, .016, .018, x + dx!, .113, z + dz!, '#FFFDF8', .005))])), vc(.4)));
      g.userData.tick = steam(g, [[-.075, .12, -.03], [.075, .12, .03]]); g.userData.tickNoShadow = true;
      return g;
    } }),
  reindeer: toy({ label: 'Tuần lộc bông', icon: '🦌', props: { color: '#9A6A44' }, fields: [C('color', 'Màu lông')],
    build(p) {
      const fur = str(p.color, '#9A6A44'), belly = '#E9D7BE', ant = '#D9C2A0';
      const antler = (s: number): Part[] => { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(s * .04, .37, .03), new THREE.Vector3(s * .07, .43, .02), new THREE.Vector3(s * .1, .47, -.01)]);
        return [[new THREE.TubeGeometry(c, 6, .009, 5), ant], [new THREE.CylinderGeometry(.006, .008, .045, 5).rotateZ(-s * .5).translate(s * .085, .46, .02), ant]]; };
      return group(mesh(merge([ball(.1, 0, .12, 0, fur, [1, .95, 1.15]), ball(.07, 0, .12, .06, belly, [1, .9, 1]), ball(.075, 0, .29, .04, fur, [1, 1, 1.05]), ball(.045, 0, .265, .11, belly, [1, .85, 1]),
        ball(.016, 0, .28, .155, '#3A2A22'), ...[-1, 1].flatMap(s => [ball(.011, s * .032, .31, .1, '#2A2522'), ball(.022, s * .07, .33, .01, fur, [.5, 1, 1]), ball(.034, s * .06, .04, .07, fur, [1, .9, 1.1]), ball(.034, s * .06, .04, -.07, fur, [1, .9, 1.1]),
          ball(.018, s * .06, .015, .095, '#5A3A28', [1, .7, 1]), ...antler(s)]), [new THREE.TorusGeometry(.065, .018, 8, 18).rotateX(Math.PI / 2).translate(0, .215, .03), WN.berry], rb(.03, .07, .012, .05, .17, .085, WN.berry, .005), ball(.022, 0, .14, -.12, belly)]), vc(.95)));
    } }),
  snowman: toy({ label: 'Người tuyết', icon: '⛄', props: { scarf: WN.berry }, fields: [C('scarf', 'Khăn quàng')],
    build(p) {
      const sc = str(p.scarf, WN.berry), sn = WN.snow;
      return group(mesh(merge([ball(.17, 0, .15, 0, sn, [1, .92, 1], 18), ball(.125, 0, .37, 0, sn, 1, 18), ball(.09, 0, .53, 0, sn, 1, 16),
        [new THREE.ConeGeometry(.016, .08, 8).rotateX(Math.PI / 2).translate(0, .53, .12), '#E07A2E'], ...[-1, 1].map(s => ball(.012, s * .032, .56, .08, WN.ink, 1, 8)),
        ...[-2, -1, 0, 1, 2].map(k => ball(.008, k * .018, .5 + k * k * .003, .085, WN.ink, 1, 6)), ...[.42, .36, .3].map(y => ball(.012, 0, y, .12, WN.ink, 1, 8)),
        [new THREE.TorusGeometry(.085, .028, 8, 20).rotateX(Math.PI / 2).translate(0, .465, 0), sc], rb(.05, .16, .02, .05, .39, .1, sc, .008),
        cyl(.075, .075, .012, 0, .615, 0, WN.ink, 18), cyl(.055, .055, .09, 0, .665, 0, WN.ink, 18), cyl(.056, .056, .018, 0, .63, 0, WN.berry, 18),
        ...[-1, 1].map(s => [new THREE.CylinderGeometry(.008, .01, .2, 5).rotateZ(s * 1.05).translate(s * .2, .42, 0), '#5A3A22'] as Part)]), vc(.8)));
    } }),
  wreath: toy({ label: 'Vòng nguyệt quế', icon: '🌿', props: { bow: WN.berry }, fields: [C('bow', 'Nơ')],
    build(p) {
      const bow = str(p.bow, WN.berry), c = .22, r = .16;
      const leaves: Part[] = Array.from({ length: 36 }, (_, i) => { const a = i / 36 * Math.PI * 2, rr = r + (i % 3 - 1) * .022;
        return [placed(new THREE.ConeGeometry(.03, .09, 4), Math.cos(a) * rr, c + Math.sin(a) * rr, .02 + (i % 2) * .012, [0, 0, a + (i % 2 ? .6 : -.6)], [1, 1, .4]), i % 2 ? '#2B5446' : WN.pine]; });
      return group(mesh(merge([[new THREE.TorusGeometry(r, .035, 8, 28).translate(0, c, .015), '#244A3E'], ...leaves,
        ...Array.from({ length: 9 }, (_, i) => { const a = i / 9 * Math.PI * 2 + .3; return ball(.016, Math.cos(a) * (r + .03), c + Math.sin(a) * (r + .03), .05, i % 3 ? WN.berry : WN.gold, 1, 8); }),
        ...[-1, 1].map(s => [new THREE.TorusGeometry(.04, .014, 6, 12).scale(1.2, .7, 1).translate(s * .045, c - r, .06), bow] as Part), ball(.02, 0, c - r, .065, bow),
        ...[-1, 1].map(s => [placed(new THREE.BoxGeometry(.03, .1, .006), s * .03, c - r - .06, .06, [0, 0, s * .25]), bow] as Part)]), vc(.7, { flatShading: true })));
    } }),
  lantern: toy({ label: 'Đèn lồng', icon: '🏮', props: { metal: '#2A2522' }, fields: [C('metal', 'Màu khung')],
    build(p) {
      const m = str(p.metal, '#2A2522'), w = .14, h = .22;
      const g = group(mesh(merge([rb(w + .02, .02, w + .02, 0, .01, 0, m, .004), rb(w + .02, .02, w + .02, 0, h + .02, 0, m, .004), [new THREE.ConeGeometry(w * .78, .07, 4).rotateY(Math.PI / 4).translate(0, h + .065, 0), m],
        ...[-1, 1].flatMap(sx => [-1, 1].map(sz => rb(.012, h, .012, sx * w / 2, h / 2 + .02, sz * w / 2, m, .003))), [new THREE.TorusGeometry(.03, .006, 6, 14).translate(0, h + .12, 0), m],
        cyl(.025, .025, .08, 0, .06, 0, WN.cream, 12)]), vc(.45, { metalness: .5 })),
        at(mesh(new THREE.BoxGeometry(w - .004, h - .01, w - .004), glass('#FFF4DC', .18)), 0, h / 2 + .02, 0));
      const tickF = flames(g, [new THREE.Vector3(0, .105, 0)], .2), halo = at(glow('#FFC27A', .9, 0), 0, .12, 0); g.add(halo);
      g.userData.tickNoShadow = true; g.userData.tick = (t: number) => { tickF(t); const k = .2 + .8 * room.night; halo.material.opacity = .45 * k * (.92 + Math.sin(t * 8) * .08); }; // no PointLight: a light count per toy recompiles every lit material
      return g;
    } }),
  sled: toy({ label: 'Xe trượt tuyết', icon: '🛷', props: { color: WN.berry }, fields: [C('color', 'Màu đường trượt')],
    build(p) {
      const run = str(p.color, WN.berry), L = .62;
      const runner = (x: number): Part => { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(x, .05, -L / 2), new THREE.Vector3(x, .012, -L / 2 + .08), new THREE.Vector3(x, .012, L / 2 - .1), new THREE.Vector3(x, .04, L / 2 + .02), new THREE.Vector3(x, .1, L / 2 - .02)]);
        return [new THREE.TubeGeometry(c, 24, .012, 6), run]; };
      return group(mesh(merge([runner(-.13), runner(.13), ...[-.2, 0, .2].flatMap(z => [-1, 1].map(s => cyl(.008, .008, .07, s * .13, .045, z, run, 6))),
        ...[-.12, -.04, .04, .12].map(x => rb(.07, .015, L - .08, x, .087, -.02, '#B07A4A', .005)), rb(.32, .02, .04, 0, .1, -.22, '#8A5A34', .006), rb(.32, .02, .04, 0, .1, .2, '#8A5A34', .006),
        [new THREE.TorusGeometry(.13, .006, 5, 18, Math.PI).translate(0, .1, .27).rotateX(0), '#8A6A4A']]), vc(.6)));
    } }),
};
export default toys;

const T = (type: string, x: number, z: number, ry = 0, props: ToyProps = {}, y = 0, s = 1): Toy =>
  ({ id: uid('t'), type, x, z, y, ry, s, props: { ...toys[type]!.props, ...props } });
/** Snowman and sled on the floor, presents and a reindeer by the rug, cocoa on the hearth, a gingerbread house and a snow
 *  globe on the mantel, candles on the window sill, a wreath on the chimney breast (all off the book: |x| > 1.9 or |z| > .95). */
export function defaultToys(): Toy[] {
  const { fire: f, backZ: bz, win: w } = ROOM, mantel = f.h + .09;
  return [
    T('snowman', 3.4, -1.3, -.4), T('sled', -2.5, 1.55, .9), T('gift', 2.65, .95, -.3), T('gift', 2.95, 1.25, .5, { paper: WN.pine, ribbon: WN.snow, tag: 'Mở ngày 24' }, 0, .8),
    T('lantern', -2.55, .15, .3), T('reindeer', 2.75, .05, -.7), T('tree', 3.75, -.45, 0, {}, 0, 1.2),
    T('cocoa', f.x - 1.05, bz + .62, .3, {}, .08), T('gingerbread', f.x + .15, bz + .28, -.1, {}, mantel, .9), T('snowGlobe', f.x - .25, bz + .3, 0, {}, mantel),
    T('candles', w.x0 + .45, bz + .1, 0, { count: 3 }, w.y0 + .015, .8), T('wreath', f.x, bz + .36, 0, {}, 1.68, 1.05),
  ];
}
/** Anywhere on the floor except the rug centre around the book, the tree/armchair corner and the hearth. */
export function randomSpot(): [number, number] {
  const { corner: c, fire: f, backZ: bz } = ROOM;
  for (;;) { const x = -3.6 + Math.random() * 7.4, z = -2.3 + Math.random() * 4.7;
    if ((Math.abs(x) > 2.1 || Math.abs(z) > 1.3) && Math.hypot(x - c.x, z - c.z) > 1.3 && !(Math.abs(x - f.x) < 1.35 && z < bz + 1.3)) return [x, z]; }
}
