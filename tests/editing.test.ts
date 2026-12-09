import { expect, it } from 'vitest';
import { PX, PY, toLocal, type ShapeElement } from '@bs/shared';
import { moveBox, resizeBox, rotateTo } from '../apps/web/src/core/editing/math';
import { parseSpec } from '../apps/web/src/core/editing/controller';

const el = (o: Partial<ShapeElement>): ShapeElement => ({ id: 'e', type: 'shape', x: 100, y: 100, w: 200, h: 40, rot: 0, opacity: 1, anim: 'none', kind: 'rect', fill: '#000', radius: 0, stroke: '#000', strokeW: 0, ...o });

it('moveBox snaps the centre to the page centre and reports the guide', () => {
  const o = el({});
  const r = moveBox(o, PX / 2 - 100 + 5, 250, [o], PX, PY, 7);
  expect(r.x).toBe(412); expect(r.guides.v).toBe(PX / 2); expect(r.guides.h).toBeNull();
  const far = moveBox(o, 450, 250, [o], PX, PY, 7);
  expect(far.x).toBe(450); expect(far.guides.v).toBeNull();
});

it('moveBox snaps to other elements edges, ignores hidden ones, and Alt (thr null) disables snapping', () => {
  const o = el({}), other = el({ id: 'o', x: 600, y: 50, w: 100, h: 100 });
  expect(moveBox(o, 403, 47, [o, other], PX, PY, 7)).toMatchObject({ x: 400, y: 50, guides: { v: 600, h: 50 } }); // right edge → other.x
  other.hidden = true;
  expect(moveBox(o, 403, 47, [o, other], PX, PY, 7).guides.v).toBeNull();
  expect(moveBox(o, 509.6, 3, [o], PX, PY, null)).toEqual({ x: 510, y: 3, guides: { v: null, h: null } });
});

it('rotateTo: straight up = 0°, Shift = 15° steps, soft snap within 4°', () => {
  const o = el({}); // centre (200,120)
  expect(rotateTo(o, 200, 0, false)).toBe(0);
  expect(rotateTo(o, 400, 120, false)).toBe(90);
  expect(rotateTo(o, 200 + 100, 120 - 100 * Math.tan(Math.PI / 2 - 0.06), false)).toBe(0);      // ~3.4° → 0
  const a = rotateTo(o, 200 + 100, 120 - 100 / Math.tan(22 * Math.PI / 180), false);              // 22°
  expect(a).toBeCloseTo(22, 0);
  expect(rotateTo(o, 200 + 100, 120 - 100 / Math.tan(22 * Math.PI / 180), true)).toBe(15);
  expect(rotateTo(o, 0, 120, false)).toBe(-90);
});

it('resizeBox: unrotated corner keeps the opposite corner, min 16 px', () => {
  const o = el({});
  expect(resizeBox(o, 'se', 350, 200, false)).toEqual({ x: 100, y: 100, w: 250, h: 100 });
  expect(resizeBox(o, 'nw', 50, 80, false)).toEqual({ x: 50, y: 80, w: 250, h: 60 });
  expect(resizeBox(o, 'e', 0, 999, false)).toEqual({ x: 100, y: 100, w: 16, h: 40 });
});

it('resizeBox: keepRatio on corners only', () => {
  const o = el({});
  expect(resizeBox(o, 'se', 500, 120, true)).toEqual({ x: 100, y: 100, w: 400, h: 80 });
  expect(resizeBox(o, 'e', 500, 120, true)).toEqual({ x: 100, y: 100, w: 400, h: 40 });
});

it('resizeBox in a rotated frame keeps the opposite edge fixed in world space', () => {
  const o = el({ rot: 30 });
  // world position of the local west-edge midpoint before
  const wpt = (b: { x: number; y: number; w: number; h: number }, lx: number, ly: number) => {
    const a = 30 * Math.PI / 180, cx = b.x + b.w / 2, cy = b.y + b.h / 2, dx = lx - b.w / 2, dy = ly - b.h / 2;
    return [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)];
  };
  const before = wpt(o, 0, o.h / 2);
  const [px, py] = wpt(o, 300, o.h / 2); // pull the east handle 100 px further along the local x axis
  const r = resizeBox(o, 'e', px!, py!, false);
  expect(r.w).toBe(300); expect(r.h).toBe(40);
  const after = wpt(r, 0, r.h / 2);
  expect(after[0]).toBeCloseTo(before[0]!, 0); expect(after[1]).toBeCloseTo(before[1]!, 0);
  expect(toLocal({ ...r, rot: 30 }, px!, py!)[0]).toBeCloseTo(300, 0);
});

it('parseSpec accepts toolbox payloads and rejects foreign drops', () => {
  expect(parseSpec('{"kind":"sticker","o":{"shape":"star","color":"#fff"}}')).toEqual({ kind: 'sticker', o: { shape: 'star', color: '#fff' } });
  expect(parseSpec('{"kind":"script"}')).toBeNull();
  expect(parseSpec('')).toBeNull();
  expect(parseSpec('{"kind":"image","o":{"src":1}}')).toBeNull();
});
