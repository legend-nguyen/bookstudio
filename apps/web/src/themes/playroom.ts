// THEME "Phòng chơi vui nhộn" — honey-pine floor, afternoon sun through a window, wooden toys.
// Line-by-line port of legacy/src/themes/playroom.js (same numbers, same drawing order).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { seeded, uid } from '@bs/shared';
import type { Doc, QualityLevel, Toy, ToyProps } from '@bs/shared';
import { mkCanvas, rrect, type Ctx2D } from '../core/canvas';
import { disposeTree } from '../core/dispose';
import { newPage, newElement, type ElementKind, type ElementOverrides } from '../core/templates';
import { music } from './playroomMusic';
import type { ArtDef, BackgroundDef, Environment, Palette, Spinner, StickerDef, Theme, ToyDef, ToyField } from './types';

const P: Palette = {
  wood: '#6E3F18', blue: '#2B7CDC', red: '#E2452C', yellow: '#F6BD22', cream: '#FFF5E0', green: '#3aa65a', purple: '#7b4bc4',
  ink: '#2a1606', inkSoft: '#5b3a22', dots: ['#E2452C', '#2B7CDC', '#F6BD22', '#3aa65a'],
};
const SWATCHES = [P.red, P.blue, P.yellow, P.green, P.purple, P.cream, '#ffffff', P.wood, P.ink, '#ff8fb1', '#29b6a8', '#ff9a3c'];

const tex = (cv: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const paint = (color: THREE.ColorRepresentation, gloss = .45) => new THREE.MeshPhysicalMaterial({ color, roughness: gloss, clearcoat: .5, clearcoatRoughness: .3 });

/* ======================= 3D ENVIRONMENT ======================= */
function buildEnvironment(scene: THREE.Scene, _r: THREE.WebGLRenderer, ql: QualityLevel): Environment {
  const rnd = seeded(11), rr = (a: number, b: number) => a + (b - a) * rnd();
  const added: THREE.Object3D[] = [];
  const add = (...o: THREE.Object3D[]) => { scene.add(...o); added.push(...o); };
  scene.background = new THREE.Color('#5a3213'); scene.fog = new THREE.Fog('#5a3213', 11, 24);

  // floor: honey pine planks painted in code
  const FLOOR = 18, FPX = 2048, S = FPX / FLOOR;
  const [fc, fx] = mkCanvas(ql.tex, ql.tex); fx.scale(ql.tex / FPX, ql.tex / FPX); // drawn in FPX units at the tier's texture size
  const pw = 0.62 * S;
  for (let col = 0; col * pw < FPX; col++) {
    const x0 = col * pw; let y = -rr(0, 4) * S;
    while (y < FPX) {
      const len = rr(2.5, 6) * S;
      fx.fillStyle = `hsl(${rr(29, 36)},${rr(55, 68)}%,${rr(46, 57)}%)`; fx.fillRect(x0, y, pw, len);
      const g = fx.createLinearGradient(x0, 0, x0 + pw, 0);
      g.addColorStop(0, 'rgba(90,40,10,.16)'); g.addColorStop(.5, 'rgba(255,220,160,.07)'); g.addColorStop(1, 'rgba(90,40,10,.18)');
      fx.fillStyle = g; fx.fillRect(x0, y, pw, len);
      fx.save(); fx.beginPath(); fx.rect(x0, y, pw, len); fx.clip();
      for (let k = 0; k < 26; k++) {
        const gx = x0 + rr(0, pw), amp = rr(1, 6), f = rr(.004, .012), ph = rr(0, 6);
        fx.strokeStyle = `rgba(${rnd() < .5 ? '110,55,15' : '160,85,30'},${rr(.07, .22)})`; fx.lineWidth = rr(.6, 2.2);
        fx.beginPath(); for (let yy = y; yy <= y + len; yy += 8) fx.lineTo(gx + Math.sin(yy * f + ph) * amp, yy); fx.stroke();
      }
      if (rnd() < .35) {
        const kx = x0 + rr(.25, .75) * pw, ky = y + rr(.1, .9) * len, rx = rr(4, 8), ry = rx * rr(1.4, 2.2);
        const kg = fx.createRadialGradient(kx, ky, 0, kx, ky, ry * 2);
        kg.addColorStop(0, 'rgba(60,25,5,.9)'); kg.addColorStop(.4, 'rgba(100,45,12,.45)'); kg.addColorStop(1, 'rgba(100,45,12,0)');
        fx.fillStyle = kg; fx.beginPath(); fx.ellipse(kx, ky, rx * 2, ry * 2, 0, 0, 7); fx.fill();
      }
      fx.restore();
      fx.fillStyle = 'rgba(55,25,8,.8)'; fx.fillRect(x0, y, pw, 2.5);
      y += len;
    }
    fx.fillStyle = 'rgba(50,22,6,.85)'; fx.fillRect(x0 - 1.5, 0, 3, FPX);
  }
  const toPx = (x: number, z: number) => [(x + FLOOR / 2) * S, (z + FLOOR / 2) * S] as const;
  const scribble = (x: number, z: number, color: string, kind: 'spiral' | 'zig' | 'wave' | 'loop') => {
    const [px, pz] = toPx(x, z);
    for (let pass = 0; pass < 3; pass++) {
      fx.strokeStyle = color; fx.globalAlpha = .55; fx.lineWidth = rr(3, 5); fx.lineCap = fx.lineJoin = 'round'; fx.beginPath();
      const j = () => rr(-1.4, 1.4);
      if (kind === 'spiral') for (let a = 0; a < 18; a += .15) fx.lineTo(px + Math.cos(a) * a * 2.2 + j(), pz + Math.sin(a) * a * 2.2 + j());
      if (kind === 'zig') for (let i = 0; i < 12; i++) fx.lineTo(px + i * 9 + j(), pz + (i % 2 ? -14 : 14) + j());
      if (kind === 'wave') for (let i = 0; i < 70; i++) fx.lineTo(px + i * 2.4 + j(), pz + Math.sin(i * .25) * 12 + j());
      if (kind === 'loop') for (let a = 0; a < 20; a += .12) fx.lineTo(px + a * 5 + Math.cos(a * 1.6) * 14 + j(), pz + Math.sin(a * 1.6) * 14 + j());
      fx.stroke();
    }
    fx.globalAlpha = 1;
  };
  scribble(-3.05, 1.15, P.yellow, 'spiral'); scribble(-2.25, 1.75, P.red, 'zig'); scribble(-3.35, 1.85, P.blue, 'wave'); scribble(-2.0, 0.95, P.green, 'loop');
  const floorMat = new THREE.MeshStandardMaterial({ map: tex(fc), roughness: .62 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR, FLOOR).rotateX(-Math.PI / 2), floorMat);
  floor.receiveShadow = true; add(floor);

  // sun through a window: invisible wall with pane holes casts the window pattern
  add(new THREE.HemisphereLight('#ffe6c2', '#6b3a17', 1.05));
  const sunDir = new THREE.Vector3();
  const sun = new THREE.DirectionalLight('#ffd08e', 2.7);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 45 });
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.015;
  add(sun, sun.target);
  const wall = new THREE.Shape();
  wall.moveTo(-40, -40); wall.lineTo(40, -40); wall.lineTo(40, 40); wall.lineTo(-40, 40); wall.lineTo(-40, -40);
  { const cols = 3, rows = 2, w = 1.35, h = 1.75, bar = .13, tw = cols * w + (cols + 1) * bar, th = rows * h + (rows + 1) * bar;
    for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) {
      const x = -tw / 2 + bar + c * (w + bar), y = -th / 2 + bar + r * (h + bar);
      const hole = new THREE.Path(); hole.moveTo(x, y); hole.lineTo(x, y + h); hole.lineTo(x + w, y + h); hole.lineTo(x + w, y); hole.lineTo(x, y); wall.holes.push(hole);
    } }
  const occ = new THREE.Mesh(new THREE.ShapeGeometry(wall), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }));
  occ.castShadow = true; add(occ);

  // dust motes in the beam
  const MOTES = 260, motePos = new Float32Array(MOTES * 3), moteBase: THREE.Vector3[] = [];
  const moteGeo = new THREE.BufferGeometry(), moteAttr = new THREE.BufferAttribute(motePos, 3); moteGeo.setAttribute('position', moteAttr);
  const motes = new THREE.Points(moteGeo, new THREE.PointsMaterial({ color: '#fff0c4', size: .014, transparent: true, opacity: .6, blending: THREE.AdditiveBlending, depthWrite: false }));
  add(motes);
  const mrnd = seeded(5);

  function setSun(az = 240, el = 44, intensity = 1) {
    const a = az * Math.PI / 180, e = el * Math.PI / 180;
    sunDir.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)).normalize();
    sun.position.copy(sunDir).multiplyScalar(22); sun.intensity = 2.7 * intensity;
    occ.position.copy(sunDir).multiplyScalar(8).add(new THREE.Vector3(.9, 0, .2));
    occ.lookAt(occ.position.clone().sub(sunDir)); occ.rotateZ(.08);
    moteBase.length = 0;
    for (let i = 0; i < MOTES; i++) moteBase.push(new THREE.Vector3(-1.5 + mrnd() * 4.5, 0, -2 + mrnd() * 3.5).addScaledVector(sunDir, .2 + mrnd() * 3.3));
  }
  setSun();
  return {
    floor, setSun,
    update(_dt, elapsed, paused, motesOn) {
      motes.visible = motesOn; if (paused || !motesOn) return;
      for (let i = 0; i < MOTES; i++) { const b = moteBase[i]!; motePos[i * 3] = b.x + Math.sin(elapsed * .25 + i) * .06; motePos[i * 3 + 1] = b.y + Math.sin(elapsed * .2 + i * 1.7) * .05; motePos[i * 3 + 2] = b.z + Math.cos(elapsed * .22 + i * .7) * .06; }
      moteAttr.needsUpdate = true;
    },
    dispose() { added.forEach(o => { scene.remove(o); disposeTree(o); }); },
  };
}

