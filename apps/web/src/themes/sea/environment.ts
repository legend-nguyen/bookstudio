// Sea environment: sand beach, shallow animated water at the far edge (−z), sky gradient, high sun with a dappled glint, gulls.
import * as THREE from 'three';
import { seeded } from '@bs/shared';
import { mkCanvas } from '../../core/canvas';
import { disposeTree } from '../../core/dispose';
import type { Environment } from '../types';
import { SEA, tex } from './palette';

/** z of the waterline; toys stay on the +z side of it (toys.ts). */
export const SHORE = -2.4;

export function buildEnvironment(scene: THREE.Scene): Environment {
  const rnd = seeded(17), rr = (a: number, b: number) => a + (b - a) * rnd();
  const added: THREE.Object3D[] = [];
  const add = (...o: THREE.Object3D[]) => { scene.add(...o); added.push(...o); };

  // sky gradient behind everything; fog fades the far sand/water into it
  const [sc, sx] = mkCanvas(2, 512), sg = sx.createLinearGradient(0, 0, 0, 512);
  sg.addColorStop(0, '#4fbde9'); sg.addColorStop(.55, '#a6e0f4'); sg.addColorStop(1, '#bfe9f5');
  sx.fillStyle = sg; sx.fillRect(0, 0, 2, 512);
  const sky = tex(sc);
  scene.background = sky; scene.fog = new THREE.Fog('#bfe9f5', 11, 24);

  // floor: warm sand painted in code (canvas row = (z + FLOOR/2) * S, same mapping as playroom)
  const FLOOR = 18, FPX = 2048, S = FPX / FLOOR, shoreY = (SHORE + FLOOR / 2) * S;
  const [fc, fx] = mkCanvas(FPX, FPX);
  fx.fillStyle = SEA.sand; fx.fillRect(0, 0, FPX, FPX);
  for (let i = 0; i < 45000; i++) { fx.fillStyle = `hsla(${rr(32, 44)},${rr(45, 70)}%,${rr(62, 90)}%,${rr(.25, .6)})`; fx.fillRect(rr(0, FPX), rr(0, FPX), rr(1, 3.2), rr(1, 3.2)); }
  // wind ripples: dark trough + light crest
  for (let y = shoreY + 30; y < FPX; y += rr(16, 30)) {
    const f = rr(.004, .01), ph = rr(0, 6), amp = rr(3, 9);
    for (const [dy, col] of [[0, 'rgba(160,110,55,.10)'], [4, 'rgba(255,248,230,.16)']] as const) {
      fx.strokeStyle = col; fx.lineWidth = rr(2, 3.5); fx.beginPath();
      for (let x = 0; x <= FPX; x += 16) fx.lineTo(x, y + dy + Math.sin(x * f + ph) * amp + Math.sin(x * f * 3.1) * 2);
      fx.stroke();
    }
  }
  // wet sand towards (and under) the water
  const wg = fx.createLinearGradient(0, shoreY - 40, 0, shoreY + 140);
  wg.addColorStop(0, 'rgba(120,85,40,.42)'); wg.addColorStop(.3, 'rgba(140,100,50,.28)'); wg.addColorStop(1, 'rgba(140,100,50,0)');
  fx.fillStyle = wg; fx.fillRect(0, shoreY - 40, FPX, 180);
  fx.fillStyle = 'rgba(110,80,40,.42)'; fx.fillRect(0, 0, FPX, shoreY - 40);
  // tiny shells and pebbles
  for (let i = 0; i < 220; i++) {
    const x = rr(0, FPX), y = rr(shoreY + 20, FPX), s = rr(2.5, 7);
    fx.save(); fx.translate(x, y); fx.rotate(rr(0, 6.3));
    fx.fillStyle = ['#fff7ee', '#ffd9cc', '#f7e9d0', '#e8d2b5', '#ffffff'][i % 5]!;
    if (i % 3) { fx.beginPath(); fx.moveTo(0, s * .4); fx.arc(0, 0, s, Math.PI * 1.1, Math.PI * 1.9); fx.closePath(); fx.fill();
      fx.strokeStyle = 'rgba(150,100,70,.35)'; fx.lineWidth = .8; for (let k = -2; k <= 2; k++) { fx.beginPath(); fx.moveTo(0, s * .4); fx.lineTo(k * s * .35, -s * .85); fx.stroke(); } }
    else { fx.beginPath(); fx.ellipse(0, 0, s * .6, s * .4, 0, 0, 7); fx.fill(); }
    fx.restore();
  }
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(FLOOR, FLOOR).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: tex(fc), roughness: .95 }));
  floor.receiveShadow = true; add(floor);

  // shallow water: low-segment grid displaced on the CPU; uv.v = 0 at the shore
  const WW = 30, WD = 10, wcols = 60, wrows = 20;
  const wgeo = new THREE.PlaneGeometry(WW, WD, wcols, wrows).rotateX(-Math.PI / 2).translate(0, 0, SHORE - WD / 2);
  const wpos = wgeo.attributes.position as THREE.BufferAttribute, wbase = Float32Array.from(wpos.array as Float32Array);
  const [cc, cx] = mkCanvas(4, 256), cg = cx.createLinearGradient(0, 0, 0, 256);
  cg.addColorStop(0, SEA.deep); cg.addColorStop(.55, SEA.ocean); cg.addColorStop(.92, '#7fe0e6'); cg.addColorStop(1, '#a9f0ea');
  cx.fillStyle = cg; cx.fillRect(0, 0, 4, 256);
  const [ac, ax] = mkCanvas(4, 256), ag = ax.createLinearGradient(0, 0, 0, 256);
  ag.addColorStop(0, '#f2f2f2'); ag.addColorStop(.7, '#b0b0b0'); ag.addColorStop(1, '#3a3a3a');
  ax.fillStyle = ag; ax.fillRect(0, 0, 4, 256);
  const water = new THREE.Mesh(wgeo, new THREE.MeshPhysicalMaterial({ map: tex(cc), alphaMap: tex(ac), transparent: true, roughness: .07, clearcoat: 1, clearcoatRoughness: .05, depthWrite: false }));
  water.receiveShadow = true; water.renderOrder = 1; add(water);

  // foam line where water meets sand
  const [oc, ox] = mkCanvas(1024, 64);
  for (let i = 0; i < 900; i++) { const y = 32 + (rnd() + rnd() + rnd() - 1.5) * 18; ox.fillStyle = `rgba(255,255,255,${rr(.25, .8) * (1 - Math.abs(y - 32) / 34)})`; ox.beginPath(); ox.arc(rr(0, 1024), y, rr(1.5, 5), 0, 7); ox.fill(); }
  const foamTex = tex(oc); foamTex.wrapS = THREE.RepeatWrapping; foamTex.repeat.x = 4;
  const foam = new THREE.Mesh(new THREE.PlaneGeometry(WW, .45).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: foamTex, transparent: true, opacity: .9, depthWrite: false }));
  foam.position.set(0, .03, SHORE); foam.renderOrder = 2; add(foam);

  // light: bright sky dome + high sun
  add(new THREE.HemisphereLight('#e2f6ff', SEA.sand, 1.1));
  const sunDir = new THREE.Vector3();
  const sun = new THREE.DirectionalLight('#fff0d4', 2.9);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 45 });
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.015;
  add(sun, sun.target);

  // dappled sun glint on the sand (replaces playroom's window patch), placed on the sun side of the book
  const [gc, gx] = mkCanvas(256, 256);
  for (let i = 0; i < 26; i++) {
    const a = rr(0, 6.3), d = Math.sqrt(rnd()) * 80, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, r = rr(14, 40) * (1 - d / 140);
    const rg = gx.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, 'rgba(255,246,214,.55)'); rg.addColorStop(1, 'rgba(255,246,214,0)');
    gx.fillStyle = rg; gx.beginPath(); gx.arc(x, y, r, 0, 7); gx.fill();
  }
  const glintMat = new THREE.MeshBasicMaterial({ map: tex(gc), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
  const glint = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2).rotateX(-Math.PI / 2), glintMat);
  glint.renderOrder = 1; add(glint);
  let glintBase = .5;

  // seagulls gliding in slow circles (the theme's "motes")
  const wing = new THREE.BufferGeometry();
  wing.setAttribute('position', new THREE.Float32BufferAttribute([.07, 0, 0, -.07, 0, 0, .03, 0, .2, -.06, 0, .2, -.12, .02, .42], 3));
  const ink = new THREE.Color('#4a5560'), wht = new THREE.Color('#ffffff');
  wing.setAttribute('color', new THREE.Float32BufferAttribute([...wht.toArray(), ...wht.toArray(), ...wht.toArray(), ...wht.toArray(), ...ink.toArray()], 3));
  wing.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]); wing.computeVertexNormals();
  const wingMat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true, roughness: .8 });
  const bodyGeo = new THREE.SphereGeometry(.05, 10, 6), bodyMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: .7 });
  const gulls = ([[-2.2, 3.1, -3.4, 1.6, .22], [2.4, 3.6, -2.8, 2.1, -.17], [.2, 4.2, -4.6, 2.6, .13], [-4.2, 3.4, -1.2, 1.3, -.25], [4.0, 2.9, -4.2, 1.8, .2]] as const)
    .map(([cx, cy, cz, r, w], i) => {
      const g = new THREE.Group(), body = new THREE.Mesh(bodyGeo, bodyMat); body.scale.set(2.4, .8, 1);
      const L = new THREE.Mesh(wing, wingMat), R = new THREE.Mesh(wing, wingMat); R.scale.z = -1;
      g.add(body, L, R); g.scale.setScalar(1.3); g.traverse(o => { o.castShadow = true; }); add(g);
      return { g, L, R, cx, cy, cz, r, w, ph: i * 1.9 };
    });

  function setSun(az = 220, el = 62, intensity = 1) {
    const a = az * Math.PI / 180, e = el * Math.PI / 180;
    sunDir.set(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)).normalize();
    sun.position.copy(sunDir).multiplyScalar(22); sun.intensity = 2.9 * intensity;
    const h = Math.hypot(sunDir.x, sunDir.z) || 1;
    glint.position.set(sunDir.x / h * 2.6, .006, Math.max(SHORE + 1.4, sunDir.z / h * 1.6));
    glintBase = .45 * intensity * (.4 + .6 * Math.sin(e));
    glintMat.opacity = glintBase;
  }
  setSun();

  const pose = (t: number) => {
    const swash = Math.sin(t * .8) * .16;
    for (let i = 0; i < wpos.count; i++) {
      const x = wbase[i * 3]!, z0 = wbase[i * 3 + 2]!, f = (SHORE - z0) / WD, edge = Math.pow(1 - f, 8);
      const z = z0 + edge * swash;
      wpos.setXYZ(i, x, .012 + (.012 + .03 * Math.min(1, f * 4)) * (Math.sin(x * 1.1 + t * 1.3) * .6 + Math.sin(z * 1.9 - t * 1.7 + x * .3) * .4), z);
    }
    wpos.needsUpdate = true; wgeo.computeVertexNormals();
    foam.position.z = SHORE + swash; foamTex.offset.x = t * .006;
    glint.rotation.y = t * .05; glintMat.opacity = glintBase * (.8 + .2 * Math.sin(t * 2.3));
    gulls.forEach(q => {
      const a = q.ph + t * q.w, vx = -Math.sin(a) * Math.sign(q.w), vz = Math.cos(a) * Math.sign(q.w);
      q.g.position.set(q.cx + Math.cos(a) * q.r, q.cy + Math.sin(t * .7 + q.ph) * .15, q.cz + Math.sin(a) * q.r);
      q.g.rotation.set(0, Math.atan2(-vz, vx), 0); q.g.rotateX(-Math.sign(q.w) * .25);
      const flap = Math.max(0, Math.sin(t * .6 + q.ph)) * Math.sin(t * 9 + q.ph) * .55 + .12;
      q.L.rotation.x = -flap; q.R.rotation.x = flap; // positive flap = tips up (R is mirrored)
    });
  };
  pose(0);
  return {
    floor, setSun,
    update(_dt, elapsed, paused, motesOn) {
      gulls.forEach(q => { q.g.visible = motesOn; });
      if (!paused) pose(elapsed);
    },
    dispose() {
      added.forEach(o => { scene.remove(o); disposeTree(o); });
      sky.dispose(); scene.background = null; scene.fog = null;
    },
  };
}
