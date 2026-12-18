// Photo framing maths (phase 19): which part of the image a frame shows, and the crop-mode gestures. Pure.
import { clamp, type ImageCrop, type ImageElement } from '@bs/shared';

/** Source rectangle (image px) drawn into the destination rectangle (frame-local units). */
export interface Placement { sx: number; sy: number; sw: number; sh: number; dx: number; dy: number; dw: number; dh: number }
export const ZOOM_MIN = 1, ZOOM_MAX = 5;

/** contain: the whole image centred. cover: the frame always full; crop (zoom × cover, centre cx/cy) wins over the older posX/posY. */
export function placement(iw: number, ih: number, w: number, h: number, fit: 'cover' | 'contain' = 'cover', crop?: ImageCrop, px = .5, py = .5): Placement {
  if (fit === 'contain') { const k = Math.min(w / iw, h / ih), dw = iw * k, dh = ih * k; return { sx: 0, sy: 0, sw: iw, sh: ih, dx: (w - dw) / 2, dy: (h - dh) / 2, dw, dh }; }
  const k = Math.max(w / iw, h / ih) * clamp(crop?.zoom ?? 1, ZOOM_MIN, ZOOM_MAX), sw = Math.min(iw, w / k), sh = Math.min(ih, h / k);
  const sx = crop ? clamp(crop.cx * iw - sw / 2, 0, iw - sw) : (iw - sw) * px, sy = crop ? clamp(crop.cy * ih - sh / 2, 0, ih - sh) : (ih - sh) * py;
  return { sx, sy, sw, sh, dx: 0, dy: 0, dw: w, dh: h };
}
/** Element → placement for an image of iw × ih. */
export const placeEl = (el: Pick<ImageElement, 'w' | 'h' | 'fit' | 'crop' | 'posX' | 'posY'>, iw: number, ih: number, w = el.w, h = el.h) =>
  placement(iw, ih, w, h, el.fit, el.crop, el.posX, el.posY);

/** The image variant a frame needs: the 320 px thumb only when the frame (× crop zoom) is ≤ 320 canvas px on both sides. */
export const imageVariant = (w: number, h: number, scale: number, zoom = 1, thumbPx = 320) => (Math.max(w, h) * scale * zoom <= thumbPx ? 'thumb' : 'full');

/** What a frame shows now, as a crop (crop mode starts here, so entering it never moves the picture). */
export function cropOf(p: Placement, iw: number, ih: number, zoom: number): ImageCrop { return { zoom, cx: (p.sx + p.sw / 2) / iw, cy: (p.sy + p.sh / 2) / ih }; }

/** A drag of (dx, dy) page units on an element rotated `rot`° → the same drag in the frame's own axes. */
export function toLocal(dx: number, dy: number, rot: number) {
  const a = rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
  return { x: dx * c + dy * s, y: -dx * s + dy * c };
}
const snap = (v: number) => (Math.abs(v - .5) < .02 ? .5 : v);
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
/** Clamped to what the frame can show (centre within reach, zoom 1–5), snapped to the middle within 2 %, rounded for the JSON. */
export function clampCrop(c: ImageCrop, iw: number, ih: number, w: number, h: number): ImageCrop {
  const zoom = r4(clamp(c.zoom, ZOOM_MIN, ZOOM_MAX)), p = placement(iw, ih, w, h, 'cover', { zoom, cx: snap(c.cx), cy: snap(c.cy) });
  return { zoom, cx: r4((p.sx + p.sw / 2) / iw), cy: r4((p.sy + p.sh / 2) / ih) };
}
/** Moving the picture by (x, y) frame units (drag right = the picture follows the pointer, so the view moves left). */
export function panCrop(c: ImageCrop, x: number, y: number, iw: number, ih: number, w: number, h: number): ImageCrop {
  const p = placement(iw, ih, w, h, 'cover', c), k = w / p.sw;
  return clampCrop({ zoom: c.zoom, cx: (p.sx + p.sw / 2 - x / k) / iw, cy: (p.sy + p.sh / 2 - y / k) / ih }, iw, ih, w, h);
}
/** Zoom to `zoom`, keeping the image point under frame position (fx, fy) where it is. */
export function zoomCrop(c: ImageCrop, zoom: number, fx: number, fy: number, iw: number, ih: number, w: number, h: number): ImageCrop {
  const p = placement(iw, ih, w, h, 'cover', c), u = p.sx + fx * p.sw / w, v = p.sy + fy * p.sh / h;
  const z = clamp(zoom, ZOOM_MIN, ZOOM_MAX), q = placement(iw, ih, w, h, 'cover', { zoom: z, cx: .5, cy: .5 });
  return clampCrop({ zoom: z, cx: (u - fx * q.sw / w + q.sw / 2) / iw, cy: (v - fy * q.sh / h + q.sh / 2) / ih }, iw, ih, w, h);
}