/* ======================= 3D TOYS ======================= */
// Each toy: { label, icon, props (defaults), fields [[key,label,type]], build(props) -> THREE.Group }
// build() may set group.userData.spinners = [{obj, axis, speed}] for continuous motion.
const C = <K extends string>(k: K, l: string): ToyField<K> => [k, l, 'color'];
// field keys must name real props (checked here; ToyDef itself stays covariant in its props)
const toy = <Pr extends ToyProps>(d: ToyDef<Pr> & { fields: ToyField<keyof Pr & string>[] }): ToyDef<Pr> => d;
const toys: Record<string, ToyDef> = {
  block: toy({ label: 'Khối chữ cái', icon: '🔤', props: { letters: 'ABCDEF', c1: P.red, c2: P.blue, c3: P.yellow, c4: P.green }, fields: [['letters', 'Chữ (tối đa 6)', 'text'], C('c1', 'Màu 1'), C('c2', 'Màu 2'), C('c3', 'Màu 3'), C('c4', 'Màu 4')],
    build(p) {
      const cols = [p.c1, p.c2, p.c3, p.c4], chars = (p.letters || 'A').padEnd(6, (p.letters || 'A')[0]).slice(0, 6).split('');
      const mats = chars.map((ch, i) => {
        const [cv, c] = mkCanvas(256, 256); c.fillStyle = '#f2d7a0'; c.fillRect(0, 0, 256, 256); c.fillStyle = cols[i % 4]!; rrect(c, 20, 20, 216, 216, 22); c.fill();
        c.fillStyle = cols[i % 4] === P.yellow ? P.ink : P.cream; c.font = '800 170px "Inter Tight"'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, 128, 140);
        return new THREE.MeshStandardMaterial({ map: tex(cv), roughness: .6 });
      });
      const m = new THREE.Mesh(new THREE.BoxGeometry(.34, .34, .34), mats); m.position.y = .17; const g = new THREE.Group(); g.add(m); return g;
    } }),
  crayon: toy({ label: 'Bút sáp', icon: '🖍', props: { color: P.red }, fields: [C('color', 'Màu sáp')],
    build(p) {
      const g = new THREE.Group(), [cv, c] = mkCanvas(256, 64);
      c.fillStyle = p.color; c.fillRect(0, 0, 256, 64); c.fillStyle = 'rgba(0,0,0,.65)'; c.fillRect(18, 0, 6, 64); c.fillRect(232, 0, 6, 64);
      c.fillStyle = 'rgba(255,255,255,.75)'; c.font = '700 22px "Inter Tight"'; c.fillText('WAX', 104, 40);
      const wax = new THREE.MeshStandardMaterial({ color: p.color, roughness: .55 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(.032, .032, .42, 20), wax);
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(.034, .034, .3, 20, 1, true), new THREE.MeshStandardMaterial({ map: tex(cv), roughness: .8 }));
      const tip = new THREE.Mesh(new THREE.ConeGeometry(.032, .07, 20), wax); tip.position.y = .245;
      g.add(body, wrap, tip); g.rotation.z = Math.PI / 2; g.position.y = .033; const o = new THREE.Group(); o.add(g); return o;
    } }),
  marble: toy({ label: 'Bi ve', icon: '🔮', props: { color: P.blue }, fields: [C('color', 'Màu lõi')],
    build(p) {
      const g = new THREE.Group();
      const glass = new THREE.Mesh(new THREE.SphereGeometry(.05, 32, 16), new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: .03, transparent: true, opacity: .35, clearcoat: 1, depthWrite: false }));
      const core = new THREE.Mesh(new THREE.SphereGeometry(.05, 24, 12), new THREE.MeshStandardMaterial({ color: p.color, roughness: .3 }));
      core.scale.set(.25, .8, .55); core.rotation.set(1.2, .4, 2.1);
      g.add(core, glass); g.position.y = .05; const o = new THREE.Group(); o.add(g); return o;
    } }),
  plane: toy({ label: 'Máy bay giấy', icon: '✈', props: { paper: '#fbf7ef', stripe: P.red }, fields: [C('paper', 'Màu giấy'), C('stripe', 'Sọc')],
    build(p) {
      const v = [.45, .02, 0, -.35, .06, -.32, -.35, .02, 0, -.35, .06, .32, -.3, -.08, 0];
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); geo.setIndex([0, 1, 2, 0, 2, 3, 0, 4, 2]); geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: p.paper, side: THREE.DoubleSide, flatShading: true, roughness: .9 })); m.position.y = .09;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(.04, .003, .5), new THREE.MeshStandardMaterial({ color: p.stripe })); stripe.position.set(-.27, .14, 0);
      const o = new THREE.Group(); o.add(m, stripe); return o;
    } }),
  ball: toy({ label: 'Bóng chấm bi', icon: '⚽', props: { color: P.red, dots: P.cream }, fields: [C('color', 'Màu bóng'), C('dots', 'Chấm bi')],
    build(p) {
      const [cv, c] = mkCanvas(1024, 512); c.fillStyle = p.color; c.fillRect(0, 0, 1024, 512); c.fillStyle = p.dots;
      for (let row = 1; row < 6; row++) { const lat = (row / 6 - .5) * Math.PI, y = row / 6 * 512, n = Math.max(2, Math.round(8 * Math.cos(lat)));
        for (let k = 0; k < n; k++) { const x = (k + (row % 2) * .5) / n * 1024; c.beginPath(); c.ellipse(x, y, 34 / Math.max(.3, Math.cos(lat)), 34, 0, 0, 7); c.fill(); } }
      const m = new THREE.Mesh(new THREE.SphereGeometry(.3, 64, 32), new THREE.MeshPhysicalMaterial({ map: tex(cv), roughness: .35, clearcoat: .7 }));
      m.position.y = .3; m.rotation.set(.5, .3, .2); const o = new THREE.Group(); o.add(m); return o;
    } }),
  arch: toy({ label: 'Cổng gỗ', icon: '⛩', props: { left: P.blue, right: P.yellow, top: P.red }, fields: [C('left', 'Cột trái'), C('right', 'Cột phải'), C('top', 'Thanh ngang')],
    build(p) {
      const g = new THREE.Group();
      const a = new THREE.Mesh(new THREE.BoxGeometry(.24, .36, .28), paint(p.left)); a.position.set(-.26, .18, 0);
      const b = new THREE.Mesh(new THREE.CylinderGeometry(.12, .12, .36, 32), paint(p.right)); b.position.set(.26, .18, 0);
      const top = new THREE.Mesh(new THREE.BoxGeometry(.8, .2, .3), paint(p.top)); top.position.y = .46;
      g.add(a, b, top); return g;
    } }),
  prism: toy({ label: 'Khối tam giác', icon: '🔺', props: { color: P.green }, fields: [C('color', 'Màu')],
    build(p) {
      const tri = new THREE.Shape(); tri.moveTo(-.2, 0); tri.lineTo(.2, 0); tri.lineTo(0, .3); tri.lineTo(-.2, 0);
      const geo = new THREE.ExtrudeGeometry(tri, { depth: .28, bevelEnabled: false }); geo.translate(0, 0, -.14);
      const o = new THREE.Group(); o.add(new THREE.Mesh(geo, paint(p.color))); return o;
    } }),
  snail: toy({ label: 'Ốc sên kéo dây', icon: '🐌', props: { body: P.green, shell: P.blue, swirl: P.yellow, wheels: P.red }, fields: [C('body', 'Thân'), C('shell', 'Vỏ'), C('swirl', 'Xoắn'), C('wheels', 'Bánh xe')],
    build(p) {
      const g = new THREE.Group(), green = paint(p.body, .4);
      const body = new THREE.Mesh(new THREE.CapsuleGeometry(.08, .42, 8, 16), green); body.rotation.z = Math.PI / 2; body.position.y = .13;
      const head = new THREE.Mesh(new THREE.SphereGeometry(.1, 24, 16), green); head.position.set(.3, .2, 0);
      [-.04, .04].forEach(z => { const st = new THREE.Mesh(new THREE.CylinderGeometry(.012, .012, .12), green); st.position.set(.32, .32, z); st.rotation.x = z * 4;
        const eye = new THREE.Mesh(new THREE.SphereGeometry(.026, 16, 8), paint('#1d1209', .2)); eye.position.set(.32, .38, z * 1.6); g.add(st, eye); });
      const [cv, c] = mkCanvas(512, 512); c.fillStyle = p.shell; c.fillRect(0, 0, 512, 512); c.strokeStyle = p.swirl; c.lineWidth = 26; c.lineCap = 'round';
      c.beginPath(); for (let a = 0; a < 17; a += .1) c.lineTo(256 + Math.cos(a) * a * 13, 256 + Math.sin(a) * a * 13); c.stroke();
      c.strokeStyle = p.wheels; c.lineWidth = 22; c.beginPath(); c.arc(256, 256, 240, 0, 7); c.stroke();
      const sm = new THREE.MeshPhysicalMaterial({ map: tex(cv), roughness: .4, clearcoat: .6 });
      const shell = new THREE.Mesh(new THREE.CylinderGeometry(.2, .2, .14, 48), [paint(p.shell), sm, sm]); shell.rotation.x = Math.PI / 2; shell.position.set(-.04, .32, 0);
      ([[-.2, .1], [.2, .1], [-.2, -.1], [.2, -.1]] as const).forEach(([x, z]) => { const w = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .035, 24), paint(p.wheels)); w.rotation.x = Math.PI / 2; w.position.set(x, .06, z); g.add(w); });
      const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(.38, .14, 0), new THREE.Vector3(.7, .01, .05), new THREE.Vector3(1.1, .01, .3), new THREE.Vector3(1.4, .02, .1)]);
      const str = new THREE.Mesh(new THREE.TubeGeometry(curve, 64, .005, 6), new THREE.MeshStandardMaterial({ color: '#f5ead2' }));
      const bead = new THREE.Mesh(new THREE.SphereGeometry(.04, 16, 12), paint('#c98a4b')); bead.position.set(1.42, .04, .1);
      g.add(body, head, shell, str, bead); return g;
    } }),
  pinwheel: toy({ label: 'Chong chóng', icon: '🎐', props: { c1: P.red, c2: P.yellow, c3: P.cream, c4: P.blue, speed: 1.6 }, fields: [C('c1', 'Cánh 1'), C('c2', 'Cánh 2'), C('c3', 'Cánh 3'), C('c4', 'Cánh 4'), ['speed', 'Tốc độ quay', 'range', 0, 6, .1]],
    build(p) {
      const g = new THREE.Group();
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(.018, .018, .8, 12), paint(P.wood, .6)); stick.position.y = .4; g.add(stick);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(.12, .14, .05, 32), paint(P.wood, .6)); base.position.y = .025; g.add(base);
      const head = new THREE.Group(); head.position.set(0, .8, .03); head.rotation.x = -.35; g.add(head);
      [p.c1, p.c2, p.c3, p.c4].forEach((col, k) => {
        const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(0, .3); s.lineTo(.22, .1); s.lineTo(0, 0);
        const m = new THREE.Mesh(new THREE.ShapeGeometry(s), new THREE.MeshStandardMaterial({ color: col, side: THREE.DoubleSide, roughness: .7 }));
        m.rotation.z = k * Math.PI / 2; head.add(m);
      });
      const pin = new THREE.Mesh(new THREE.SphereGeometry(.03, 12, 8), paint(P.yellow)); pin.position.z = .01; head.add(pin);
      // `??` kept from legacy: props come from user JSON and may lack speed
      const spinners: Spinner[] = [{ obj: head, axis: 'z', speed: -((p.speed as number | undefined) ?? 1.6) }];
      g.userData.spinners = spinners;
      return g;
    } }),
  star: toy({ label: 'Ngôi sao', icon: '⭐', props: { color: P.yellow }, fields: [C('color', 'Màu')],
    build(p) {
      const s = new THREE.Shape();
      for (let i = 0; i <= 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? .09 : .22; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
      const geo = new THREE.ExtrudeGeometry(s, { depth: .05, bevelEnabled: true, bevelSize: .015, bevelThickness: .015, bevelSegments: 3 });
      const m = new THREE.Mesh(geo, paint(p.color, .3)); m.rotation.x = -Math.PI / 2; m.position.y = .015;
      const o = new THREE.Group(); o.add(m); return o;
    } }),
  duck: toy({ label: 'Vịt cao su', icon: '🦆', props: { color: P.yellow, beak: '#ff8a1e' }, fields: [C('color', 'Thân'), C('beak', 'Mỏ')],
    build(p) {
      const g = new THREE.Group(), y = paint(p.color, .25);
      const body = new THREE.Mesh(new THREE.SphereGeometry(.16, 32, 20), y); body.scale.set(1.3, .8, 1); body.position.y = .13;
      const tail = new THREE.Mesh(new THREE.ConeGeometry(.06, .12, 16), y); tail.rotation.z = Math.PI / 2 + .7; tail.position.set(-.21, .2, 0);
      const head = new THREE.Mesh(new THREE.SphereGeometry(.1, 32, 20), y); head.position.set(.12, .32, 0);
      const beak = new THREE.Mesh(new THREE.SphereGeometry(.05, 16, 10), paint(p.beak, .3)); beak.scale.set(1.3, .45, 1); beak.position.set(.22, .3, 0);
      g.add(body, tail, head, beak);
      [-.05, .05].forEach(z => { const e = new THREE.Mesh(new THREE.SphereGeometry(.016, 12, 8), paint('#1d1209', .2)); e.position.set(.19, .36, z); g.add(e); });
      return g;
    } }),
  phone: toy({ label: 'Điện thoại đồ chơi', icon: '☎️', props: { body: P.red, handset: P.blue, dial: P.cream, wheels: P.yellow }, fields: [C('body', 'Thân máy'), C('handset', 'Ống nghe'), C('dial', 'Mặt quay số'), C('wheels', 'Bánh xe')],
    build(p) {
      const g = new THREE.Group(), hm = paint(p.handset, .3), wm = paint(p.wheels, .4);
      const body = new THREE.Mesh(new RoundedBoxGeometry(.44, .28, .34, 4, .07), paint(p.body, .35)); body.position.y = .19;
      // rotary dial on the front face (local y → +z), rocking back and forth as if a finger dials
      const dial = new THREE.Group(); dial.position.set(0, .19, .18); dial.rotation.x = Math.PI / 2;
      dial.add(new THREE.Mesh(new THREE.CylinderGeometry(.095, .095, .02, 40), paint(p.dial, .3)));
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .03, 24), paint(p.body, .35)); dial.add(cap);
      const holeGeo = new THREE.CylinderGeometry(.014, .014, .024, 16), dots = [P.red, P.blue, P.yellow, P.green, P.purple];
      for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 1.6, h = new THREE.Mesh(holeGeo, paint(dots[k % 5]!, .3)); h.position.set(Math.cos(a) * .065, .002, Math.sin(a) * .065); dial.add(h); }
      // handset on two prongs; cups point down like an old receiver
      const top = .33, prong = new THREE.BoxGeometry(.04, .03, .07);
      [-.12, .12].forEach(x => { const m = new THREE.Mesh(prong, paint(p.body, .35)); m.position.set(x, top + .01, 0); g.add(m); });
      const grip = new THREE.Mesh(new THREE.CapsuleGeometry(.032, .28, 6, 16), hm); grip.rotation.z = Math.PI / 2; grip.position.y = top + .06;
      [-.17, .17].forEach(x => { const c = new THREE.Mesh(new THREE.CylinderGeometry(.055, .045, .05, 24), hm); c.position.set(x, top + .04, 0); g.add(c); });
      ([[-.15, .17], [.15, .17], [-.15, -.17], [.15, -.17]] as const).forEach(([x, z]) => { const w = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .03, 24), wm); w.rotation.x = Math.PI / 2; w.position.set(x, .055, z); g.add(w); });
      // coiled cord: a helix wrapped round a curve from the handset to the body's side
      const path = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-.2, top + .04, 0), new THREE.Vector3(-.38, top + .02, .06), new THREE.Vector3(-.225, .2, 0));
      const pts = Array.from({ length: 121 }, (_, i) => { const t = i / 120, q = path.getPoint(t), a = t * 44; return q.add(new THREE.Vector3(0, Math.cos(a) * .014, Math.sin(a) * .014)); });
      const cord = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 240, .005, 6), hm);
      g.add(body, dial, grip, cord);
      const spinners: Spinner[] = [{ obj: dial, axis: 'y', speed: 1.3, amp: .9 }];
      g.userData.spinners = spinners;
      return g;
    } }),
  smartphone: toy({ label: 'Điện thoại thông minh', icon: '📱', props: { frame: P.blue, screen: '#1f4fb8' }, fields: [C('frame', 'Viền máy'), C('screen', 'Nền màn hình')],
    build(p) {
      // kids' play phone lying face up: rounded slab + a glowing screen of app icons (emoji glyphs, no labels)
      const W = .42, L = .82, R = .07, w = W / 2, l = L / 2, sh = new THREE.Shape();
      sh.moveTo(-w + R, -l); sh.lineTo(w - R, -l); sh.quadraticCurveTo(w, -l, w, -l + R); sh.lineTo(w, l - R); sh.quadraticCurveTo(w, l, w - R, l);
      sh.lineTo(-w + R, l); sh.quadraticCurveTo(-w, l, -w, l - R); sh.lineTo(-w, -l + R); sh.quadraticCurveTo(-w, -l, -w + R, -l);
      const body = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: .02, bevelEnabled: true, bevelSize: .01, bevelThickness: .01, bevelSegments: 3 }).rotateX(-Math.PI / 2), paint(p.frame, .35)); body.position.y = .01;
      const [cv, c] = mkCanvas(512, 1024), bg = c.createLinearGradient(0, 0, 0, 1024);
      bg.addColorStop(0, p.screen); bg.addColorStop(1, '#6fb6ff');
      c.fillStyle = p.frame; c.fillRect(0, 0, 512, 1024); c.fillStyle = bg; rrect(c, 0, 0, 512, 1024, 52); c.fill();
      // status bar: signal, wifi, notch with camera, battery
      c.fillStyle = '#fff'; [0, 1, 2, 3].forEach(i => c.fillRect(40 + i * 12, 46 - i * 6, 8, 10 + i * 6));
      c.strokeStyle = '#fff'; c.lineWidth = 5; [10, 19, 28].forEach(r => { c.beginPath(); c.arc(120, 58, r, -Math.PI * .75, -Math.PI * .25); c.stroke(); });
      c.fillStyle = '#111'; rrect(c, 181, 30, 150, 34, 17); c.fill(); c.fillStyle = '#3a4a6a'; c.beginPath(); c.arc(310, 47, 8, 0, 7); c.fill();
      c.strokeStyle = '#fff'; c.lineWidth = 3; rrect(c, 410, 34, 54, 26, 5); c.stroke(); c.fillStyle = '#7dff8a'; c.fillRect(415, 39, 44, 16); c.fillStyle = '#fff'; c.fillRect(466, 41, 5, 12);
      const apps = '🎵📅📚🎓🌙📖🔤🅰➕➖🎹📱✖➗🎨🔔😄😊📆🐾👷💬🥁🚗🌈🍉👪💡⏮⏯⏭🔦📷🔉🔊🔒'.match(/\p{Extended_Pictographic}\uFE0F?|./gu)!;
      const tiles = [P.red, '#ff8fb1', P.yellow, '#ff9a3c', P.green, '#29b6a8', '#5aa8ff', P.purple, '#ffffff'];
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '50px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
      apps.slice(0, 36).forEach((a, i) => {
        const x = 64 + (i % 4) * 128, y = 140 + Math.floor(i / 4) * 98, g = c.createLinearGradient(0, y - 40, 0, y + 40);
        g.addColorStop(0, '#ffffffaa'); g.addColorStop(.35, tiles[(i * 5) % tiles.length]!); g.addColorStop(1, tiles[(i * 5) % tiles.length]!);
        c.fillStyle = 'rgba(0,0,0,.25)'; rrect(c, x - 40, y - 36, 80, 80, 20); c.fill(); c.fillStyle = g; rrect(c, x - 40, y - 40, 80, 80, 20); c.fill();
        c.fillText(a, x, y + 3);
      });
      const map = tex(cv), screen = new THREE.Mesh(new THREE.PlaneGeometry(W - .03, (W - .03) * 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, emissive: '#ffffff', emissiveMap: map, emissiveIntensity: .35, roughness: .25 }));
      screen.position.y = .0405;
      const g = new THREE.Group(); g.add(body, screen); return g;
    } }),
};
const T = (type: string, x: number, z: number, ry = 0, extra: { y?: number; props?: ToyProps } = {}): Toy =>
  ({ id: uid('t'), type, x, z, y: 0, ry, s: 1, ...extra, props: { ...toys[type]!.props, ...(extra.props || {}) } });
