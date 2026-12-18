// Tết toys: soft low-poly, parts merged per material (palette.ts merge); every mesh casts a shadow (ToyManager sets it).
// blossomTree() is also the environment's big variant tree. Words on lanterns, couplets, envelopes and the carved
// watermelon are Quốc ngữ in the brush font (BRUSH), drawn once into canvas textures.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { seeded, uid } from '@bs/shared';
import type { Toy, ToyProps } from '@bs/shared';
import { mkCanvas, type Ctx2D } from '../../core/canvas';
import type { ToyDef, ToyField } from '../types';
import { glow } from '../wedding/toys';
import { BRUSH, ROOM, TT, bloom, merge, placed, tet, tex, type Bloom } from './palette';

const C = <K extends string>(k: K, l: string): ToyField<K> => [k, l, 'color'];
const X = <K extends string>(k: K, l: string): ToyField<K> => [k, l, 'text'];
const R = <K extends string>(k: K, l: string, a: number, b: number, s: number): ToyField<K> => [k, l, 'range', a, b, s];
const toy = <Pr extends ToyProps>(d: ToyDef<Pr> & { fields: ToyField<keyof Pr & string>[] }): ToyDef<Pr> => d;
const group = (...o: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...o); return g; };
const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); return o; };
const num = (v: string | number | undefined, d: number) => (typeof v === 'number' && isFinite(v) ? v : d); // props come from user JSON
const str = (v: string | number | undefined, d: string) => (typeof v === 'string' ? v : d);
const clampN = (v: string | number | undefined, d: number, a: number, b: number) => Math.round(Math.min(b, Math.max(a, num(v, d))));
/** First n characters (whole graphemes for NFC Vietnamese) of a user string. */
const chars = (v: string | number | undefined, d: string, n: number) => Array.from(str(v, d).normalize('NFC').trim()).slice(0, n).join('');
const vc = (rough = .6, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, ...extra });
const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => new THREE.Mesh(g, m);
type Part = [THREE.BufferGeometry, THREE.ColorRepresentation];
const rb = (w: number, h: number, d: number, x: number, y: number, z: number, col: THREE.ColorRepresentation, r = .01): Part => [new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2, h / 2, d / 2)).translate(x, y, z), col];
const cyl = (r0: number, r1: number, h: number, x: number, y: number, z: number, col: THREE.ColorRepresentation, seg = 16): Part => [new THREE.CylinderGeometry(r0, r1, h, seg).translate(x, y, z), col];
const ball = (r: number, x: number, y: number, z: number, col: THREE.ColorRepresentation, sc: [number, number, number] | number = 1, seg = 12): Part => [placed(new THREE.SphereGeometry(r, seg, Math.max(6, seg * .7 | 0)), x, y, z, [0, 0, 0], sc), col];
const tube = (pts: THREE.Vector3[], r: number, col: THREE.ColorRepresentation, seg = 10, rs = 6): Part => [new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, rs), col];
const hcyl = (r: number, len: number, x: number, y: number, z: number, col: THREE.ColorRepresentation): Part => [placed(new THREE.CylinderGeometry(r, r, len, 8), x, y, z, [0, 0, Math.PI / 2]), col];
const lathe = (pts: [number, number][], col: THREE.ColorRepresentation, seg = 20): Part => [new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg), col];
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Writes `text` centred at (x, y) in the brush font, shrunk to fit maxW (outline first when `edge` is given). */
export const brushText = (c: Ctx2D, text: string, x: number, y: number, maxW: number, size: number, ink: string, edge?: string) => {
  let s = size; c.font = `400 ${s}px ${BRUSH}`;
  while (c.measureText(text).width > maxW && s > 8) { s -= 2; c.font = `400 ${s}px ${BRUSH}`; }
  c.textAlign = 'center'; c.textBaseline = 'middle';
  if (edge) { c.strokeStyle = edge; c.lineWidth = Math.max(2, s * .08); c.lineJoin = 'round'; c.strokeText(text, x, y); }
  c.fillStyle = ink; c.fillText(text, x, y);
};
/** A plane facing +z with a canvas texture (cw×ch px) painted by `paint`. */
const painted = (w: number, h: number, cw: number, paint: (c: Ctx2D, W: number, H: number) => void, transparent = false) => {
  const [cv, c] = mkCanvas(cw, Math.round(cw * h / w)); paint(c, cv.width, cv.height);
  return mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex(cv), transparent, roughness: .85 }));
};
/** Red lucky paper with gold flecks and a gold double border. */
const redPaper = (c: Ctx2D, W: number, H: number, seed: number, border = true) => {
  c.fillStyle = TT.red; c.fillRect(0, 0, W, H); const r = seeded(seed);
  for (let i = 0; i < W * H / 260; i++) { c.fillStyle = `rgba(240,190,70,${.25 + r() * .5})`; c.fillRect(r() * W, r() * H, 1 + r() * 2.5, 1 + r() * 2); }
  if (border) { const m = Math.min(W, H) * .06; c.strokeStyle = TT.gold; c.lineWidth = m * .5; c.strokeRect(m, m, W - 2 * m, H - 2 * m); c.lineWidth = m * .18; c.strokeRect(m * 1.8, m * 1.8, W - 3.6 * m, H - 3.6 * m); }
};

