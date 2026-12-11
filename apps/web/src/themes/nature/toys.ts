// Nature toys: low-poly, flat-shaded, every mesh casts a shadow (ToyManager sets it). Same contract as playroom's toys.
import * as THREE from 'three';
import { uid } from '@bs/shared';
import type { Toy, ToyProps } from '@bs/shared';
import { mkCanvas, type Ctx2D } from '../../core/canvas';
import type { Spinner, ToyDef, ToyField } from '../types';
import { RIVER } from './environment';
import { NAT, matte, tex } from './palette';

const C = <K extends string>(k: K, l: string): ToyField<K> => [k, l, 'color'];
const X = <K extends string>(k: K, l: string): ToyField<K> => [k, l, 'text'];
// field keys must name real props (checked here; ToyDef itself stays covariant in its props)
const toy = <Pr extends ToyProps>(d: ToyDef<Pr> & { fields: ToyField<keyof Pr & string>[] }): ToyDef<Pr> => d;
const group = (...o: THREE.Object3D[]) => { const g = new THREE.Group(); g.add(...o); return g; };
const at = <T extends THREE.Object3D>(o: T, x: number, y: number, z: number) => { o.position.set(x, y, z); return o; };
const label = (c: Ctx2D, text: string, x: number, y: number, size: number, color: string) => {
  c.fillStyle = color; c.font = `800 ${size}px "Baloo 2"`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x, y);
};
const num = (v: string | number | undefined, d: number) => (typeof v === 'number' && isFinite(v) ? v : d); // props come from user JSON
const textPlane = (text: string, w: number, h: number, bg: string, fg: string) => {
  const [cv, c] = mkCanvas(512, Math.round(512 * h / w)); c.fillStyle = bg; c.fillRect(0, 0, cv.width, cv.height); label(c, text, 256, cv.height / 2 + 4, cv.height * .6, fg);
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex(cv), roughness: .8 }));
};