function defaultToys(): Toy[] {
  const five = [P.red, P.blue, P.yellow, P.green, P.purple];
  return [
    T('block', -2.95, -0.1, .4), T('block', -2.5, .32, -.3, { props: { letters: '123456' } }), T('block', -2.9, .05, .9, { y: .34, props: { letters: 'XYZPQR' } }),
    ...([[-2.3, 1.25, .5], [-2.05, 1.45, 2.1], [-2.7, 1.55, -.6], [-1.85, 1.1, 1.2], [-2.55, 1.0, 2.8]] as const).map(([x, z, r], i) => T('crayon', x, z, r, { props: { color: five[i]! } })),
    ...([[-1.2, 1.15], [-.55, 1.32], [.25, 1.2], [.9, 1.42], [1.55, 1.18], [2.05, .6]] as const).map(([x, z], i) => T('marble', x, z, 0, { props: { color: five[i % 5]! } })),
    T('plane', 1.75, -1.15, .7), T('ball', 2.95, -.15), T('arch', 2.75, -1.55, -.35), T('prism', 3.55, -1.05, .6),
    T('snail', 2.7, 1.05, Math.PI - .25), T('pinwheel', -3.3, -1.3, .3), T('duck', 3.7, .55, -2.4),
    T('phone', 1.45, -1.9, -.3), T('smartphone', 2.2, -.45, -.35),
  ];
}
const randomSpot = (): [number, number] => { const a = Math.random() * Math.PI * 2, r = 2.2 + Math.random() * 1.4; return [Math.cos(a) * r * 1.3, Math.sin(a) * r * .7]; };

