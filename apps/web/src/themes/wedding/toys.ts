// Wedding toys: low-poly, every mesh casts a shadow (ToyManager sets it). Repeated parts are merged into one
// vertex-coloured geometry (palette.ts merge) — ToyManager's disposeTree frees geometries, not InstancedMesh.
import * as THREE from 'three';
import { uid } from '@bs/shared';
import type { Toy, ToyProps } from '@bs/shared';
import { mkCanvas } from '../../core/canvas';
import { shared } from '../../core/dispose';
import type { Spinner, ToyDef, ToyField } from '../types';
import { SCRIPT, W, glass, merge, metal, placed, roseBloom, satin, tex } from './palette';

const C = <K extends string>(k: K, l: string): ToyField<K> => [k, l, 'color'];
const X = <K extends string>(k: K, l: string): ToyField<K> => [k, l, 'text'];
const R = <K extends string>(k: K, l: string, a: number, b: number, s: number): ToyField<K> => [k, l, 'range', a, b, s];
// field keys must name real props (checked here; ToyDef itself stays covariant in its props)
const toy = <Pr extends ToyProps>(d: ToyDef<Pr> & { fields: ToyField<keyof Pr & string>[] }): ToyDef<Pr> => d;
const group = (...o: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...o); return g; };
const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); return o; };
const num = (v: string | number | undefined, d: number) => (typeof v === 'number' && isFinite(v) ? v : d); // props come from user JSON
const str = (v: string | number | undefined, d: string) => (typeof v === 'string' ? v : d);
const vc = (rough = .55, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, ...extra });
const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => new THREE.Mesh(g, m);
/** Additive glow billboard (not pickable: a Sprite raycast would select the toy from far away). */
let glowTex: THREE.Texture | null = null; // one texture for every glow in every theme; per-sprite materials (opacity animates)
export function glow(color: string, size: number, opacity = .8) {
  if (!glowTex) { const [cv, c] = mkCanvas(64, 64), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); glowTex = shared(tex(cv)); }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.setScalar(size); s.raycast = () => {}; return s;
}
/** White-draped round table (top at y = .6) for the tower and the cake. */
const table = () => mesh(merge([[new THREE.CylinderGeometry(.44, .56, .6, 28, 1, true).translate(0, .3, 0), W.white], [new THREE.CircleGeometry(.44, 28).rotateX(-Math.PI / 2).translate(0, .6, 0), W.white],
  [new THREE.TorusGeometry(.44, .012, 5, 28).rotateX(Math.PI / 2).translate(0, .59, 0), W.champagne]]), vc(.85, { side: THREE.DoubleSide }));
const flameMesh = () => mesh(new THREE.ConeGeometry(.016, .06, 8).translate(0, .03, 0), new THREE.MeshBasicMaterial({ color: '#FFD27A', toneMapped: false }));