const toys: Record<string, ToyDef> = {
  pine: toy({ label: 'Cây thông', icon: '🌲', props: { height: 1.4, g1: NAT.pine, g2: NAT.moss }, fields: [['height', 'Chiều cao', 'range', .5, 2.6, .05], C('g1', 'Xanh đậm'), C('g2', 'Xanh nhạt')],
    build(p) {
      const H = num(p.height, 1.4), g = group(at(new THREE.Mesh(new THREE.CylinderGeometry(.04, .06, H * .25, 6), matte(NAT.bark)), 0, H * .125, 0));
      for (let k = 0; k < 3; k++) { const r = H * .27 * (1 - k * .24); g.add(at(new THREE.Mesh(new THREE.ConeGeometry(r, H * .42, 7), matte(k % 2 ? p.g2 : p.g1)), 0, H * (.16 + k * .24) + H * .21, 0)); }
      return g;
    } }),
  mushroom: toy({ label: 'Cây nấm', icon: '🍄', props: { cap: NAT.berry, dots: '#fff7e8' }, fields: [C('cap', 'Mũ nấm'), C('dots', 'Chấm')],
    build(p) {
      const stem = at(new THREE.Mesh(new THREE.CylinderGeometry(.045, .06, .16, 10), matte('#f3ead2', .7)), 0, .08, 0);
      const cap = at(new THREE.Mesh(new THREE.SphereGeometry(.14, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: p.cap, roughness: .5 })), 0, .15, 0);
      cap.scale.y = .8;
      const g = group(stem, cap), dot = new THREE.SphereGeometry(.018, 8, 6), dm = matte(p.dots, .6);
      for (let k = 0; k < 9; k++) { const a = k * 2.4, el = .35 + (k % 3) * .35; g.add(at(new THREE.Mesh(dot, dm), Math.cos(a) * Math.cos(el) * .14, .15 + Math.sin(el) * .14 * .8, Math.sin(a) * Math.cos(el) * .14)); }
      return g;
    } }),
  log: toy({ label: 'Khúc gỗ', icon: '🪵', props: { bark: NAT.bark, rings: NAT.sand }, fields: [C('bark', 'Vỏ'), C('rings', 'Lõi')],
    build(p) {
      const [cv, c] = mkCanvas(128, 128); c.fillStyle = p.rings; c.fillRect(0, 0, 128, 128);
      c.strokeStyle = 'rgba(107,74,43,.5)'; c.lineWidth = 3; for (let r = 10; r < 64; r += 11) { c.beginPath(); c.arc(64, 64, r, 0, 7); c.stroke(); }
      const end = new THREE.MeshStandardMaterial({ map: tex(cv), roughness: .9 }), side = matte(p.bark, .95);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(.11, .12, .75, 9).rotateZ(Math.PI / 2), [side, end, end]); m.position.y = .11;
      const moss = at(new THREE.Mesh(new THREE.SphereGeometry(.07, 7, 5), matte(NAT.leaf)), .1, .2, .02); moss.scale.set(1.6, .45, 1);
      const shroom = at(new THREE.Mesh(new THREE.SphereGeometry(.035, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), matte(NAT.berry, .5)), -.2, .2, .05);
      return group(m, moss, shroom);
    } }),
  stones: toy({ label: 'Đá bước chân', icon: '🪨', props: { color: '#9a9a8c' }, fields: [C('color', 'Màu đá')],
    build(p) {
      const g = new THREE.Group(), geo = new THREE.IcosahedronGeometry(1, 1), mat = matte(p.color, .9);
      for (let k = 0; k < 5; k++) { const s = at(new THREE.Mesh(geo, mat), (k - 2) * .3, .03, Math.sin(k * 1.3) * .12); s.scale.set(.13 + (k % 2) * .03, .05, .11); s.rotation.y = k; g.add(s); }
      return g;
    } }),
  signpost: toy({ label: 'Biển chỉ đường', icon: '🪧', props: { text: 'Lối mòn', wood: NAT.bark, board: NAT.sand }, fields: [X('text', 'Chữ'), C('wood', 'Cột gỗ'), C('board', 'Tấm biển')],
    build(p) {
      const post = at(new THREE.Mesh(new THREE.BoxGeometry(.05, .8, .05), matte(p.wood)), 0, .4, 0);
      const s = new THREE.Shape(); s.moveTo(-.22, -.07); s.lineTo(.18, -.07); s.lineTo(.26, 0); s.lineTo(.18, .07); s.lineTo(-.22, .07); s.closePath();
      const board = at(new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .025, bevelEnabled: false }), matte(p.board, .9)), .02, .66, -.0125);
      const face = (z: number, ry: number) => { const t = textPlane(String(p.text).slice(0, 12), .38, .11, p.board, NAT.ink); t.position.set(.02, .66, z); t.rotation.y = ry; return t; };
      return group(post, board, face(.014, 0), face(-.014, Math.PI));
    } }),
  tent: toy({ label: 'Lều cắm trại', icon: '⛺', props: { color: NAT.berry, flap: '#7a2a22' }, fields: [C('color', 'Vải lều'), C('flap', 'Cửa lều')],
    build(p) {
      const r = .34, len = .8;
      // triangular prism along x with one edge on top
      const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 3).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2).translate(0, r / 2, 0), new THREE.MeshStandardMaterial({ color: p.color, roughness: .85, flatShading: true }));
      const tri = new THREE.Shape(), hw = r * Math.sqrt(3) / 2 * .62; tri.moveTo(-hw, 0); tri.lineTo(hw, 0); tri.lineTo(0, r * 1.5 * .62); tri.closePath();
      const flap = new THREE.Mesh(new THREE.ShapeGeometry(tri), new THREE.MeshStandardMaterial({ color: p.flap, roughness: .9, side: THREE.DoubleSide }));
      flap.rotation.y = Math.PI / 2; flap.position.set(len / 2 + .002, .001, 0);
      const pole = new THREE.CylinderGeometry(.008, .008, .2, 6), pm = matte(NAT.bark);
      return group(body, flap, at(new THREE.Mesh(pole, pm), len / 2 + .02, r * 1.5 + .06, 0), at(new THREE.Mesh(pole, pm), -len / 2 - .02, r * 1.5 + .06, 0));
    } }),
  campfire: toy({ label: 'Lửa trại', icon: '🔥', props: { speed: 6 }, fields: [['speed', 'Tốc độ lửa', 'range', 0, 14, .5]],
    build(p) {
      const sp = num(p.speed, 6), g = new THREE.Group(), stone = new THREE.IcosahedronGeometry(.05, 0), sm = matte('#8a8a80');
      for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; g.add(at(new THREE.Mesh(stone, sm), Math.cos(a) * .2, .03, Math.sin(a) * .2)); }
      const logGeo = new THREE.CylinderGeometry(.03, .035, .36, 7).rotateZ(Math.PI / 2), lm = matte(NAT.bark);
      [0, 1.1, 2.2].forEach(ry => { const l = at(new THREE.Mesh(logGeo, lm), 0, .05, 0); l.rotation.y = ry; l.rotation.z = .2; g.add(l); });
      const spinners: Spinner[] = [];
      ([[.11, .3, '#e5552b', 1], [.08, .24, '#f08a2a', 1.37], [.05, .17, '#ffd36a', .83]] as const).forEach(([r, h, col, f], i) => {
        const cone = at(new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.4, roughness: 1, flatShading: true })), 0, h / 2, 0);
        const base = at(group(cone), (i - 1) * .025, .06, 0); g.add(base);
        spinners.push({ obj: base, axis: 'x', speed: sp * f, amp: .22 }, { obj: base, axis: 'z', speed: sp * f * 1.21, amp: .18 }, { obj: cone, axis: 'y', speed: sp * .4 });
      });
      g.userData.spinners = spinners;
      return g;
    } }),
  canoe: toy({ label: 'Xuồng gỗ', icon: '🛶', props: { hull: NAT.berry, name: 'Rêu' }, fields: [C('hull', 'Màu xuồng'), X('name', 'Tên xuồng')],
    build(p) {
      const hm = new THREE.MeshStandardMaterial({ color: p.hull, roughness: .5, side: THREE.DoubleSide });
      const hull = new THREE.Mesh(new THREE.SphereGeometry(.2, 24, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), hm); hull.scale.set(2.8, .55, .62);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(.2, .008, 4, 40).rotateX(Math.PI / 2), matte(NAT.bark)); rim.scale.set(2.8, 1, .62);
      const thwart = new THREE.BoxGeometry(.03, .012, .24), tm = matte(NAT.sand);
      const name = String(p.name).slice(0, 10);
      const side = (s: number) => { const t = textPlane(name, .24, .05, p.hull, '#fff7e8'); t.position.set(.12, -.035, s * .112); t.rotation.y = s > 0 ? 0 : Math.PI; return t; };
      const paddle = group(at(new THREE.Mesh(new THREE.CylinderGeometry(.008, .008, .6, 6), tm), 0, 0, 0), at(new THREE.Mesh(new THREE.BoxGeometry(.07, .16, .01), tm), 0, -.36, 0));
      paddle.rotation.set(Math.PI / 2, 0, .9); paddle.position.set(-.05, .02, 0);
      const rock = group(hull, rim, at(new THREE.Mesh(thwart, tm), .22, -.01, 0), at(new THREE.Mesh(thwart, tm), -.22, -.01, 0), side(1), side(-1), paddle);
      rock.position.y = .07;
      const g = group(rock), spinners: Spinner[] = [{ obj: rock, axis: 'x', speed: 1.1, amp: .06 }, { obj: rock, axis: 'z', speed: .8, amp: .03 }];
      g.userData.spinners = spinners;
      return g;
    } }),
  fox: toy({ label: 'Cáo nhỏ', icon: '🦊', props: { fur: '#d9782e', belly: '#f6f0dc' }, fields: [C('fur', 'Lông'), C('belly', 'Bụng & đuôi')],
    build(p) {
      const fur = matte(p.fur, .8), belly = matte(p.belly, .8), dark = matte('#2a1d14', .8);
      const body = at(new THREE.Mesh(new THREE.IcosahedronGeometry(.12, 0), fur), 0, .17, 0); body.scale.set(1.5, .85, .8);
      const chest = at(new THREE.Mesh(new THREE.IcosahedronGeometry(.07, 0), belly), .12, .15, 0);
      const head = at(new THREE.Mesh(new THREE.IcosahedronGeometry(.08, 0), fur), .2, .27, 0);
      const snout = at(new THREE.Mesh(new THREE.ConeGeometry(.045, .1, 5).rotateZ(-Math.PI / 2), belly), .29, .25, 0);
      const nose = at(new THREE.Mesh(new THREE.SphereGeometry(.014, 6, 4), dark), .34, .25, 0);
      const ear = new THREE.ConeGeometry(.03, .07, 4), eye = new THREE.SphereGeometry(.011, 6, 4);
      const g = group(body, chest, head, snout, nose, at(new THREE.Mesh(ear, fur), .19, .35, .045), at(new THREE.Mesh(ear, fur), .19, .35, -.045),
        at(new THREE.Mesh(eye, dark), .26, .29, .035), at(new THREE.Mesh(eye, dark), .26, .29, -.035));
      const leg = new THREE.BoxGeometry(.035, .12, .035);
      ([[.1, .05], [.1, -.05], [-.1, .05], [-.1, -.05]] as const).forEach(([x, z]) => g.add(at(new THREE.Mesh(leg, dark), x, .06, z)));
      const tailCone = at(new THREE.Mesh(new THREE.ConeGeometry(.06, .24, 6).rotateZ(Math.PI / 2), fur), -.12, 0, 0);
      const tip = at(new THREE.Mesh(new THREE.ConeGeometry(.035, .07, 6).rotateZ(Math.PI / 2), belly), -.265, 0, 0);
      const tail = at(group(tailCone, tip), -.16, .2, 0); tail.rotation.z = -.35; g.add(tail);
      const spinners: Spinner[] = [{ obj: tail, axis: 'y', speed: 3, amp: .35 }];
      g.userData.spinners = spinners;
      return g;
    } }),
  birdhouse: toy({ label: 'Nhà chim', icon: '🐦', props: { body: NAT.sand, roof: NAT.berry }, fields: [C('body', 'Thân'), C('roof', 'Mái')],
    build(p) {
      const pole = at(new THREE.Mesh(new THREE.CylinderGeometry(.02, .025, .7, 6), matte(NAT.bark)), 0, .35, 0);
      const box = at(new THREE.Mesh(new THREE.BoxGeometry(.18, .2, .18), matte(p.body)), 0, .8, 0);
      const rm = matte(p.roof, .7), slab = new THREE.BoxGeometry(.24, .015, .15);
      const r1 = at(new THREE.Mesh(slab, rm), 0, .93, .05), r2 = at(new THREE.Mesh(slab, rm), 0, .93, -.05); r1.rotation.x = .75; r2.rotation.x = -.75;
      const hole = at(new THREE.Mesh(new THREE.CircleGeometry(.03, 12), matte('#2a1d14')), 0, .82, .091);
      const perch = at(new THREE.Mesh(new THREE.CylinderGeometry(.006, .006, .06, 5).rotateX(Math.PI / 2), matte(NAT.bark)), 0, .76, .12);
      return group(pole, box, r1, r2, hole, perch);
    } }),
  fish: toy({ label: 'Cá bơi', icon: '🐟', props: { color: '#ff8a3c', fin: '#ffd9b0', speed: .7 }, fields: [C('color', 'Thân cá'), C('fin', 'Vây & đuôi'), ['speed', 'Tốc độ bơi', 'range', 0, 2, .05]],
    build(p) {
      // two fish chasing round a loop narrower than the river (RIVER_W), half under the water line; tails wag, noses bob
      const body = matte(p.color, .6), fin = matte(p.fin, .7), dark = matte('#1d1a16', .5), pivot = new THREE.Group();
      const spinners: Spinner[] = [{ obj: pivot, axis: 'y', speed: num(p.speed, .7) }];
      const tailGeo = new THREE.ConeGeometry(.045, .07, 4).rotateZ(-Math.PI / 2).scale(1, 1, .25), finGeo = new THREE.ConeGeometry(.025, .05, 4).scale(1, 1, .3), eye = new THREE.SphereGeometry(.01, 6, 4);
      for (const [r, a, s] of [[.27, 0, 1.4], [.15, Math.PI, 1.05]] as const) {
        const b = new THREE.Mesh(new THREE.IcosahedronGeometry(.06, 1), body); b.scale.set(1.7, .8, .6);
        const tail = at(group(at(new THREE.Mesh(tailGeo, fin), -.035, 0, 0)), -.09, 0, 0);
        const f = at(group(b, tail, at(new THREE.Mesh(finGeo, fin), 0, .05, 0), at(new THREE.Mesh(eye, dark), .07, .012, .028), at(new THREE.Mesh(eye, dark), .07, .012, -.028)), r, .02, 0);
        f.rotation.y = Math.PI / 2; f.scale.setScalar(s); // faces the way the pivot carries it (+x → -z)
        const holder = group(f); holder.rotation.y = a; pivot.add(holder);
        spinners.push({ obj: tail, axis: 'y', speed: 9 + s * 3, amp: .45 }, { obj: f, axis: 'z', speed: 2.5 + s, amp: .1 });
      }
      const g = group(pivot); g.userData.spinners = spinners;
      return g;
    } }),
  birds: toy({ label: 'Chim bay', icon: '🕊', props: { color: '#3d5a78', belly: '#f6f0dc', height: 2.2 }, fields: [C('color', 'Lưng & cánh'), C('belly', 'Bụng'), ['height', 'Độ cao', 'range', .8, 3.5, .05]],
    build(p) {
      // one bird soaring a wide figure-eight over the toy's spot (the sun drops its shadow on the ground). Model faces +x, wings along ±z.
      // Two-joint wings (outer lags the shoulder, sweeps back on the upstroke); flaps while climbing, glides on the way down; banks into turns, head stays level.
      const smooth = (c: THREE.ColorRepresentation, r = .7) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
      const back = smooth(p.color), belly = smooth(p.belly), tips = matte(new THREE.Color(p.color).multiplyScalar(.6), .8), dark = smooth('#1d1a16', .3);
      // thin plate from an (x, z) outline; k = ±1 mirrors it to the other side
      const plate = (pts: [number, number][], k = 1) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, z * k))), { depth: .004, bevelEnabled: false }).rotateX(Math.PI / 2);
      const body = new THREE.Mesh(new THREE.SphereGeometry(.05, 16, 12), back); body.scale.set(1.9, .78, .82);
      const chest = at(new THREE.Mesh(new THREE.SphereGeometry(.046, 16, 12), belly), .012, -.012, 0); chest.scale.set(1.65, .62, .74);
      const eye = new THREE.SphereGeometry(.0065, 8, 6);
      const head = at(group(new THREE.Mesh(new THREE.SphereGeometry(.031, 14, 10), back), at(new THREE.Mesh(new THREE.ConeGeometry(.011, .034, 8).rotateZ(-Math.PI / 2), smooth(NAT.sun, .5)), .042, -.004, 0),
        at(new THREE.Mesh(eye, dark), .02, .008, .022), at(new THREE.Mesh(eye, dark), .02, .008, -.022)), .085, .02, 0);
      const tail = at(group(new THREE.Mesh(plate([[0, .016], [-.07, .035], [-.06, 0], [-.07, -.035], [0, -.016]]), back)), -.08, .004, 0);
      const wings = ([1, -1] as const).map(k => {
        const outer = at(group(new THREE.Mesh(plate([[.03, 0], [.012, .08], [-.02, .135], [-.035, .09], [-.035, 0]], k), tips)), 0, 0, k * .11);
        const shoulder = at(group(new THREE.Mesh(plate([[.035, 0], [.03, .11], [-.035, .11], [-.045, 0]], k), back), outer), .005, .022, k * .025);
        return [shoulder, outer, k] as const;
      });
      const bird = group(body, chest, head, tail, ...wings.map(w => w[0]));
      bird.rotation.order = 'YXZ'; bird.scale.setScalar(1.3); // yaw, then roll about the body axis, then pitch
      // The bird crosses the whole scene: a long oval over world x ∈ ±A (the floor is ±9, the overview shows about ±4.5), so it turns
      // round off-screen; the toy's spot only sets its lane (z). Path time is eased (fast at the ends, slower over the book).
      // Near the book (centred at the origin, |x| < 1.7, |z| < .55) each pass swings round it: the near pass well in front (seen from
      // the camera, a bird 2+ up in front of the book would sit right over the pages); the far pass just behind, where the default sun
      // (az 230°, el 48°: shadow ≈ .58·height toward +z) sweeps its shadow across the pages while the bird itself stays clear of them.
      const H = num(p.height, 2.2), A = 8, B = 1.5, ph = Math.random() * Math.PI * 2, dir = Math.random() < .5 ? 1 : -1; // own beat and direction per bird
      const ease = (a: number, b: number, x: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
      const lane = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
      const behind = -Math.max(1, .58 * H);
      const path = (u: number): [number, number] => {
        const x = A * Math.sin(u), z = lane.z + B * Math.cos(u), w = 1 - ease(1.5, 6, Math.abs(x)); // wide blend = gentle arc round the book
        return [x, z + w * ((Math.cos(u) > 0 ? Math.max(z, 2.6) : behind) - z)];
      };
      const tick = (t: number) => {
        g.updateWorldMatrix(true, false); lane.setFromMatrixPosition(g.matrixWorld);
        const v = dir * t * .32 + ph, u = v - .25 * Math.sin(2 * v), h = .01 * dir;
        const [x0, z0] = path(u - h), [x, z] = path(u), [x2, z2] = path(u + h); // finite differences along the direction of travel
        const dx = (x2 - x0) / (2 * h * dir), dz = (z2 - z0) / (2 * h * dir), ddx = (x2 - 2 * x + x0) / (h * h), ddz = (z2 - 2 * z + z0) / (h * h);
        const turn = (dz * ddx - dx * ddz) / (dx * dx + dz * dz), climb = dir * Math.cos(2 * u + 1); // heading rate (per path unit) and climb sign
        const roll = -.7 * Math.tanh(turn * .4), flap = ease(-.15, .25, climb), f = t * 10 + ph, beat = Math.sin(f);
        // world → this group's space (toy x / rotation / scale / hop undone)
        bird.position.set(x, H + .25 * Math.sin(2 * u + 1) - .012 * flap * beat, z); g.worldToLocal(bird.position);
        const yaw = Math.atan2(-dz, dx) - e.setFromQuaternion(g.getWorldQuaternion(q), 'YXZ').y;
        bird.rotation.set(roll, yaw, Math.atan2(.5 * climb, Math.hypot(dx, dz))); // pitch follows the climb
        head.rotation.x = -roll * .7; tail.rotation.x = -roll * .4;
        const wUp = flap * (.1 + .7 * beat) + (1 - flap) * .08, tip = flap * .55 * Math.sin(f - 1) - (1 - flap) * .04, sweep = flap * .25 * (1 + Math.cos(f));
        for (const [shoulder, outer, k] of wings) { shoulder.rotation.x = -k * wUp; outer.rotation.set(-k * tip, -k * sweep, 0); }
      };
      const g = group(bird); g.userData.tick = tick; tick(0);
      return g;
    } }),
};
export default toys;