/* ---------- blossom tree (toy + the environment's big tree) ---------- */
/** Five-petal flower in the xy plane (radius r). */
const flowerGeo = (r: number) => { const s = new THREE.Shape();
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2, b = a + Math.PI / 5, mid = a + Math.PI / 10;
    if (!i) s.moveTo(0, 0); s.quadraticCurveTo(Math.cos(a - .25) * r * 1.2, Math.sin(a - .25) * r * 1.2, Math.cos(mid) * r, Math.sin(mid) * r); s.quadraticCurveTo(Math.cos(b + .25) * r * 1.2, Math.sin(b + .25) * r * 1.2, 0, 0); }
  return new THREE.ShapeGeometry(s, 3); };
export interface TreeOpts { kind(): Bloom; density: number; envelopes: number; seed: number; pot: string }
/** A blossom tree (~1.15 tall) in a glazed pot: tube branches, instanced flowers coloured by `kind()` (re-read by the tick),
 *  little red envelopes hanging from twig tips. */
export function blossomTree(o: TreeOpts) {
  const r = seeded(o.seed), rr = (a: number, b: number) => a + (b - a) * r(), parts: Part[] = [], spots: THREE.Vector3[] = [], tips: THREE.Vector3[] = [];
  const potTop = .3, trunk = [V(0, potTop - .02, 0), V(.03, .45, .01), V(-.025, .62, -.01), V(.01, .76, 0)];
  parts.push(lathe([[0, 0], [.12, 0], [.16, .04], [.2, .16], [.2, .26], [.215, .285], [.2, .3], [0, .3]], o.pot, 24), [new THREE.TorusGeometry(.2, .008, 6, 28).rotateX(Math.PI / 2).translate(0, .2, 0), TT.gold],
    [new THREE.TorusGeometry(.17, .006, 6, 28).rotateX(Math.PI / 2).translate(0, .06, 0), TT.gold], cyl(.19, .19, .01, 0, .29, 0, '#3A2418', 20));
  const tc = new THREE.CatmullRomCurve3(trunk); parts.push([new THREE.TubeGeometry(tc, 12, .03, 7), '#4A3020']);
  const twig = (from: THREE.Vector3, dir: THREE.Vector3, len: number, rad: number, depth: number) => {
    const mid = from.clone().addScaledVector(dir, len * .5).add(V(rr(-.04, .04), rr(0, .05), rr(-.04, .04))), end = from.clone().addScaledVector(dir, len).add(V(0, rr(-.03, .06), 0));
    const pts = [from, mid, end]; parts.push(tube(pts, rad, depth ? '#5B3A24' : '#4A3020', 8, 5));
    const cv = new THREE.CatmullRomCurve3(pts);
    for (let k = 0; k < 6; k++) spots.push(cv.getPoint(.3 + k * .14));
    if (depth) tips.push(end); else for (let j = 0; j < 3; j++) { const p = cv.getPoint(rr(.35, .9)), d = dir.clone().add(V(rr(-.7, .7), rr(.1, .6), rr(-.7, .7))).normalize(); twig(p, d, len * rr(.4, .6), rad * .55, 1); }
  };
  for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + rr(-.3, .3), up = rr(.45, .9); twig(tc.getPoint(rr(.5, 1)), V(Math.cos(a), up, Math.sin(a)).normalize(), rr(.32, .46), .014, 0); }
  const wood = mesh(merge(parts), vc(.8));
  // flowers (+ a few buds and fresh leaves): one instanced mesh, white material tinted per instance
  const n = Math.round(Math.min(1.6, Math.max(.3, o.density)) * 260), fl = new THREE.InstancedMesh(flowerGeo(.026), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .65 }), n);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), kinds: number[] = [];
  for (let i = 0; i < n; i++) { const p = spots[i % spots.length]!.clone().add(V(rr(-.045, .045), rr(-.03, .04), rr(-.045, .045))), s = rr(.7, 1.2), k = r();
    kinds.push(k < .1 ? 2 : k < .25 ? 1 : 0); fl.setMatrixAt(i, m4.compose(p, q.setFromEuler(e.set(rr(-1.4, -.2), rr(0, 6.3), rr(0, 6.3))), sc.setScalar(kinds[i] === 1 ? s * .55 : s))); }
  let cur: Bloom | null = null; const col = new THREE.Color(), leafC = new THREE.Color('#7DA34A');
  const recolor = () => { const k = o.kind(); if (k === cur) return; cur = k; const b = bloom(k), pc = new THREE.Color(b.petal), dc = new THREE.Color(b.deep);
    for (let i = 0; i < n; i++) fl.setColorAt(i, kinds[i] === 2 ? leafC : col.copy(kinds[i] === 1 ? dc : pc).multiplyScalar(.88 + (i * 37 % 20) / 100));
    fl.instanceColor!.needsUpdate = true; };
  recolor();
  const g = group(wood, fl);
  // lì xì hanging from twig tips (evenly picked)
  const ne = Math.min(tips.length, Math.max(0, Math.round(o.envelopes)));
  if (ne) g.add(mesh(merge(Array.from({ length: ne }, (_, i) => { const t = tips[Math.floor(i * tips.length / ne)]!, y = t.y - .07, ry = rr(-.5, .5);
    return [cyl(.0015, .0015, .05, t.x, t.y - .025, t.z, TT.gold, 4), [placed(new RoundedBoxGeometry(.045, .07, .006, 1, .002), t.x, y - .02, t.z, [0, ry, 0]), TT.red] as Part,
      [placed(new THREE.BoxGeometry(.03, .022, .008), t.x, y - .015, t.z, [0, ry, 0]), TT.gold] as Part]; }).flat()), vc(.5)));
  return { group: g, recolor };
}