const toys: Record<string, ToyDef> = {
  candle: toy({ label: 'Nến ly thuỷ tinh', icon: '🕯️', props: { height: .35, flame: 1, flicker: 1 },
    fields: [R('height', 'Chiều cao', .15, .8, .05), R('flame', 'Ngọn lửa (0 tắt · 1 bật)', 0, 1, 1), R('flicker', 'Tốc độ lung linh', 0, 3, .1)],
    build(p) {
      const H = num(p.height, .35), g = group(at(mesh(new THREE.CylinderGeometry(.075, .07, H, 20, 1, true), glass()), 0, H / 2, 0),
        at(mesh(new THREE.CylinderGeometry(.05, .05, H * .45, 16), satin(W.ivory, .7)), 0, H * .225, 0));
      if (num(p.flame, 1) >= .5) {
        const f = at(flameMesh(), 0, H * .45, 0), sp = num(p.flicker, 1) * 8;
        g.add(f, at(glow('#FFC37A', .35), 0, H * .45 + .04, 0));
        const spinners: Spinner[] = [{ obj: f, axis: 'z', speed: sp, amp: .18 }, { obj: f, axis: 'x', speed: sp * 1.3, amp: .12 }];
        g.userData.spinners = spinners;
      }
      return g;
    } }),
  bouquet: toy({ label: 'Bó hoa hồng', icon: '💐', props: { c1: W.blush, c2: W.ivory, size: 1 }, fields: [C('c1', 'Hoa chính'), C('c2', 'Hoa phụ'), R('size', 'Kích thước', .6, 1.8, .05)],
    build(p) {
      const parts: [THREE.BufferGeometry, THREE.ColorRepresentation][] = [[new THREE.CylinderGeometry(.03, .045, .22, 8).translate(0, .11, 0), '#4F6B4A'],
        [new THREE.TorusGeometry(.04, .014, 6, 12).rotateX(Math.PI / 2).translate(0, .15, 0), W.champagne]];
      for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; parts.push([placed(new THREE.IcosahedronGeometry(.05, 0), Math.cos(a) * .1, .23, Math.sin(a) * .1, [0, a, .6], [1, .25, .6]), W.sage]); }
      [[0, .32, 0], ...Array.from({ length: 7 }, (_, i) => { const a = i / 7 * Math.PI * 2; return [Math.cos(a) * .085, .28, Math.sin(a) * .085]; })].forEach(([x, y, z], i) =>
        parts.push(...roseBloom(.045, x!, y!, z!, i % 3 === 1 ? str(p.c2, W.ivory) : str(p.c1, W.blush))));
      const m = mesh(merge(parts), vc(.6)); m.scale.setScalar(num(p.size, 1)); return group(m);
    } }),
  hydrangea: toy({ label: 'Cẩm tú cầu', icon: '🪻', props: { color: '#C8D3EA' }, fields: [C('color', 'Màu hoa')],
    build(p) {
      const base = new THREE.Color(str(p.color, '#C8D3EA')), parts: [THREE.BufferGeometry, THREE.ColorRepresentation][] = [
        [new THREE.CylinderGeometry(.13, .1, .2, 18).translate(0, .1, 0), W.white], [new THREE.TorusGeometry(.13, .012, 5, 18).rotateX(Math.PI / 2).translate(0, .2, 0), W.champagne]];
      for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; parts.push([placed(new THREE.IcosahedronGeometry(.08, 0), Math.cos(a) * .13, .24, Math.sin(a) * .13, [0, a, .5], [1.2, .2, .7]), W.sage]); }
      [[0, .33, 0, .11], [.09, .29, .04, .08], [-.08, .29, .05, .08], [.02, .3, -.09, .08]].forEach(([x, y, z, r], k) => {
        for (let i = 0; i < 16; i++) { const u = i / 16 * Math.PI * 2, v = Math.acos(1 - 2 * ((i * .618) % 1)) * .6, c = base.clone().offsetHSL(0, 0, ((i + k) % 4 - 1.5) * .03);
          parts.push([new THREE.IcosahedronGeometry(r! * .32, 0).translate(x! + Math.sin(v) * Math.cos(u) * r!, y! + Math.cos(v) * r!, z! + Math.sin(v) * Math.sin(u) * r!), c]); }
      });
      return group(mesh(merge(parts), vc(.7, { flatShading: true })));
    } }),
  spiral: toy({ label: 'Bậc xoắn trang trí', icon: '🌀', props: { steps: 10, height: 1.1, color: '#F7F4EF' }, fields: [R('steps', 'Số bậc', 6, 16, 1), R('height', 'Chiều cao', .5, 2, .05), C('color', 'Màu')],
    build(p) {
      const n = Math.round(Math.min(16, Math.max(6, num(p.steps, 10)))), H = num(p.height, 1.1), col = str(p.color, '#F7F4EF');
      const parts: [THREE.BufferGeometry, THREE.ColorRepresentation][] = [[new THREE.CylinderGeometry(.025, .025, H, 8).translate(0, H / 2, 0), W.champagne], [new THREE.CylinderGeometry(.2, .22, .04, 20).translate(0, .02, 0), col]];
      for (let i = 0; i < n; i++) { const a = i * .55; parts.push([placed(new THREE.BoxGeometry(.32, .035, .14), Math.cos(a) * .15, (i + .7) * H / (n + .5), -Math.sin(a) * .15, [0, a, 0]), col]); }
      parts.push(...roseBloom(.05, 0, H + .02, 0, W.blush), ...roseBloom(.035, .06, H - .01, .03, W.ivory));
      return group(mesh(merge(parts), vc(.4)));
    } }),
  cloud: toy({ label: 'Mây hoa', icon: '☁️', props: { c1: W.blush, c2: W.ivory, density: 1 }, fields: [C('c1', 'Hoa 1'), C('c2', 'Hoa 2'), R('density', 'Độ dày', .4, 2, .1)],
    build(p) {
      const n = Math.round(40 * Math.min(2, Math.max(.4, num(p.density, 1)))), c1 = str(p.c1, W.blush), c2 = str(p.c2, W.ivory);
      const parts: [THREE.BufferGeometry, THREE.ColorRepresentation][] = [-.6, .6].flatMap(x => [[new THREE.CylinderGeometry(.012, .012, 1.05, 6).translate(x, .52, 0), W.champagne], [new THREE.CylinderGeometry(.08, .1, .03, 12).translate(x, .015, 0), W.champagne]] as [THREE.BufferGeometry, string][]);
      for (let i = 0; i < n; i++) { // golden-angle points on the upper part of an ellipsoid
        const u = i * 2.39996, v = Math.acos(1 - 1.5 * (i + .5) / n), x = Math.sin(v) * Math.cos(u) * .85, y = 1.1 + Math.cos(v) * .22, z = Math.sin(v) * Math.sin(u) * .3, r = .07 + (i * .37 % 1) * .045;
        parts.push([new THREE.IcosahedronGeometry(r, 0).translate(x, y, z), i % 3 === 2 ? c2 : i % 7 === 3 ? W.white : c1]);
        if (i % 2) parts.push([new THREE.IcosahedronGeometry(.018, 0).translate(x * 1.08, y + .04, z * 1.2), W.white]); // baby's breath
      }
      return group(mesh(merge(parts), vc(.75, { flatShading: true })));
    } }),
  curtain: toy({ label: 'Rèm pha lê', icon: '✨', props: { width: 1.4, strands: 24 }, fields: [R('width', 'Chiều rộng', .6, 3, .1), R('strands', 'Số dây', 8, 48, 1)],
    build(p) {
      const Wd = num(p.width, 1.4), n = Math.round(Math.min(48, Math.max(8, num(p.strands, 24)))), top = 1.5, g = new THREE.Group(), spinners: Spinner[] = [];
      g.add(mesh(merge([[new THREE.CylinderGeometry(.015, .015, Wd + .1, 8).rotateZ(Math.PI / 2).translate(0, top, 0), W.champagne],
        ...[-1, 1].flatMap(s => [[new THREE.CylinderGeometry(.015, .015, top, 8).translate(s * (Wd / 2 + .05), top / 2, 0), W.champagne], [new THREE.CylinderGeometry(.07, .08, .03, 10).translate(s * (Wd / 2 + .05), .015, 0), W.champagne]] as [THREE.BufferGeometry, string][])]), metal(true)));
      const lineMat = new THREE.LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: .55 }), bead = glass('#F4FBFF', .75);
      for (let k = 0; k < 3; k++) { // three sway groups, strands interleaved
        const pts: number[] = [], beads: [THREE.BufferGeometry, string][] = [];
        for (let i = k; i < n; i += 3) {
          const x = -Wd / 2 + (i + .5) * Wd / n, L = .7 + .45 * Math.sin(i * 1.7) ** 2; pts.push(x, 0, 0, x, -L, 0);
          for (let b = 1; b * .09 < L; b++) beads.push([new THREE.OctahedronGeometry(.014).translate(x, -b * .09, 0), W.white]);
        }
        const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        const pivot = at(group(new THREE.LineSegments(lg, lineMat), mesh(merge(beads), bead)), 0, top, 0); g.add(pivot);
        spinners.push({ obj: pivot, axis: 'x', speed: .9 + k * .23, amp: .05 });
      }
      g.userData.spinners = spinners; return g;
    } }),
  tower: toy({ label: 'Tháp ly champagne', icon: '🥂', props: { tiers: 4, drink: '#F3D58A' }, fields: [R('tiers', 'Số tầng', 3, 6, 1), C('drink', 'Màu rượu')],
    build(p) {
      const n = Math.round(Math.min(6, Math.max(3, num(p.tiers, 4)))), sp = .7 / n, gh = .105;
      const profile = [[0, 0], [.035, 0], [.036, .004], [.007, .012], [.005, .06], [.02, .066], [.058, .09], [.062, .1]].map(([x, y]) => new THREE.Vector2(x! * sp / .13, y!));
      const glasses: [THREE.BufferGeometry, string][] = [], drinks: [THREE.BufferGeometry, string][] = [];
      for (let k = 0; k < n; k++) { const m = n - k; // square pyramid, tier k has m×m glasses
        for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { const x = (i - (m - 1) / 2) * sp, z = (j - (m - 1) / 2) * sp, y = .602 + k * gh; // .002 above the table top: no coplanar glass feet (z-fighting)
          glasses.push([new THREE.LatheGeometry(profile, 10).translate(x, y, z), W.white]); drinks.push([new THREE.CylinderGeometry(.052 * sp / .13, .03 * sp / .13, .02, 10).translate(x, y + .085, z), str(p.drink, '#F3D58A')]); }
      }
      return group(table(), mesh(merge(glasses), glass('#F4FBFF', .35)), mesh(merge(drinks), vc(.25, { emissive: '#3a2a08' })));
    } }),
  cake: toy({ label: 'Bánh cưới', icon: '🎂', props: { tiers: 3, cream: W.ivory, flower: W.blush, topper: 'M & T' },
    fields: [R('tiers', 'Số tầng', 2, 5, 1), C('cream', 'Màu kem'), C('flower', 'Màu hoa'), X('topper', 'Chữ trên đỉnh')],
    build(p) {
      const n = Math.round(Math.min(5, Math.max(2, num(p.tiers, 3)))), cream = str(p.cream, W.ivory), fl = str(p.flower, W.blush), dark = new THREE.Color(cream).multiplyScalar(.92);
      const parts: [THREE.BufferGeometry, THREE.ColorRepresentation][] = [[new THREE.CylinderGeometry(.06, .2, .05, 20).translate(0, .625, 0), W.champagne], [new THREE.CylinderGeometry(.34, .34, .02, 28).translate(0, .66, 0), W.champagne]];
      let y = .67;
      for (let k = 0; k < n; k++) { const r = .3 - k * (.2 / Math.max(1, n - 1)) * (n > 2 ? 1 : .6), h = .15;
        parts.push([new THREE.CylinderGeometry(r, r, h, 28).translate(0, y + h / 2, 0), cream], [new THREE.TorusGeometry(r, .012, 5, 28).rotateX(Math.PI / 2).translate(0, y + .01, 0), dark]);
        const a = k * 1.3; parts.push(...roseBloom(.035, Math.cos(a) * r, y + h * .8, Math.sin(a) * r, fl), ...roseBloom(.028, Math.cos(a + .4) * r, y + h * .5, Math.sin(a + .4) * r, W.white));
        y += h;
      }
      parts.push(...roseBloom(.045, 0, y + .02, 0, fl));
      const g = group(table(), mesh(merge(parts), vc(.6)));
      const text = str(p.topper, '').trim().slice(0, 12);
      if (text) { // gold script topper on two sticks; alphaTest so the shadow follows the letters
        const [cv, c] = mkCanvas(512, 192); c.font = `700 120px ${SCRIPT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#C9A45C'; c.strokeStyle = '#8C6D35'; c.lineWidth = 3; c.fillText(text, 256, 100); c.strokeText(text, 256, 100);
        g.add(at(mesh(new THREE.PlaneGeometry(.36, .135), new THREE.MeshStandardMaterial({ map: tex(cv), transparent: true, alphaTest: .4, side: THREE.DoubleSide, metalness: .4, roughness: .4 })), 0, y + .17, 0),
          mesh(merge([-.08, .08].map(x => [new THREE.CylinderGeometry(.003, .003, .12, 4).translate(x, y + .07, 0), W.champagne] as [THREE.BufferGeometry, string])), vc(.4)));
      }
      return g;
    } }),
  piano: toy({ label: 'Đàn piano', icon: '🎹', props: { finish: 0 }, fields: [R('finish', 'Màu (0 đen · 1 trắng)', 0, 1, 1)],
    build(p) {
      const col = num(p.finish, 0) >= .5 ? '#F5F2EC' : W.piano, body = new THREE.MeshPhysicalMaterial({ color: col, roughness: .25, clearcoat: 1, clearcoatRoughness: .08 });
      const sh = new THREE.Shape(); sh.moveTo(-.45, 0); sh.lineTo(.45, 0); sh.lineTo(.45, .35); sh.bezierCurveTo(.45, .72, .05, .62, 0, 1.02); sh.quadraticCurveTo(-.1, 1.2, -.3, 1.2); sh.lineTo(-.45, 1.2); sh.closePath();
      const box = at(mesh(new THREE.ExtrudeGeometry(sh, { depth: .22, bevelEnabled: true, bevelSize: .01, bevelThickness: .01, bevelSegments: 1, curveSegments: 14 }).rotateX(-Math.PI / 2), body), 0, .5, 0);
      const lid = mesh(new THREE.ExtrudeGeometry(sh, { depth: .015, bevelEnabled: false, curveSegments: 14 }).rotateX(-Math.PI / 2).translate(.45, 0, 0), body);
      const hinge = at(group(lid), -.45, .73, 0); hinge.rotation.z = .55;
      const legs = mesh(merge([[-.38, -.08], [.38, -.08], [-.3, -1.05]].map(([x, z]) => [new THREE.CylinderGeometry(.03, .022, .5, 8).translate(x!, .25, z!), col] as [THREE.BufferGeometry, string])
        .concat([[new THREE.CylinderGeometry(.006, .006, .42, 5).rotateZ(-.9).translate(.18, .88, -.55), '#888888'], [new THREE.BoxGeometry(.12, .04, .06).translate(0, .09, -.25), W.champagne]])), vc(.3));
      const keys: [THREE.BufferGeometry, string][] = [[new THREE.BoxGeometry(.84, .03, .15).translate(0, .64, .075), '#F8F6F0'], [new THREE.BoxGeometry(.9, .06, .04).translate(0, .66, .17), col]];
      for (let i = 0; i < 36; i++) if ([1, 2, 4, 5, 6].includes(i % 7)) keys.push([new THREE.BoxGeometry(.012, .018, .085).translate(-.42 + (i + .5) * .84 / 36 - .012, .66, .045), '#111111']);
      const bench = mesh(merge([[new THREE.BoxGeometry(.5, .06, .2).translate(0, .4, .5), col], ...[-.21, .21].flatMap(x => [-.08, .08].map(z => [new THREE.BoxGeometry(.03, .37, .03).translate(x, .185, .5 + z), col] as [THREE.BufferGeometry, string]))]), vc(.3));
      return group(box, hinge, legs, mesh(merge(keys), vc(.35)), bench);
    } }),
  neon: toy({ label: 'Biển neon chữ', icon: '💡', props: { text: 'M&T', glow: '#FF9FB8', intensity: 1 }, fields: [X('text', 'Chữ (tối đa 3 ký tự)'), C('glow', 'Màu sáng'), R('intensity', 'Độ sáng', 0, 2, .1)],
    build(p) {
      const text = [...str(p.text, 'M&T').trim()].slice(0, 3).join(''), col = str(p.glow, '#FF9FB8'), k = Math.max(0, num(p.intensity, 1));
      // hedge panel behind the letters
      const [hc, hx] = mkCanvas(256, 192); hx.fillStyle = '#2A4434'; hx.fillRect(0, 0, 256, 192);
      for (let i = 0; i < 700; i++) { hx.fillStyle = ['#3E6B4C', '#4F7D58', '#2F523C', '#6A9A6E'][i % 4]!; hx.beginPath(); hx.ellipse((i * 97.13) % 256, (i * 57.71) % 192, 7, 3.5, i, 0, 7); hx.fill(); }
      const panel = mesh(new THREE.BoxGeometry(1, .72, .08), new THREE.MeshStandardMaterial({ map: tex(hc), roughness: .9 })); panel.position.y = .82;
      const feet = mesh(merge([-.42, .42].flatMap(x => [[new THREE.BoxGeometry(.04, .46, .04).translate(x, .23, -.02), W.champagne], [new THREE.BoxGeometry(.06, .02, .3).translate(x, .01, -.02), W.champagne]] as [THREE.BufferGeometry, string][])), vc(.35, { metalness: .6 }));
      const [cv, c] = mkCanvas(512, 320); c.font = `700 190px ${SCRIPT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
      c.shadowColor = col; c.shadowBlur = 28; c.strokeStyle = col; c.lineWidth = 14; c.strokeText(text, 256, 170); c.shadowBlur = 0; c.strokeStyle = '#FFF4F7'; c.lineWidth = 5; c.strokeText(text, 256, 170);
      const lm = new THREE.MeshBasicMaterial({ map: tex(cv), transparent: true, depthWrite: false, toneMapped: false }); lm.color.setScalar(.35 + .4 * Math.min(k, 1.6));
      const letters = mesh(new THREE.PlaneGeometry(.9, .56), lm); letters.position.set(0, .82, .045);
      const halo = at(glow(col, 1.3, .28 * k), 0, .82, .12);
      return group(panel, feet, letters, halo);
    } }),
  ringBox: toy({ label: 'Hộp nhẫn', icon: '💍', props: { open: 1, metal: 0 }, fields: [R('open', 'Mở hộp (0 đóng · 1 mở)', 0, 1, 1), R('metal', 'Kim loại (0 vàng · 1 bạc)', 0, 1, 1)],
    build(p) {
      const velvet = satin('#B5475E', .9), gold = num(p.metal, 0) < .5;
      const base = mesh(merge([[new THREE.BoxGeometry(.16, .08, .16).translate(0, .04, 0), '#B5475E'], [new THREE.BoxGeometry(.13, .012, .13).translate(0, .081, 0), '#EFE4DA'], [new THREE.BoxGeometry(.13, .004, .01).translate(0, .088, .0), '#6B5A60']]), vc(.9));
      const lid = at(mesh(new THREE.BoxGeometry(.16, .05, .16).translate(0, .025, .08), velvet), 0, .08, -.08);
      lid.rotation.x = num(p.open, 1) >= .5 ? -1.9 : 0;
      const m = metal(gold), rings = group(at(mesh(new THREE.TorusGeometry(.03, .006, 8, 24), m), -.022, .11, 0), at(mesh(new THREE.TorusGeometry(.027, .005, 8, 24), m), .022, .108, 0));
      const stone = at(mesh(new THREE.OctahedronGeometry(.011), new THREE.MeshPhysicalMaterial({ color: '#F3FAFF', roughness: 0, clearcoat: 1, metalness: .1 })), -.022, .145, 0);
      return group(base, lid, rings, stone);
    } }),
  doves: toy({ label: 'Đôi bồ câu', icon: '🕊️', props: { color: W.white }, fields: [C('color', 'Màu lông')],
    build(p) {
      const col = str(p.color, W.white), g = group(mesh(merge([[new THREE.CylinderGeometry(.16, .18, .12, 20).translate(0, .06, 0), W.ivory], [new THREE.TorusGeometry(.16, .01, 5, 20).rotateX(Math.PI / 2).translate(0, .12, 0), W.champagne]]), vc(.5)));
      const spinners: Spinner[] = [];
      for (const s of [-1, 1]) {
        const d = mesh(merge([[placed(new THREE.SphereGeometry(.06, 10, 8), 0, 0, 0, [0, 0, -.25], [1.5, .9, .9]), col], [new THREE.SphereGeometry(.035, 10, 8).translate(.08, .05, 0), col],
          [new THREE.ConeGeometry(.012, .03, 6).rotateZ(-Math.PI / 2).translate(.125, .045, 0), W.champagne], [placed(new THREE.ConeGeometry(.04, .09, 6), -.1, .015, 0, [0, 0, Math.PI / 2 + .3], [1, 1, .35]), col],
          ...[-1, 1].map(w => [placed(new THREE.SphereGeometry(.05, 8, 6), -.01, .035, w * .045, [w * .5, 0, -.2], [1.4, .25, .7]), col] as [THREE.BufferGeometry, string]),
          ...[-1, 1].map(w => [new THREE.SphereGeometry(.006, 5, 4).translate(.1, .06, w * .028), W.ink] as [THREE.BufferGeometry, string])]), vc(.7));
        const holder = at(group(d), s * .1, .19, 0); holder.rotation.y = s > 0 ? Math.PI : 0; g.add(holder);
        spinners.push({ obj: d, axis: 'z', speed: 1.6 + s * .2, amp: .08 });
      }
      g.userData.spinners = spinners; return g;
    } }),
};
export default toys;

const T = (type: string, x: number, z: number, ry = 0, props: ToyProps = {}): Toy =>
  ({ id: uid('t'), type, x, z, y: 0, ry, s: 1, props: { ...toys[type]!.props, ...props } });
/** Mirrored pairs on the stage around the book (|x| > 1.9 or |z| > .95), aisle front (|x| < .7, z > .95) kept clear. */
export function defaultToys(): Toy[] {
  return [
    T('neon', 0, -1.75),
    T('cloud', -1.6, -2.15, .1), T('cloud', 1.6, -2.15, -.1, { c1: W.ivory, c2: W.blush }),
    T('spiral', -2.6, -2.2, .4, { steps: 16, height: 1.8 }), T('spiral', 2.6, -2.2, -.4 + Math.PI, { steps: 16, height: 1.8 }),
    T('spiral', -3.6, -1.85, .9, { steps: 12, height: 1.2 }), T('spiral', 3.6, -1.85, -.9 + Math.PI, { steps: 12, height: 1.2 }),
    T('piano', -3.35, -.45, .75), T('doves', 3.3, -.5, -.4),
    T('tower', -2.55, .55), T('cake', 2.55, .55, -.3),
    T('hydrangea', -2.05, -1.2), T('hydrangea', 2.05, -1.2, 0, { color: '#F2C4CE' }),
    T('hydrangea', -3.65, 1.0), T('hydrangea', 3.65, 1.0, 0, { color: '#F2C4CE' }),
    T('bouquet', -1.45, 1.2, .3), T('bouquet', 1.45, 1.2, -.3, { c1: W.ivory, c2: W.blush }),
    T('ringBox', 2.45, 1.15, -.5), T('candle', -2.45, 1.15, 0, { height: .25 }),
    T('candle', -.9, 1.15, 0, { height: .3 }), T('candle', .9, 1.15, 0, { height: .3 }),
    T('candle', -3.85, -2.35, 0, { height: .5 }), T('candle', 3.85, -2.35, 0, { height: .5 }),
  ];
}
/** A random spot on the stage (STAGE in environment.ts), never on the book, never on the aisle front. */
export function randomSpot(): [number, number] {
  for (;;) { const x = (Math.random() * 2 - 1) * 3.8, z = -2.3 + Math.random() * 3.45; if (Math.abs(x) > 2.1 || z < -1.2) return [x, z]; }
}
