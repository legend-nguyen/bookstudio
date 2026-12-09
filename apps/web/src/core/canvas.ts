// Canvas helpers from legacy/src/core/util.js.
export type Ctx2D = CanvasRenderingContext2D;
export const mkCanvas = (w: number, h: number): [HTMLCanvasElement, Ctx2D] => {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'); if (!x) throw new Error('Canvas 2D không khả dụng');
  return [c, x];
};
export const rrect = (c: Ctx2D, x: number, y: number, w: number, h: number, r?: number) => { w = Math.max(0, w); h = Math.max(0, h); c.beginPath(); c.roundRect(x, y, w, h, Math.max(0, Math.min(r || 0, w / 2, h / 2))); };