/* ---------- lantern (toy; the default ones hang high under the eave) ---------- */
function lantern(color: string, text: string) {
  const R0 = .15, H = .3, body = .09; // origin at the tassel tip; the pivot sits at the hook so the lantern swings from it
  const top = body + H + .05, pivot = at(new THREE.Group(), 0, top + .3, 0);
  const shell = new THREE.SphereGeometry(R0, 20, 14).scale(1, H / (2 * R0), 1).translate(0, body + H / 2, 0);
  const g = mesh(merge([[shell, color], ...[-1, 1].map(s => cyl(.07, .075, .03, 0, body + H / 2 + s * (H / 2 + .005), 0, TT.gold, 18)),
    cyl(.004, .004, .3, 0, top + .15, 0, '#3A2418', 5), [new THREE.TorusGeometry(.018, .004, 5, 10).translate(0, top + .3, 0), TT.gold],
    cyl(.012, .012, .03, 0, body - .01, 0, TT.gold, 8), [new THREE.ConeGeometry(.028, .085, 10).rotateX(Math.PI).translate(0, body - .0625, 0), TT.red]]), vc(.55));
  const parts: THREE.Object3D[] = [g];
  if (text) parts.push(at(painted(.15, .15, 128, (c, W, H2) => brushText(c, text, W / 2, H2 / 2 + 4, W * .9, 92, '#FFE08A', TT.redDeep), true), 0, body + H / 2, R0 + .004));
  const halo = at(glow('#FFC46A', .55, .35), 0, body + H / 2, 0); parts.push(halo);
  parts.forEach(p => { p.position.y -= top + .3; pivot.add(p); });
  return pivot;
}

/* ---------- couplet panel ---------- */
const coupletPanel = (line: string, seed: number) => {
  const words = line.normalize('NFC').trim().split(/\s+/).filter(Boolean).slice(0, 9), n = Math.max(1, words.length), cell = .13, w = .2, h = n * cell + .1;
  const p = painted(w, h, 128, (c, W, H) => { redPaper(c, W, H, seed); const ch = (H - 64) / n; words.forEach((wd, i) => brushText(c, wd, W / 2, 32 + ch * (i + .5) + 3, W * .78, 64, '#F7D27A', '#5A0E0E')); });
  return { p, h, w };
};

