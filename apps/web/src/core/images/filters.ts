// Photo looks (phase 19) as plain per-pixel maths, so every browser shows the same picture (ctx.filter differs between
// engines and Safari ignores it on canvases). Pure: runs in the filter worker and in tests. Pixels are RGBA bytes.
import type { FilterPreset, ImageFilter } from '@bs/shared';

interface Look {
  /** saturation (0 = grey), warmth (+ red / − blue gain), S-curve amount (− flattens), faded blacks per channel r g b, film grain (0–255), vignette (0–1) */
  sat: number; warm: number; curve: number; fade: [number, number, number]; grain: number; vig: number;
}
const L = (o: Partial<Look>): Look => ({ sat: 1, warm: 0, curve: 0, fade: [0, 0, 0], grain: 0, vig: 0, ...o });
export const LOOKS: Record<FilterPreset, Look> = {
  none: L({}),
  film: L({ sat: .88, warm: .04, curve: .18, fade: [.05, .04, .06], grain: 14, vig: .22 }),
  vintage: L({ sat: .68, warm: .12, curve: .06, fade: [.1, .08, .14], vig: .35 }),
  bw: L({ sat: 0, curve: .28 }),
  warm: L({ sat: 1.06, warm: .1 }),
  cool: L({ sat: 1.02, warm: -.1 }),
  fade: L({ sat: .72, curve: -.12, fade: [.13, .13, .13] }),
  vivid: L({ sat: 1.4, curve: .14 }),
};
export const FILTER_LABELS: [FilterPreset, string][] = [['none', 'Gốc'], ['film', 'Film'], ['vintage', 'Vintage'], ['bw', 'Đen trắng'], ['warm', 'Ấm áp'], ['cool', 'Mát lạnh'], ['fade', 'Nhạt màu'], ['vivid', 'Rực rỡ']];
export const hasFilter = (f: ImageFilter | undefined): f is ImageFilter => !!f && f.preset !== 'none' && f.intensity > 0;

/** Tone curve of one channel as a 256-entry table: S-curve (monotonic for |a| ≤ 1), then faded blacks / softened whites. */
export function toneLut(curve: number, fade: number) {
  const t = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) { const x = i / 255, y = x - curve * Math.sin(2 * Math.PI * x) / (2 * Math.PI); t[i] = (fade + y * (1 - fade * 1.4)) * 255; }
  return t;
}
/** 3×3 colour matrix (row-major): saturation around Rec.709 luminance, then warmth as red/blue gains. */
export function colourMatrix(sat: number, warm: number) {
  const lr = .2126, lg = .7152, lb = .0722, a = 1 - sat, r = 1 + warm, b = 1 - warm;
  return [(lr * a + sat) * r, lg * a * r, lb * a * r, lr * a, lg * a + sat, lb * a, lr * a * b, lg * a * b, (lb * a + sat) * b];
}
/** Seeded PRNG (mulberry32): the grain is the same on every repaint and every device. */
export function rng(seed: number) {
  return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** In place: `preset` blended with the original by `intensity` (0 = untouched). */
export function filterPixels(px: Uint8ClampedArray, w: number, h: number, f: ImageFilter, seed = 1) {
  const k = Math.min(1, Math.max(0, f.intensity)), look = LOOKS[f.preset] ?? LOOKS.none; if (!k || look === LOOKS.none) return px;
  const m = colourMatrix(look.sat, look.warm), lut = look.fade.map(fd => toneLut(look.curve, fd)), [lr, lgn, lbl] = lut as [Uint8ClampedArray, Uint8ClampedArray, Uint8ClampedArray];
  const rand = rng(seed), cx = w / 2, cy = h / 2, g = look.grain, v = look.vig;
  for (let y = 0, i = 0; y < h; y++) {
    const ny = (y + .5 - cy) / cy;
    for (let x = 0; x < w; x++, i += 4) {
      const r = px[i]!, gr = px[i + 1]!, b = px[i + 2]!;
      let R = lr[Math.max(0, Math.min(255, Math.round(m[0]! * r + m[1]! * gr + m[2]! * b)))]!, G = lgn[Math.max(0, Math.min(255, Math.round(m[3]! * r + m[4]! * gr + m[5]! * b)))]!, B = lbl[Math.max(0, Math.min(255, Math.round(m[6]! * r + m[7]! * gr + m[8]! * b)))]!;
      if (v) { const nx = (x + .5 - cx) / cx, d = 1 - v * Math.min(1, (nx * nx + ny * ny) / 2); R *= d; G *= d; B *= d; }
      if (g) { const n = (rand() - .5) * g; R += n; G += n; B += n; }
      px[i] = r + (R - r) * k; px[i + 1] = gr + (G - gr) * k; px[i + 2] = b + (B - b) * k;
    }
  }
  return px;
}
