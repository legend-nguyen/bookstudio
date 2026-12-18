// Theme contract, checked for every registered (non coming-soon) theme.
import * as THREE from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { parseDoc, type Surface } from '@bs/shared';
import { newPage } from '../apps/web/src/core/templates';
import { THEMES } from '../apps/web/src/themes';
import type { Theme } from '../apps/web/src/themes/types';
import { stubCtx } from './stubCtx';

// mkCanvas needs document.createElement('canvas') in node
beforeAll(() => vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => stubCtx(), toDataURL: () => '' }) }));

const themes = Object.values(THEMES).filter((t): t is Theme => !t.comingSoon);

describe.each(themes.map(t => [t.key, t] as const))('theme %s', (key, th) => {
  const ownAssets = (pg: Surface) => {
    if (pg.bg.type === 'preset') expect(th.backgrounds, pg.bg.name).toHaveProperty([pg.bg.name]);
    for (const e of pg.elements) {
      if (e.type === 'sticker') expect(th.stickers, e.shape).toHaveProperty([e.shape]);
      if (e.type === 'image' && e.src.startsWith('art:')) expect(th.arts, e.src).toHaveProperty([e.src.slice(4)]);
    }
  };
  it('has every required part', () => {
    for (const k of ['name', 'tagline', 'preview', 'palette', 'swatches', 'ui', 'camera', 'buildEnvironment', 'toys', 'defaultToys', 'randomSpot', 'backgrounds', 'arts', 'stickers', 'defaultDoc', 'music'] as const) expect(th[k], k).toBeTruthy();
    expect(th.backgrounds.paper).toBeTruthy(); expect(th.backgrounds.endpaper).toBeTruthy();
  });

  it('defaultDoc passes parseDoc and uses only this theme\'s assets', () => {
    const doc = parseDoc(JSON.parse(JSON.stringify(th.defaultDoc(th))));
    expect(doc.theme).toBe(key);
    [doc.cover, ...doc.pages].forEach(ownAssets);
    if (th.variants) expect(th.variants.map(v => v.key)).toContain(doc.scene.variant ?? th.variants[0]!.key);
  });

  it('its own page templates parse and use only this theme\'s assets', () => {
    const doc = th.defaultDoc(th); doc.pages = (th.templates ?? []).map(tp => newPage(th, tp.key));
    parseDoc(JSON.parse(JSON.stringify(doc))).pages.forEach(ownAssets);
  });

  it('every toy builds from its default props and its fields name real props', () => {
    for (const [type, def] of Object.entries(th.toys)) {
      expect(def.build({ ...def.props })).toBeInstanceOf(THREE.Group);
      for (const [f] of def.fields) expect(def.props, `${type}.${f}`).toHaveProperty([f]);
    }
  });

  it('default toys are known and stay off the book; randomSpot too', () => {
    const off = (x: number, z: number) => Math.abs(x) > 1.9 || Math.abs(z) > .95;
    for (const t of th.defaultToys()) { expect(th.toys, t.type).toHaveProperty([t.type]); expect(off(t.x, t.z), `${t.type} @ ${t.x},${t.z}`).toBe(true); }
    for (let i = 0; i < 200; i++) { const [x, z] = th.randomSpot(); expect(off(x, z)).toBe(true); }
  });

  it('backgrounds, arts and stickers draw without throwing', () => {
    const c = stubCtx();
    for (const b of Object.values(th.backgrounds)) b.draw(c, 1024, 640, 1.5);
    for (const a of Object.values(th.arts)) a.draw(c, 980, 596, 1.5);
    for (const s of Object.values(th.stickers)) s.draw(c, 120, 120, '#f00', undefined, 1.5);
  });
});

it('sea crab scuttles within its range and raises its claws in the threat window', () => {
  const crab = (THEMES.sea as Theme).toys.crab!, g = crab.build({ ...crab.props }), tick = g.userData.tick as (t: number) => void;
  const rig = g.children[0]!, arm = rig.children[0]!.children.find(o => o.children.length === 4)!; // torso → first claw arm
  for (let t = 0; t < 16; t += .05) { tick(t); expect(Math.abs(rig.position.x)).toBeLessThanOrEqual(.3 + 1e-9); }
  tick(1); const rest = arm.rotation.x; tick(3.75); expect(arm.rotation.x).toBeLessThan(rest - 1);
});

it('winter variants swap only their own objects (room kept) and dispose what they remove', () => {
  const scene = new THREE.Scene(), env = (THEMES.winter as Theme).buildEnvironment(scene, {} as THREE.WebGLRenderer), room = [...scene.children];
  const variant = () => scene.children.filter(o => !room.includes(o));
  env.setVariant!(undefined); const xmas = variant(); expect(xmas).toHaveLength(1);
  let disposed = 0; xmas[0]!.traverse(o => (o as THREE.Mesh).geometry?.addEventListener('dispose', () => disposed++));
  env.setVariant!('winter'); env.update(.016, 1, false, true);
  expect(scene.children.slice(0, room.length)).toEqual(room); expect(variant()).toHaveLength(1); expect(variant()[0]).not.toBe(xmas[0]); expect(disposed).toBeGreaterThan(0);
  const w = variant()[0]; env.setVariant!('winter'); expect(variant()[0]).toBe(w); // same key: no rebuild
  env.setVariant!('christmas'); env.update(.016, 2, false, true); expect(variant()).toHaveLength(1);
  env.dispose(); expect(scene.children).toHaveLength(0);
});

it('tet variants rebuild only the big tree, the blossom toy follows the variant, petals freeze when paused', () => {
  const th = THEMES.tet as Theme, scene = new THREE.Scene(), env = th.buildEnvironment(scene, {} as THREE.WebGLRenderer), room = [...scene.children];
  const variant = () => scene.children.filter(o => !room.includes(o));
  const toy = th.toys.blossom!.build({ ...th.toys.blossom!.props }), tick = toy.userData.tick as () => void, flowers = toy.children.find(o => o instanceof THREE.InstancedMesh)!;
  const col = () => { const c = new THREE.Color(); flowers.getColorAt(0, c); return c.getHexString(); };
  env.setVariant!(undefined); tick(); const mai = col(), tree = variant()[0];
  env.setVariant!('dao'); tick(); expect(col()).not.toBe(mai); expect(variant()).toHaveLength(1); expect(variant()[0]).not.toBe(tree);
  expect(scene.children.slice(0, room.length)).toEqual(room);
  const petals = room.find(o => o instanceof THREE.InstancedMesh)!, m = () => Array.from(petals.instanceMatrix.array);
  env.update(.016, 1, false, true); const a = m(); env.update(.016, 2, true, true); expect(m()).toEqual(a); env.update(.016, 2, false, true); expect(m()).not.toEqual(a);
  env.dispose(); expect(scene.children).toHaveLength(0);
});