const T = (type: string, x: number, z: number, ry = 0, extra: { y?: number; props?: ToyProps } = {}): Toy =>
  ({ id: uid('t'), type, x, z, y: 0, ry, s: 1, ...extra, props: { ...toys[type]!.props, ...(extra.props || {}) } });
/** ~18 toys round the book (|x| > 1.9 or |z| > .95), on the near bank; the canoe and a stone crossing in the river. */
export function defaultToys(): Toy[] {
  return [
    T('pine', -3.7, -1.65, 0, { props: { height: 1.8 } }), T('pine', -4.4, -.35, 1, { props: { height: 1.25, g1: NAT.moss, g2: NAT.leaf } }),
    T('pine', 4.2, -1.7, .4, { props: { height: 2 } }), T('pine', 4.55, .5, 2, { props: { height: 1.4 } }),
    T('tent', -2.95, .45, .5), T('campfire', -2.5, 1.5), T('log', -1.55, 1.5, .3), T('log', -3.45, 1.55, -1.2, { props: { bark: '#7a5a3a' } }),
    T('mushroom', 1.2, 1.35), T('mushroom', 2.35, -.95, 0, { props: { cap: NAT.sun } }), T('mushroom', -1.25, -1.5, 0, { props: { cap: '#d9782e' } }), T('mushroom', 1.45, 1.6, 1),
    T('signpost', 2.75, 1.2, -.4), T('birdhouse', 3.25, -.45, -.6), T('fox', 2.3, .35, 2.6),
    T('stones', 2.6, -2.0, .3), T('stones', 1.5, RIVER, Math.PI / 2, { props: { color: '#8c8f80' } }),
    T('canoe', -.6, RIVER, .12), T('fish', 3.0, RIVER), T('birds', 2.9, -.1),
  ];
}
/** A random spot on the grass round the book (never on the book, never in the river). */
export const randomSpot = (): [number, number] => { const a = Math.random() * Math.PI * 2, r = 2.2 + Math.random() * 1.4; return [Math.cos(a) * r * 1.3, Math.sin(a) * r * .58]; }; // .58: ≥ .577 keeps r = 2.2 off the book at every angle, ≤ .583 keeps r = 3.6 out of the water