/* ======================= 2D PAGE ASSETS ======================= */
type N3 = [number, number, number];
const R = seeded(23);
const stars = Array.from({ length: 90 }, (): N3 => [R(), R(), .5 + R() * 1.3]);
const bubbles = Array.from({ length: 26 }, (): N3 => [R(), R(), 3 + R() * 7]);
const blades = Array.from({ length: 170 }, (): [number, number, number, number] => [R(), 40 + R() * 110, R() * .8 - .4, R() * 6]);
const CLOUD: readonly N3[] = [[0, 0, 34], [32, -12, 42], [70, 0, 32], [36, 10, 36]];
const cloud = (c: Ctx2D, x: number, y: number, s: number, col = '#fff') => { c.fillStyle = col; CLOUD.forEach(([dx, dy, r]) => { c.beginPath(); c.arc(x + dx * s, y + dy * s, r * s, 0, 7); c.fill(); }); };

const backgrounds: Record<string, BackgroundDef> = {
  paper: { label: 'Giấy kem', draw(c, w, h) { c.fillStyle = P.cream; c.fillRect(0, 0, w, h); const r = seeded(3); c.fillStyle = 'rgba(110,63,24,.05)'; for (let i = 0; i < 600; i++) c.fillRect(r() * w, r() * h, 2, 2); } },
  notebook: { label: 'Vở ô li', draw(c, w, h) {
    c.fillStyle = '#fffaf0'; c.fillRect(0, 0, w, h); c.strokeStyle = 'rgba(43,124,220,.22)'; c.lineWidth = 2;
    for (let y = 60; y < h; y += 34) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    c.strokeStyle = 'rgba(226,69,44,.45)'; c.beginPath(); c.moveTo(60, 0); c.lineTo(60, h); c.stroke();
    c.fillStyle = 'rgba(110,63,24,.12)'; for (let y = 90; y < h; y += 150) { c.beginPath(); c.arc(28, y, 10, 0, 7); c.fill(); } } },
  'sunny-hills': { label: 'Đồi nắng', draw(c, w, h) {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, P.blue); g.addColorStop(1, '#8fc8ff'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.save(); c.translate(w * .74, h * .26); c.strokeStyle = P.yellow; c.lineWidth = 10; c.lineCap = 'round';
    for (let k = 0; k < 14; k++) { c.rotate(Math.PI / 7); c.beginPath(); c.moveTo(95, 0); c.lineTo(135 + (k % 2) * 18, 0); c.stroke(); }
    c.fillStyle = P.yellow; c.beginPath(); c.arc(0, 0, 80, 0, 7); c.fill(); c.restore();
    cloud(c, w * .16, h * .23, 1); cloud(c, w * .42, h * .17, 1);
    c.fillStyle = '#5fbf63'; c.beginPath(); c.moveTo(0, h * .66); c.quadraticCurveTo(w * .3, h * .52, w * .6, h * .67); c.quadraticCurveTo(w * .82, h * .75, w, h * .62); c.lineTo(w, h); c.lineTo(0, h); c.fill();
    c.fillStyle = '#3e9d47'; c.beginPath(); c.moveTo(0, h * .81); c.quadraticCurveTo(w * .41, h * .67, w, h * .84); c.lineTo(w, h); c.lineTo(0, h); c.fill(); } },
  sky: { label: 'Bầu trời', draw(c, w, h) {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#3d8ee6'); g.addColorStop(1, '#b8e0ff'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    cloud(c, w * .08, h * .82, 1.3, 'rgba(255,255,255,.9)'); cloud(c, w * .55, h * .9, 1.6, 'rgba(255,255,255,.85)'); cloud(c, w * .4, h * .12, .7, 'rgba(255,255,255,.6)'); } },
  night: { label: 'Đêm sao', draw(c, w, h, t) {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0b1438'); g.addColorStop(1, '#2a3f8f'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    stars.forEach(([x, y, s], i) => { c.globalAlpha = .5 + .5 * Math.abs(Math.sin(t * 1.2 + i)); c.fillStyle = '#fff'; c.fillRect(x * w, y * h, s * 1.4, s * 1.4); }); c.globalAlpha = 1;
    c.fillStyle = '#fff3c4'; c.beginPath(); c.arc(w * .82, h * .22, 54, 0, 7); c.fill(); c.fillStyle = '#0f1a45'; c.beginPath(); c.arc(w * .82 + 24, h * .22 - 12, 50, 0, 7); c.fill(); } },
  meadow: { label: 'Đồng cỏ', draw(c, w, h) {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#bfe0f4'); g.addColorStop(.7, '#fdf0d6'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#8cc48a'; c.beginPath(); c.moveTo(0, h * .72); c.quadraticCurveTo(w * .35, h * .55, w * .7, h * .68); c.quadraticCurveTo(w * .9, h * .72, w, h * .62); c.lineTo(w, h); c.lineTo(0, h); c.fill();
    const r = seeded(9); for (let i = 0; i < 40; i++) { const x = r() * w, y = h * .78 + r() * h * .2; c.fillStyle = [P.red, P.yellow, '#fff', P.purple][i % 4]!; c.beginPath(); c.arc(x, y, 4 + r() * 4, 0, 7); c.fill(); } } },
  confetti: { label: 'Hoa giấy', draw(c, w, h) {
    c.fillStyle = P.cream; c.fillRect(0, 0, w, h); const r = seeded(4);
    for (let i = 0; i < 140; i++) { c.save(); c.translate(r() * w, r() * h); c.rotate(r() * 6); c.fillStyle = P.dots[i % 4]!; c.globalAlpha = .55; c.fillRect(-7, -3, 14, 6); c.restore(); } } },
  endpaper: { label: 'Giấy lót chong chóng', draw(c, w, h) {
    c.fillStyle = '#f7c948'; c.fillRect(0, 0, w, h);
    for (let y = 20; y < h; y += 54) for (let x = (y / 54 % 2) * 32 + 16; x < w; x += 64) {
      c.save(); c.translate(x, y); c.rotate((x + y) * .01); c.fillStyle = 'rgba(226,69,44,.55)';
      for (let k = 0; k < 4; k++) { c.rotate(Math.PI / 2); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -10); c.lineTo(8, -4); c.fill(); } c.restore();
    } } },
};

// "Tranh động": animated illustrations, drawn at design size 980×596 (renderer scales them to the box).
const arts: Record<string, ArtDef> = {
  coffee: { label: 'Cà phê bốc khói', draw(c, w, h, t) {
    const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#3b1f0e'); g.addColorStop(1, '#8f4d1d'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    const r = c.createRadialGradient(w * .72, h * .45, 10, w * .72, h * .45, 330); r.addColorStop(0, 'rgba(255,200,120,.55)'); r.addColorStop(1, 'rgba(255,200,120,0)'); c.fillStyle = r; c.fillRect(0, 0, w, h);
    const cx = w * .73, cy = h * .6;
    c.fillStyle = 'rgba(255,245,224,.95)'; c.beginPath(); c.ellipse(cx, cy + 100, 170, 26, 0, 0, 7); c.fill();
    c.beginPath(); c.moveTo(cx - 110, cy - 60); c.lineTo(cx + 110, cy - 60); c.quadraticCurveTo(cx + 104, cy + 92, cx, cy + 96); c.quadraticCurveTo(cx - 104, cy + 92, cx - 110, cy - 60); c.fill();
    c.lineWidth = 18; c.strokeStyle = P.cream; c.beginPath(); c.arc(cx + 112, cy, 40, -1.2, 1.2); c.stroke();
    c.fillStyle = '#4a2410'; c.beginPath(); c.ellipse(cx, cy - 60, 108, 17, 0, 0, 7); c.fill(); c.lineCap = 'round';
    for (let k = 0; k < 3; k++) { const sg = c.createLinearGradient(0, cy - 300, 0, cy - 80); sg.addColorStop(0, 'rgba(255,240,220,0)'); sg.addColorStop(1, 'rgba(255,240,220,.55)');
      c.strokeStyle = sg; c.lineWidth = 12; c.beginPath(); for (let s = 0; s <= 1; s += .02) c.lineTo(cx - 40 + k * 40 + Math.sin(s * 7 - t * 2.6 + k * 2) * 20 * s, cy - 80 - s * 220); c.stroke(); }
  } },
  orbit: { label: 'Hành tinh quay', draw(c, w, h, t) {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#070d24'); g.addColorStop(1, '#1d3887'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    stars.forEach(([x, y, s], i) => { c.globalAlpha = .4 + .6 * Math.abs(Math.sin(t * 1.5 + i)); c.fillStyle = '#fff'; c.fillRect(x * w, y * h, s, s); }); c.globalAlpha = 1;
    const cx = w * .7, cy = h * .45, tilt = -.35 + Math.sin(t * .5) * .06;
    const ring = (front: boolean) => { c.save(); c.translate(cx, cy); c.rotate(tilt); c.strokeStyle = 'rgba(246,189,34,.8)'; c.lineWidth = 10; c.beginPath(); c.ellipse(0, 0, 230, 52, 0, front ? 0 : Math.PI, front ? Math.PI : Math.PI * 2); c.stroke(); c.restore(); };
    ring(false);
    const pg = c.createRadialGradient(cx - 50, cy - 50, 10, cx, cy, 140); pg.addColorStop(0, '#9fc6ff'); pg.addColorStop(.6, P.blue); pg.addColorStop(1, '#0f2a66');
    c.fillStyle = pg; c.beginPath(); c.arc(cx, cy, 130, 0, 7); c.fill(); ring(true);
    for (let k = 0; k < 3; k++) { const a = t * (.7 + k * .3) + k * 2; c.fillStyle = [P.red, '#fff', P.yellow][k]!; c.beginPath(); c.arc(cx + Math.cos(a) * (190 + k * 30), cy + Math.sin(a) * (70 + k * 12), 9 - k * 2, 0, 7); c.fill(); }
  } },
  meadow: { label: 'Cỏ đung đưa', draw(c, w, h, t) {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#bfe0f4'); g.addColorStop(.7, '#fdf0d6'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff2b8'; c.beginPath(); c.arc(w * .78, h * .26, 56, 0, 7); c.fill();
    c.fillStyle = '#8cc48a'; c.beginPath(); c.moveTo(0, h * .72); c.quadraticCurveTo(w * .35, h * .52, w * .7, h * .66); c.quadraticCurveTo(w * .9, h * .72, w, h * .6); c.lineTo(w, h); c.lineTo(0, h); c.fill();
    blades.forEach(([x, len, lean, ph]) => { const bx = x * w, sway = Math.sin(t * 2 + bx * .02 + ph) * 14 + lean * 30;
      c.strokeStyle = `hsl(${105 + lean * 40},45%,${30 + ph * 4}%)`; c.lineWidth = 3; c.beginPath(); c.moveTo(bx, h); c.quadraticCurveTo(bx + sway * .4, h - len * .6, bx + sway, h - len); c.stroke(); });
  } },
  kiln: { label: 'Bình gốm xoay', draw(c, w, h, t) {
    c.fillStyle = '#c4532f'; c.fillRect(0, 0, w, h); c.fillStyle = '#d8724c'; rrect(c, w * .56, 70, 330, h, 165); c.fill();
    const cx = w * .725, top = 140, bot = h - 60, Rr = (y: number) => 60 + 70 * Math.sin(Math.PI * (y - top) / (bot - top) * .95 + .15) - (y < top + 50 ? 30 * (1 - (y - top) / 50) : 0);
    for (let y = top; y < bot; y += 2) { const r = Rr(y), g = c.createLinearGradient(cx - r, 0, cx + r, 0); g.addColorStop(0, '#b8825c'); g.addColorStop(.35, '#f6dcc0'); g.addColorStop(1, '#9b6644'); c.fillStyle = g; c.fillRect(cx - r, y, r * 2, 2.5); }
    for (let ring = 0; ring < 5; ring++) { const y = top + 80 + ring * 60, r = Rr(y);
      for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2 + t * 1.1 + ring * .4, z = Math.cos(a); if (z < 0) continue;
        c.fillStyle = ring % 2 ? P.blue : '#7a2a12'; c.beginPath(); c.ellipse(cx + Math.sin(a) * r, y, 7 * z + 1, 7, 0, 0, 7); c.fill(); } }
  } },
  tide: { label: 'Sóng & bong bóng', draw(c, w, h, t) {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#11697a'); g.addColorStop(1, '#04161c'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let L = 0; L < 5; L++) { c.fillStyle = `rgba(${120 + L * 20},${220 - L * 10},230,${.12 + L * .03})`; c.beginPath(); c.moveTo(0, h);
      for (let x = 0; x <= w; x += 12) c.lineTo(x, h * (.3 + L * .12) + Math.sin(x * .012 + t * (1 + L * .3) + L) * (18 + L * 4)); c.lineTo(w, h); c.fill(); }
    bubbles.forEach(([x, o, r]) => { const y = h - ((t * 50 + o * h * 3) % (h + 40)); c.strokeStyle = 'rgba(230,251,255,.6)'; c.lineWidth = 2; c.beginPath(); c.arc(x * w * .5 + w * .45 + Math.sin(t + o * 9) * 8, y, r, 0, 7); c.stroke(); });
  } },
  glyph: { label: 'Chữ nhảy múa', draw(c, w, h, t) {
    c.fillStyle = P.cream; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(110,63,24,.12)'; c.lineWidth = 1; for (let x = 0; x < w; x += 40) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y < h; y += 40) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
    const gl = ['A', 'ă', '&', 'Đ', '?', 'ơ'], i = Math.floor(t / 1.6) % gl.length, p = (t % 1.6) / 1.6, s = 1 + Math.sin(p * Math.PI) * .08;
    c.save(); c.translate(w * .72, h * .55); c.rotate(Math.sin(t) * .05); c.scale(s, s); c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = P.red; c.font = i % 2 ? 'italic 400 380px "Playfair Display"' : '800 380px "Inter Tight"'; c.fillText(gl[i]!, 0, 0); c.restore();
  } },
  sky: { label: 'Máy bay & mây', draw(c, w, h, t) {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, P.blue); g.addColorStop(1, '#a9d6ff'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let k = 0; k < 6; k++) { const x = ((k * 230 + t * (20 + k * 6)) % (w + 360)) - 180, y = 90 + (k * 97) % (h - 200); cloud(c, x, y, .7 + (k % 2) * .3, `rgba(255,255,255,${.65 + (k % 3) * .1})`); }
    const px = w * .55 + Math.cos(t * .6) * 180, py = h * .32 + Math.sin(t * 1.2) * 40;
    c.setLineDash([8, 10]); c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 3; c.beginPath(); for (let s = 0; s < 1.4; s += .05) c.lineTo(w * .55 + Math.cos((t - s) * .6) * 180, h * .32 + Math.sin((t - s) * 1.2) * 40); c.stroke(); c.setLineDash([]);
    c.save(); c.translate(px, py); c.rotate(Math.atan2(Math.cos(t * 1.2) * 48, -Math.sin(t * .6) * 108)); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(22, 0); c.lineTo(-16, -14); c.lineTo(-8, 0); c.lineTo(-16, 14); c.fill(); c.restore();
  } },
};