const toys: Record<string, ToyDef> = {
  blossom: toy({ label: 'Chậu mai / đào', icon: '🌼', props: { flower: 0, density: 1, envelopes: 6 },
    fields: [R('flower', 'Loại hoa (0 theo phiên bản · 1 mai · 2 đào)', 0, 2, 1), R('density', 'Độ dày hoa', .3, 1.6, .1), R('envelopes', 'Số bao lì xì', 0, 16, 1)],
    build(p) {
      const f = clampN(p.flower, 0, 0, 2), t = blossomTree({ kind: () => f === 1 ? 'mai' : f === 2 ? 'dao' : tet.variant, density: num(p.density, 1), envelopes: clampN(p.envelopes, 6, 0, 16), seed: 41, pot: TT.jade });
      t.group.userData.tick = t.recolor; t.group.userData.tickNoShadow = true; return t.group; // follows the variant (cheap no-op unless it changed)
    } }),
  kumquat: toy({ label: 'Cây quất', icon: '🍊', props: { fruits: 40 }, fields: [R('fruits', 'Số quả', 0, 120, 5)],
    build(p) {
      const r = seeded(17), cy = .62, n = clampN(p.fruits, 40, 0, 120), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3();
      const shell = () => { const u = r() * 2 - 1, a = r() * Math.PI * 2, k = Math.sqrt(1 - u * u); return V(k * Math.cos(a) * .28, cy + u * .25, k * Math.sin(a) * .28); };
      const base = mesh(merge([lathe([[0, 0], [.1, 0], [.13, .03], [.16, .18], [.175, .2], [.16, .21], [0, .21]], '#7A3B22'), [new THREE.TorusGeometry(.162, .007, 6, 24).rotateX(Math.PI / 2).translate(0, .15, 0), TT.gold],
        cyl(.15, .15, .01, 0, .2, 0, '#3A2418', 18), tube([V(0, .2, 0), V(.02, .3, 0), V(-.01, .4, .01)], .02, '#5A3A22', 6)]), vc(.6));
      const NL = 300, leaves = new THREE.InstancedMesh(new THREE.SphereGeometry(.03, 6, 4), new THREE.MeshStandardMaterial({ roughness: .55 }), NL), lc = [new THREE.Color('#2F6B2A'), new THREE.Color('#3E7D3A'), new THREE.Color('#4F8F3A')];
      for (let i = 0; i < NL; i++) { const p0 = shell().lerp(V(0, cy, 0), r() * .25); leaves.setMatrixAt(i, m4.compose(p0, q.setFromEuler(e.set(r() * 6, r() * 6, r() * 6)), s.set(1, .32, .6))); leaves.setColorAt(i, lc[i % 3]!); }
      const g = group(base, leaves);
      if (n) { const fr = new THREE.InstancedMesh(new THREE.SphereGeometry(.024, 10, 7), new THREE.MeshStandardMaterial({ color: '#F28C1B', roughness: .35 }), n);
        for (let i = 0; i < n; i++) { const p0 = shell(); p0.x *= 1.07; p0.z *= 1.07; p0.y = cy + (p0.y - cy) * 1.05; fr.setMatrixAt(i, m4.compose(p0, q.identity(), s.set(1, 1.1, 1))); }
        g.add(fr); }
      return g;
    } }),
  banhChung: toy({ label: 'Chồng bánh chưng', icon: '🟩', props: { count: 3 }, fields: [R('count', 'Số bánh', 1, 6, 1)],
    build(p) {
      const n = clampN(p.count, 3, 1, 6), S = .17, Hh = .065, lat = '#CDB57A';
      return group(mesh(merge(Array.from({ length: n }, (_, i) => { const y = i * (Hh + .003) + Hh / 2, ry = (i % 2 ? .12 : -.08) + i * .05, P = (g: THREE.BufferGeometry) => placed(g, 0, y, 0, [0, ry, 0]);
        return [[P(new RoundedBoxGeometry(S, Hh, S, 2, .012)), i % 2 ? '#3F6B2A' : '#4A7A30'] as Part, [P(new RoundedBoxGeometry(S * .9, Hh * .2, S * .9, 1, .004).translate(0, Hh * .41, 0)), '#557F35'] as Part,
          ...[-.045, .045].flatMap(o => [[P(new THREE.BoxGeometry(S + .006, Hh + .006, .007).translate(0, 0, o)), lat] as Part, [P(new THREE.BoxGeometry(.007, Hh + .006, S + .006).translate(o, 0, 0)), lat] as Part])]; }).flat()), vc(.75)));
    } }),
  fiveFruit: toy({ label: 'Mâm ngũ quả', icon: '🍍', props: { tray: TT.red }, fields: [C('tray', 'Màu mâm')],
    build(p) {
      const tr = str(p.tray, TT.red), y0 = .1, banana = '#86A83A';
      const fingers: Part[] = Array.from({ length: 7 }, (_, i) => { const a = Math.PI * (1.15 + i * .7 / 6) , c = Math.cos(a), s = Math.sin(a);
        return tube([V(c * .03, y0 + .02, s * .03 - .02), V(c * .14, y0 + .06, s * .12 - .02), V(c * .15, y0 + .17, s * .13 - .01), V(c * .1, y0 + .24, s * .08)], .017, i % 2 ? banana : '#7A9C34', 10, 6); });
      return group(mesh(merge([cyl(.08, .1, .05, 0, .025, 0, tr, 20), cyl(.05, .06, .03, 0, .065, 0, tr, 16), cyl(.21, .17, .03, 0, .09, 0, tr, 28),
        [new THREE.TorusGeometry(.21, .008, 6, 32).rotateX(Math.PI / 2).translate(0, .105, 0), TT.gold], [new THREE.TorusGeometry(.1, .005, 6, 24).rotateX(Math.PI / 2).translate(0, .05, 0), TT.gold],
        ...fingers, ball(.078, 0, y0 + .1, .03, '#C9D65A', [1, 1.05, 1], 16), cyl(.004, .006, .025, 0, y0 + .19, .03, '#5A3A22', 5), [placed(new THREE.SphereGeometry(.025, 6, 4), .02, y0 + .2, .035, [0, 0, -.6], [1, .2, .5]), TT.leaf] as Part,
        ball(.045, -.11, y0 + .045, .1, '#9DB36A', 1, 8), ball(.05, .11, y0 + .04, .1, '#F2C14E', [1, .65, .7]), ...[[-.04, .14], [.04, .15], [.14, -.02]].map(([x, z]) => ball(.03, x!, y0 + .03, z!, '#F28C1B')),
        ...[[-.15, .02], [-.13, -.04], [-.16, .07]].map(([x, z]) => ball(.016, x!, y0 + .02, z!, '#8DAA4A', 1, 8)), [placed(new THREE.ConeGeometry(.01, .06, 6), .17, y0 + .03, .05, [0, 0, 1.4]), '#D62F2F'] as Part]), vc(.5, { flatShading: true })));
    } }),
  lantern: toy({ label: 'Đèn lồng', icon: '🏮', props: { color: TT.red, text: 'Phúc' }, fields: [C('color', 'Màu đèn'), X('text', 'Chữ trên đèn (≤ 4 ký tự)')],
    build(p) {
      const pivot = lantern(str(p.color, TT.red), chars(p.text, 'Phúc', 4)), g = group(pivot);
      g.userData.spinners = [{ obj: pivot, axis: 'z', speed: 1.1, amp: .06 }, { obj: pivot, axis: 'x', speed: .7, amp: .03 }];
      return g;
    } }),
  couplet: toy({ label: 'Câu đối đỏ', icon: '🧧', props: { line1: 'Xuân về an khang khắp chốn', line2: 'Tết đến hạnh phúc mọi nhà', gap: .5 },
    fields: [X('line1', 'Vế trên (bên phải)'), X('line2', 'Vế dưới (bên trái)'), R('gap', 'Khoảng cách hai vế', .3, 2.4, .05)],
    build(p) {
      const gap = Math.min(2.4, Math.max(.3, num(p.gap, .5))), g = new THREE.Group();
      // read right to left: vế trên hangs on the right as you face it
      ([[str(p.line1, ''), 1, 3], [str(p.line2, ''), -1, 5]] as const).forEach(([line, s, seed]) => { const { p: pl, h, w } = coupletPanel(line, seed), x = s * gap / 2;
        g.add(at(pl, x, h / 2, .006), mesh(merge([rb(w + .01, h + .01, .01, x, h / 2, 0, TT.redDeep, .003), hcyl(.008, w + .06, x, h + .015, .004, '#5A3A22'),
          ...[-1, 1].map(k => hcyl(.012, .012, x + k * (w / 2 + .03), h + .015, .004, TT.gold))]), vc(.7)));
      });
      return g;
    } }),
  lixi: toy({ label: 'Bao lì xì', icon: '🧧', props: { text: 'An khang' }, fields: [X('text', 'Chữ trên bao')],
    build(p) {
      const text = chars(p.text, 'An khang', 14), W = .11, D = .17, n = 5;
      const g = group(mesh(merge(Array.from({ length: n }, (_, i) => [placed(new RoundedBoxGeometry(W, .005, D, 1, .002), (i - 2) * .012, .003 + i * .0055, (i % 2) * .008, [0, (i - 2) * .18, 0]), i % 2 ? TT.red : '#B71C1C'] as Part)), vc(.6)));
      const face = painted(W, D, 160, (c, Wc, Hc) => { redPaper(c, Wc, Hc, 9); c.fillStyle = TT.gold; c.beginPath(); c.arc(Wc / 2, Hc * .24, Wc * .13, 0, 7); c.fill(); c.fillStyle = TT.red; c.beginPath(); c.arc(Wc / 2, Hc * .24, Wc * .07, 0, 7); c.fill();
        brushText(c, text, Wc / 2, Hc * .6, Wc * .8, 46, '#F7D27A', '#5A0E0E'); });
      face.rotation.order = 'YXZ'; face.rotation.set(-Math.PI / 2, 2 * .18, 0); // lies on the top envelope
      g.add(at(face, 2 * .012, .003 + 4 * .0055 + .0032, 0));
      return g;
    } }),
  teaSet: toy({ label: 'Bộ ấm trà', icon: '🫖', props: { glaze: '#EDE6D6' }, fields: [C('glaze', 'Màu men')],
    build(p) {
      const gl = str(p.glaze, '#EDE6D6'), cups = [[.09, .05], [.13, -.03], [.05, -.07], [-.01, .07]] as const;
      const g = group(mesh(merge([rb(.36, .02, .26, 0, .01, 0, '#5A3420', .006), rb(.34, .006, .24, 0, .021, 0, '#6B4226', .003),
        [new THREE.LatheGeometry(([[0, 0], [.035, 0], [.055, .02], [.062, .045], [.05, .075], [.028, .085], [0, .085]] as const).map(([x, y]) => new THREE.Vector2(x, y)), 20).translate(-.07, .024, 0), gl],
        tube([V(-.02, .05, 0), V(.005, .065, 0), V(.02, .09, 0)], .007, gl, 8, 5), [new THREE.TorusGeometry(.03, .006, 5, 12, Math.PI).rotateZ(Math.PI / 2).translate(-.13, .065, 0), gl],
        ball(.012, -.07, .114, 0, gl, 1, 8), ...cups.flatMap(([x, z]) => [cyl(.022, .015, .03, x, .039, z, gl, 14), cyl(.019, .019, .002, x, .05, z, '#8A5A1E', 14)])]), vc(.3)));
      g.userData.tick = steam(g, [[.02, .1, 0], ...cups.slice(0, 2).map(([x, z]) => [x, .055, z] as [number, number, number])]); g.userData.tickNoShadow = true;
      return g;
    } }),
  mutTray: toy({ label: 'Khay mứt Tết', icon: '🍬', props: { tray: TT.red }, fields: [C('tray', 'Màu khay')],
    build(p) {
      const tr = str(p.tray, TT.red), r = seeded(23), cols = ['#FFF8EA', '#F2D98A', '#F5E6C8', '#F28C1B', '#D84A3A', '#7A4A28'], y = .04;
      const fill: Part[] = cols.flatMap((col, k) => { const a = (k + .5) / 6 * Math.PI * 2; return Array.from({ length: 7 }, () => { const d = .085 + r() * .05, b = a + (r() - .5) * .7, x = Math.cos(b) * d, z = Math.sin(b) * d;
        return k === 0 ? [placed(new THREE.BoxGeometry(.035, .006, .01), x, y + .006, z, [0, r() * 3, 0]), col] as Part : k === 1 ? [placed(new THREE.BoxGeometry(.018, .01, .014), x, y + .007, z, [0, r() * 3, 0]), col] as Part : ball(.011, x, y + .008, z, col, k === 5 ? [1.3, .6, 1] : 1, 7); }); });
      return group(mesh(merge([cyl(.18, .17, .04, 0, .02, 0, tr, 8), [new THREE.TorusGeometry(.18, .006, 5, 8).rotateX(Math.PI / 2).rotateY(Math.PI / 8).translate(0, .04, 0), TT.gold],
        [new THREE.CylinderGeometry(.055, .055, .022, 20, 1, true).translate(0, .049, 0), TT.gold], ...Array.from({ length: 6 }, (_, k) => [placed(new THREE.BoxGeometry(.1, .02, .005), Math.cos(k / 6 * Math.PI * 2) * .11, .049, Math.sin(k / 6 * Math.PI * 2) * .11, [0, -k / 6 * Math.PI * 2, 0]), TT.gold] as Part),
        ...fill, ...Array.from({ length: 16 }, (_, i) => ball(.008, Math.cos(i * 2.4) * .03 * Math.sqrt(i / 16), y + .006, Math.sin(i * 2.4) * .03 * Math.sqrt(i / 16), '#5A1414', [1.4, .5, 1], 6))]), vc(.4)));
    } }),
  firecracker: toy({ label: 'Dây pháo giấy', icon: '🎐', props: { length: 14 }, fields: [R('length', 'Số tầng pháo giấy', 4, 30, 1)],
    build(p) {
      const n = clampN(p.length, 14, 4, 30), step = .055, y0 = .12, top = y0 + n * step;
      const g = group(mesh(merge([cyl(.004, .004, top - .04, 0, (top + .04) / 2, 0, '#C9A24A', 5), [new THREE.ConeGeometry(.03, .1, 8).rotateX(Math.PI).translate(0, .07, 0), TT.red], cyl(.012, .012, .02, 0, .125, 0, TT.gold, 8),
        ...Array.from({ length: n }, (_, k) => [-1, 1].flatMap(s => { const a = k * .55 + (s > 0 ? 0 : Math.PI), yy = y0 + k * step + .03, P = (geo: THREE.BufferGeometry) => placed(geo.translate(0, -.035, 0).rotateZ(s * 1.1).rotateY(a), 0, yy, 0);
          return [[P(new THREE.CylinderGeometry(.011, .011, .06, 8)), k % 3 === 2 ? TT.redDeep : TT.red] as Part, [P(new THREE.CylinderGeometry(.012, .012, .008, 8).translate(0, -.026, 0)), TT.gold] as Part]; })).flat(),
        [placed(new RoundedBoxGeometry(.09, .09, .008, 1, .004), 0, top + .06, 0, [0, 0, Math.PI / 4]), TT.red], cyl(.003, .003, .08, 0, top + .14, 0, '#C9A24A', 4)]), vc(.6)));
      g.add(at(painted(.075, .075, 96, (c, W, H) => brushText(c, 'Phúc', W / 2, H / 2 + 3, W * .86, 60, '#F7D27A', '#5A0E0E'), true), 0, top + .06, .006));
      // paper decoration only: a few soft gold glints twinkle along it (no explosions)
      const glints = Array.from({ length: 4 }, (_, i) => at(glow('#FFE29A', .07, 0), (i % 2 ? .04 : -.04), y0 + (i + .5) * (n * step / 4), .03)); g.add(...glints);
      g.userData.tickNoShadow = true; g.userData.tick = (t: number) => glints.forEach((s, i) => { s.material.opacity = .9 * Math.max(0, Math.sin(t * 1.7 + i * 2.1)) ** 6; });
      return g;
    } }),
  watermelon: toy({ label: 'Dưa hấu khắc chữ', icon: '🍉', props: { text: 'Phúc' }, fields: [X('text', 'Chữ khắc (≤ 6 ký tự)')],
    build(p) {
      const text = chars(p.text, 'Phúc', 6), [cv, c] = mkCanvas(512, 256), r = seeded(3);
      c.fillStyle = '#2F5D1F'; c.fillRect(0, 0, 512, 256); c.strokeStyle = '#5E9A3C'; c.lineCap = 'round';
      for (let k = 0; k < 22; k++) { const x0 = k * 512 / 22 + 8; c.lineWidth = 6 + r() * 5; c.beginPath(); for (let y = 0; y <= 256; y += 12) c.lineTo(x0 + Math.sin(y * .06 + k) * 4 + (r() - .5) * 4, y); c.stroke(); } // v runs along the melon: stripes end to end
      // carved window tilted ~40° up from +z toward the high camera (u ≈ .36 on the rotated sphere): pale rind ring, text cut into the red flesh; text runs along v (canvas down)
      c.save(); c.translate(184, 128); c.fillStyle = '#E4F0BE'; c.beginPath(); c.ellipse(0, 0, 50, 92, 0, 0, 7); c.fill(); c.fillStyle = '#F7FBE8'; c.beginPath(); c.ellipse(0, 0, 42, 84, 0, 0, 7); c.fill();
      c.rotate(Math.PI / 2); brushText(c, text, 0, 2, 160, 66, '#D62F3A', '#9C1B26'); c.restore();
      const m = mesh(new THREE.SphereGeometry(.15, 28, 20).rotateZ(Math.PI / 2).scale(1.22, 1, 1).translate(0, .145, 0), new THREE.MeshStandardMaterial({ map: tex(cv), roughness: .35 }));
      return group(m, mesh(merge([hcyl(.007, .03, -.195, .145, 0, '#6B5A2A')]), vc(.8)));
    } }),
};
export default toys;

