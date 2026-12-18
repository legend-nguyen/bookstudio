// View-mode helpers of phase 18: slideshow timing settings and the lightbox's photo list. Pure.
import type { Doc, Element, ImageElement, Page, SlideshowSettings, Surface, VideoElement, VoiceElement } from './types';
import { hitTest } from './geometry';
import { clamp } from './util';

export const SLIDESHOW_DEFAULTS: SlideshowSettings = { seconds: 6, cameraMotion: 'gentle', loop: false, startFromCover: true };
export const slideshowSettings = (doc: Doc): SlideshowSettings => ({ ...SLIDESHOW_DEFAULTS, ...doc.slideshow });

/** Seconds an open spread stays before the next turn: the longest of its pages' own times and the book's (clamped). */
export function spreadSeconds(doc: Doc, pages: readonly (Page | undefined)[]): number {
  const own = pages.map(p => (p?.slideSeconds ? clamp(p.slideSeconds, 2, 60) : 0));
  return Math.max(clamp(slideshowSettings(doc).seconds || 6, 2, 30), ...own);
}

/** A photo the visitor can open large: an uploaded/linked image (not an art:, not an empty frame) not opted out. */
export const isZoomable = (e: Element): e is ImageElement =>
  e.type === 'image' && !!e.src && !e.src.startsWith('art:') && e.zoomable !== false && !e.hidden;

/** Reading order on a surface: top-to-bottom in rows (~⅛ page tall), then left-to-right. */
const row = (e: Element) => Math.round((e.y + e.h / 2) / 80);
const reading = (a: Element, b: Element) => row(a) - row(b) || (a.x + a.w / 2) - (b.x + b.w / 2);
/** Every zoomable photo in reading order: cover, then pages. */
export function zoomableImages(doc: Doc): { surf: string; el: ImageElement }[] {
  return [doc.cover, ...doc.pages].flatMap(s => s.elements.filter(isZoomable).sort(reading).map(el => ({ surf: s.id, el })));
}

const isClip = (e: Element): e is VideoElement => e.type === 'video' && !!e.src && !e.hidden;
/** Phase 21b: the one clip that plays muted on the open surfaces (left page first): the first 'visible' clip in reading order. */
export function autoplayVideo(surfaces: readonly (Surface | undefined)[]): { surf: string; el: VideoElement } | null {
  for (const s of surfaces) { const el = s?.elements.filter(isClip).filter(e => e.autoplay !== 'click').sort(reading)[0]; if (el) return { surf: s!.id, el }; }
  return null;
}
/** The clip a view-mode click at (x, y) opens with sound (topmost, no link of its own). */
export function videoTarget(data: Surface, x: number, y: number): VideoElement | null {
  const h = hitTest(data, x, y);
  return h && !h.el.href && isClip(h.el) ? h.el : null;
}

/** The photo a view-mode click at (x, y) opens: only when it is the topmost element there and has no link of its own. */
export function zoomTarget(data: Surface, x: number, y: number): ImageElement | null {
  const h = hitTest(data, x, y);
  return h && !h.el.href && isZoomable(h.el) ? h.el : null;
}

/** The voice note a view-mode click at (x, y) plays instead of turning the page (phase 20a). */
export function voiceTarget(data: Surface, x: number, y: number): VoiceElement | null {
  const h = hitTest(data, x, y);
  return h && !h.el.href && h.el.type === 'voice' && h.el.src ? h.el : null;
}