// Stickers draw inside their box (w×h). a = main colour, b = second colour.
// `b ?? a`: legacy assigned `undefined` to fillStyle, which canvas ignores (keeps the previous colour, always `a` there).
const centered = (c: Ctx2D, w: number, h: number, f: () => void) => { const s = Math.min(w, h); c.save(); c.translate(w / 2, h / 2); c.scale(s / 100, s / 100); f(); c.restore(); };
const stickers: Record<string, StickerDef> = {
  star: { label: 'Ngôi sao', draw: (c, w, h, a) => centered(c, w, h, () => { c.fillStyle = a; c.beginPath(); for (let i = 0; i <= 10; i++) { const r = i % 2 ? 21 : 48, an = i / 10 * Math.PI * 2 - Math.PI / 2; c.lineTo(Math.cos(an) * r, Math.sin(an) * r); } c.closePath(); c.lineJoin = 'round'; c.strokeStyle = a; c.lineWidth = 6; c.fill(); c.stroke(); }) },
  heart: { label: 'Trái tim', draw: (c, w, h, a) => centered(c, w, h, () => { c.fillStyle = a; c.beginPath(); c.moveTo(0, 40); c.bezierCurveTo(-60, 0, -40, -50, 0, -22); c.bezierCurveTo(40, -50, 60, 0, 0, 40); c.fill(); c.fillStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.ellipse(-22, -18, 8, 5, -.6, 0, 7); c.fill(); }) },
  sun: { label: 'Mặt trời', draw: (c, w, h, a, b) => centered(c, w, h, () => { c.strokeStyle = b || a; c.lineWidth = 7; c.lineCap = 'round'; for (let k = 0; k < 12; k++) { c.rotate(Math.PI / 6); c.beginPath(); c.moveTo(34, 0); c.lineTo(k % 2 ? 46 : 50, 0); c.stroke(); } c.fillStyle = a; c.beginPath(); c.arc(0, 0, 28, 0, 7); c.fill(); }) },
  cloud: { label: 'Đám mây', draw: (c, w, h, a) => { c.save(); c.scale(w / 140, h / 80); cloud(c, 34, 46, .9, a); c.restore(); } },
  pinwheel: { label: 'Chong chóng', draw: (c, w, h, a, b) => centered(c, w, h, () => { [a, b ?? a, P.cream, P.blue].forEach((col, k) => { c.save(); c.rotate(k * Math.PI / 2); c.fillStyle = col; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -48); c.lineTo(38, -18); c.fill(); c.restore(); }); c.fillStyle = P.yellow; c.beginPath(); c.arc(0, 0, 5, 0, 7); c.fill(); }) },
  rainbow: { label: 'Cầu vồng', draw: (c, w, h) => centered(c, w, h, () => { [P.red, '#ff9a3c', P.yellow, P.green, P.blue, P.purple].forEach((col, i) => { c.strokeStyle = col; c.lineWidth = 7; c.beginPath(); c.arc(0, 22, 46 - i * 7, Math.PI, 0); c.stroke(); }); cloud(c, -50, 26, .32); cloud(c, 28, 26, .32); }) },
  balloon: { label: 'Bóng bay', draw: (c, w, h, a) => { c.save(); c.translate(w / 2, 0); const r = Math.min(w * .45, h * .3); c.strokeStyle = 'rgba(80,50,30,.6)'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, r * 2.2); for (let y = r * 2.2; y < h; y += 6) c.lineTo(Math.sin(y * .08) * 5, y); c.stroke(); c.fillStyle = a; c.beginPath(); c.ellipse(0, r * 1.05, r * .9, r * 1.1, 0, 0, 7); c.fill(); c.beginPath(); c.moveTo(-6, r * 2.12); c.lineTo(6, r * 2.12); c.lineTo(0, r * 2.02); c.fill(); c.fillStyle = 'rgba(255,255,255,.45)'; c.beginPath(); c.ellipse(-r * .35, r * .7, r * .14, r * .26, .4, 0, 7); c.fill(); c.restore(); } },
  kite: { label: 'Diều', draw: (c, w, h, a, b) => { c.save(); const kw = Math.min(w, h * .6), kh = kw * 1.3; c.translate(w / 2, kh / 2 + 4); c.fillStyle = a; c.beginPath(); c.moveTo(0, -kh / 2); c.lineTo(kw / 2, -kh / 10); c.lineTo(0, kh / 2); c.lineTo(-kw / 2, -kh / 10); c.fill(); c.fillStyle = b ?? a; c.beginPath(); c.moveTo(0, -kh / 2); c.lineTo(kw / 2, -kh / 10); c.lineTo(0, -kh / 10); c.fill(); c.beginPath(); c.moveTo(0, kh / 2); c.lineTo(-kw / 2, -kh / 10); c.lineTo(0, -kh / 10); c.fill(); c.strokeStyle = 'rgba(80,50,30,.7)'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, kh / 2); for (let y = 0; y < h - kh; y += 6) c.lineTo(Math.sin(y * .07) * 12, kh / 2 + y); c.stroke(); for (let k = 1; k < 4; k++) { const y = kh / 2 + k * (h - kh) / 4; c.fillStyle = k % 2 ? b ?? a : a; c.beginPath(); c.moveTo(Math.sin((y - kh / 2) * .07) * 12, y); c.lineTo(Math.sin((y - kh / 2) * .07) * 12 - 10, y - 8); c.lineTo(Math.sin((y - kh / 2) * .07) * 12 - 10, y + 8); c.fill(); } c.restore(); } },
  flower: { label: 'Bông hoa', draw: (c, w, h, a, b) => centered(c, w, h, () => { c.fillStyle = a; for (let k = 0; k < 6; k++) { c.save(); c.rotate(k * Math.PI / 3); c.beginPath(); c.ellipse(0, -26, 15, 24, 0, 0, 7); c.fill(); c.restore(); } c.fillStyle = b ?? a; c.beginPath(); c.arc(0, 0, 16, 0, 7); c.fill(); }) },
  sparkle: { label: 'Lấp lánh', draw: (c, w, h, a) => centered(c, w, h, () => { c.fillStyle = a; c.beginPath(); c.moveTo(0, 0); for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.quadraticCurveTo(6, -6, 0, -48); c.quadraticCurveTo(-6, -6, 0, 0); } c.fill(); c.save(); c.translate(32, -30); c.scale(.3, .3); c.beginPath(); c.moveTo(0, 0); for (let i = 0; i < 4; i++) { c.rotate(Math.PI / 2); c.quadraticCurveTo(6, -6, 0, -48); c.quadraticCurveTo(-6, -6, 0, 0); } c.fill(); c.restore(); }) },
  squiggle: { label: 'Nét nguệch ngoạc', draw: (c, w, h, a) => { c.strokeStyle = a; c.lineWidth = Math.max(4, h * .12); c.lineCap = 'round'; c.beginPath(); for (let x = c.lineWidth; x <= w - c.lineWidth; x += 4) c.lineTo(x, h / 2 + Math.sin(x / w * Math.PI * 4) * (h / 2 - c.lineWidth)); c.stroke(); } },
  arrow: { label: 'Mũi tên', draw: (c, w, h, a) => { c.strokeStyle = a; c.fillStyle = a; c.lineWidth = Math.max(4, Math.min(w, h) * .07); c.lineCap = 'round'; c.beginPath(); c.moveTo(c.lineWidth, h * .7); c.bezierCurveTo(w * .3, h * .05, w * .6, h * .95, w * .84, h * .4); c.stroke(); c.save(); c.translate(w * .84, h * .4); c.rotate(-.9); c.beginPath(); c.moveTo(14, 0); c.lineTo(-10, -12); c.lineTo(-10, 12); c.fill(); c.restore(); } },
};