/** Rising steam wisps; returns a tick. */
function steam(g: THREE.Group, spots: [number, number, number][]) {
  const s = spots.flatMap(([x, y, z]) => [0, 1, 2].map(k => ({ sp: at(glow('#FFFFFF', .05, 0), x, y, z), x, y, z, ph: k / 3 }))); s.forEach(q => g.add(q.sp));
  return (t: number) => s.forEach((q, i) => { const f = (t * .35 + q.ph) % 1; q.sp.position.set(q.x + Math.sin(t * 1.3 + i) * .01 * f, q.y + f * .16, q.z); q.sp.scale.setScalar(.03 + f * .07); q.sp.material.opacity = .1 * Math.sin(f * Math.PI); });
}

const T = (type: string, x: number, z: number, ry = 0, props: ToyProps = {}, y = 0, s = 1): Toy =>
  ({ id: uid('t'), type, x, z, y, ry, s, props: { ...toys[type]!.props, ...props } });
/** Tea set, candied fruit and lì xì on the tea table; five-fruit tray and bánh chưng on the altar console; the couplet
 *  pair on the door pillars; four lanterns high under the eave; kumquat and the paper garland on the right; a carved
 *  watermelon by the mat (all off the book: |x| > 1.9 or |z| > .95). */
export function defaultToys(): Toy[] {
  const { tea, altar, backZ: bz, pillarX, eave } = ROOM;
  return [
    T('teaSet', tea.x - .25, tea.z - .02, .2, {}, tea.y), T('mutTray', tea.x + .33, tea.z + .04, 0, {}, tea.y), T('lixi', tea.x + .02, tea.z + .22, .5, {}, tea.y),
    T('fiveFruit', altar.x - .2, altar.z, 0, {}, altar.y), T('banhChung', altar.x + .42, altar.z + .02, .3, { count: 4 }, altar.y),
    T('couplet', 0, bz + .4, 0, { gap: pillarX * 2 }, 1.0),
    T('lantern', -3.0, -2.2, 0, { text: 'Phúc' }, 1.95), T('lantern', 3.0, -2.2, 0, { text: 'Lộc' }, 1.95), T('lantern', -4.15, -1.9, 0, { text: 'An', color: TT.gold }, 1.85), T('lantern', 4.15, -1.9, 0, { text: 'Thọ' }, 1.85),
    T('kumquat', 3.55, -1.05, .4, {}, 0, 1.6), T('firecracker', eave.colX - .02, eave.z + .14, 0, {}, .7), T('watermelon', 2.4, 1.4, -.35),
  ];
}
/** Anywhere on the floor except the mat centre around the book, the blossom tree, the tea table and the altar. */
export function randomSpot(): [number, number] {
  const { tree, tea, altar } = ROOM;
  for (;;) { const x = -4.4 + Math.random() * 8.8, z = -2.0 + Math.random() * 4.3;
    if ((Math.abs(x) > 2.1 || Math.abs(z) > 1.3) && Math.hypot(x - tree.x, z - tree.z) > 1 && !(Math.abs(x - tea.x) < .95 && z < tea.z + .65) && !(Math.abs(x - altar.x) < 1 && z < altar.z + .6)) return [x, z]; }
}
