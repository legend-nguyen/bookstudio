// Minimal CanvasRenderingContext2D for node tests: every method is a no-op, properties are stored,
// measureText = 10px per character so line breaks are predictable.
import type { Ctx2D } from '../apps/web/src/core/canvas';

const GRAD = { addColorStop() {} };
export function stubCtx(w = 1024, h = 640): Ctx2D {
  const state: Record<string | symbol, unknown> = {
    globalAlpha: 1, canvas: { width: w, height: h },
    measureText: (s: string) => ({ width: s.length * 10 }),
  };
  return new Proxy(state, {
    get: (t, k) => (k in t ? t[k] : () => GRAD), // createLinearGradient etc. get something with addColorStop
    set: (t, k, v) => { t[k] = v; return true; },
  }) as unknown as Ctx2D;
}