/* ======================= DEFAULT DOCUMENT ======================= */
function defaultDoc(theme: Theme): Doc {
  const p = P, X = (k: ElementKind, o: ElementOverrides) => newElement(k, p, o);
  const pages = [
    newPage(theme, 'toc'), newPage(theme, 'intro'),
    newPage(theme, 'project'),
    newPage(theme, 'project', { art: 'orbit', brand: 'Orbit', title: 'Orbit Bank', cat: 'Fintech · 2025', h1: 'Tiền bạc nhẹ tênh,', h2: 'bay cùng bạn', body: 'Mở tài khoản mà cứ như phóng tàu vũ trụ.', fg: '#eef3ff', accent: p.blue, accFg: '#fff' }),
    newPage(theme, 'gallery'), newPage(theme, 'story'), newPage(theme, 'contact'),
  ];
  pages[0]!.inToc = false;
  // the intro button jumps to the contents page
  pages[1]!.elements.find(e => e.type === 'button')!.href = '#page:' + pages[0]!.id;
  return {
    version: 1, theme: 'playroom',
    site: { brand: 'LLStudio', title: 'Mỗi dự án là', accent: 'một chuyện cổ tích', sub: 'Nhấn vào sách để mở · di chuột lên trang để xem', cta: 'Liên hệ', ctaHref: 'mailto:hello@llstudio.example' },
    chat: { enabled: true, icon: 'bubble', iconImage: '', color: p.yellow, title: 'Trò chuyện với LLStudio', greeting: 'Xin chào! 👋 Bạn muốn làm một cuốn sách-website cho thương hiệu của mình?', replies: ['Báo giá', 'Xem dự án', 'Gặp nhóm thiết kế'], autoReply: 'Cảm ơn bạn! Nhóm LLStudio sẽ trả lời trong vòng 24 giờ ✨', side: 'right' },
    scene: { sunAzimuth: 240, sunElevation: 44, sunIntensity: 1, motes: true },
    book: { cloth: '#2569c2', spine: p.red },
    cover: { id: 'cover', title: 'Bìa sách', bg: { type: 'preset', name: 'sunny-hills' }, elements: [
      X('shape', { kind: 'rect', fill: p.wood, radius: 4, x: 530, y: 300, w: 9, h: 230, rot: -5, strokeW: 0 }),
      X('sticker', { shape: 'pinwheel', color: p.red, color2: p.yellow, x: 440, y: 216, w: 180, h: 180, anim: 'spin' }),
      X('shape', { kind: 'rect', fill: p.cream, radius: 16, x: 70, y: 448, w: 340, h: 128, strokeW: 0 }),
      X('shape', { kind: 'rect', fill: 'transparent', radius: 10, stroke: p.red, strokeW: 4, x: 82, y: 460, w: 316, h: 104 }),
      X('text', { text: 'LLStudio', font: 'display', size: 50, weight: 800, color: p.ink, x: 108, y: 470, w: 280, h: 58 }),
      X('text', { text: 'tuyển tập dự án', font: 'serif', italic: true, size: 26, weight: 400, color: p.wood, x: 110, y: 524, w: 280, h: 32 }),
    ] },
    pages, toys: defaultToys(), assets: {},
  };
}

const playroom: Theme = {
  key: 'playroom', name: 'Phòng chơi vui nhộn', tagline: 'Sàn gỗ thông, nắng chiều, đồ chơi gỗ',
  preview: ['#6E3F18', '#F6BD22', '#E2452C', '#2B7CDC'],
  palette: P, swatches: SWATCHES,
  ui: { accent: P.yellow, accentInk: P.ink, glass: 'rgba(255,245,224,.92)', ink: '#3a2210', bg: P.wood,
    mailbox: { paper: 'notebook', cardBg: ['#FFE98A', '#FFC9D9', '#BFE6F7', '#CDEFB8'], cardBorder: 'rgba(58,34,16,.08)', accent: P.red, nameFont: 'fun', bodyFont: 'hand', decoration: 'pin' } },
  camera: { overviewEl: 56, openEl: 70 },
  music, buildEnvironment, toys, defaultToys, randomSpot, backgrounds, arts, stickers, defaultDoc,
};
export default playroom;
