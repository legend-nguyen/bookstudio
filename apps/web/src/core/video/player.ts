// Phase 21b: the one clip playing muted on the open spread (the first 'visible' clip in reading order). Its frames go onto the
// page surface as a snapshot of the element's box (re-taken whenever Book repaints that page) + the current frame: renderPage
// never runs per frame, and only this surface's texture is re-uploaded, at ≤ 24 fps.
// shortcut: elements stacked above a playing clip are painted over while it plays; redraw them after the frame if a book needs that.
import { autoplayVideo, type VideoElement } from '@bs/shared';
import type { Book } from '../book';
import { mkCanvas } from '../canvas';
import { drawVideoBox, elTransform } from '../render';

const FRAME_MS = 1000 / 24 - 4, MAX_WAIT_MS = 30_000;
type Conn = { saveData?: boolean; effectiveType?: string };
/** Data saver / 2G: the poster and ▶ only (a click still opens the clip). */
export const lowData = (c: Conn | undefined = (navigator as Navigator & { connection?: Conn }).connection) => !!c?.saveData || /2g/.test(c?.effectiveType ?? '');

export interface PlayerHost { book: Book; url(ref: string): string; /** View mode, engine not paused, no lightbox. */ active(): boolean }
interface Cur { key: string; surf: string; el: VideoElement; v: HTMLVideoElement; snap: [HTMLCanvasElement, CanvasRenderingContext2D] | null; fresh: boolean; box: number[]; t0: number; prev: number; done: boolean; last: number; lastT: number }

export class VideoPlayer {
  private cur: Cur | null = null;
  private pick: { spread: number; doc: object; ver: number; want: ReturnType<typeof autoplayVideo>; key: string } | null = null; // clip choice of the open spread, until it or the doc changes
  constructor(private host: PlayerHost) { host.book.onPaint = this.onPaint; document.addEventListener('visibilitychange', this.sync); }

  /** The slideshow waits for one full play of the clip (at most 30 s from its start). */
  get busy() { const c = this.cur; return !!c && !c.done && performance.now() - c.t0 < MAX_WAIT_MS; }

  /** Per frame (cheap): start / stop to match what should play now. */
  sync = () => {
    const b = this.host.book;
    let p = this.pick;
    if (!(this.host.active() && !document.hidden && !b.isTurning() && !lowData())) p = this.pick = null;
    else if (!p || p.spread !== b.spread || p.doc !== b.doc || p.ver !== b.doc.version) {
      const want = autoplayVideo(b.visibleSurfaces().map(s => b.data(s.id)));
      p = this.pick = { spread: b.spread, doc: b.doc, ver: b.doc.version, want, key: want ? `${want.surf}|${want.el.id}|${want.el.src}` : '' };
    }
    const want = p?.want ?? null, key = p?.key ?? '';
    if (this.cur && this.cur.key !== key) this.stop();
    if (this.cur && want) { this.cur.el = want.el; this.cur.v.loop = want.el.loop; } // undo / server copy: same clip, new object
    else if (want) { const url = this.host.url(want.el.src); if (url) this.start(key, want.surf, want.el, url); }
  };

  private start(key: string, surf: string, el: VideoElement, url: string) {
    const v = document.createElement('video');
    v.muted = v.defaultMuted = v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'metadata'; v.crossOrigin = 'anonymous'; v.loop = el.loop;
    // WebKit pauses muted autoplay videos that are not rendered: keep it in the page, practically invisible
    v.setAttribute('aria-hidden', 'true'); v.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:.01;pointer-events:none;z-index:-1';
    this.host.book.videoSurf = surf;
    const c: Cur = this.cur = { key, surf, el, v, snap: null, fresh: false, box: [], t0: performance.now(), prev: 0, done: false, last: 0, lastT: -1 };
    // played once = ended, or a loop jumped back to the start; a broken clip holds nothing up
    v.addEventListener('timeupdate', () => { if (v.currentTime < c.prev - .5) c.done = true; c.prev = v.currentTime; });
    v.addEventListener('ended', () => { c.done = true; }); v.addEventListener('error', () => { c.done = true; });
    const step = () => {
      if (this.cur !== c) return;
      const now = performance.now();
      if (v.readyState >= 2 && now - c.last >= FRAME_MS && v.currentTime !== c.lastT) { c.last = now; c.lastT = v.currentTime; this.draw(c); }
      if ('requestVideoFrameCallback' in v) v.requestVideoFrameCallback(step); else requestAnimationFrame(step);
    };
    document.body.append(v); v.src = url; v.play().catch(() => { c.done = true; }); step();
  }
  /** Pauses and frees the decoder and the download; the page shows its poster again. */
  private stop() {
    const c = this.cur; if (!c) return; this.cur = null; this.host.book.videoSurf = null;
    c.v.pause(); c.v.removeAttribute('src'); c.v.load(); c.v.remove();
    if (c.snap) c.snap[0].width = 0;
    this.host.book.markDirty(c.surf);
  }
  dispose() { this.stop(); document.removeEventListener('visibilitychange', this.sync); this.host.book.onPaint = () => {}; }

  /** Book repainted the clip's page (poster included): keep that as the base, put the frame back at once (no poster flash). */
  private onPaint = (id: string) => {
    const c = this.cur; if (!c || id !== c.surf) return;
    c.fresh = false; if (c.v.readyState >= 2) this.draw(c);
  };
  private draw(c: Cur) {
    const s = this.host.book.surfaces.get(c.surf); if (!s) return;
    const g = s.ctx, el = c.el, k = s.k;
    if (!c.fresh) { // the element's box (rotation included) in canvas px, from the page as painted
      const a = (el.rot || 0) * Math.PI / 180, cs = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a)), hw = (el.w * cs + el.h * sn) / 2, hh = (el.w * sn + el.h * cs) / 2;
      const x0 = Math.max(0, Math.floor((el.x + el.w / 2 - hw) * k) - 2), y0 = Math.max(0, Math.floor((el.y + el.h / 2 - hh) * k) - 2);
      const x1 = Math.min(s.cv.width, Math.ceil((el.x + el.w / 2 + hw) * k) + 2), y1 = Math.min(s.cv.height, Math.ceil((el.y + el.h / 2 + hh) * k) + 2);
      if (x1 <= x0 || y1 <= y0) return;
      // one snapshot canvas per clip, re-filled on each page repaint (a new canvas per repaint churned GC on animated pages)
      const [cv, cx] = c.snap ??= mkCanvas(x1 - x0, y1 - y0);
      if (cv.width !== x1 - x0 || cv.height !== y1 - y0) { cv.width = x1 - x0; cv.height = y1 - y0; } else cx.clearRect(0, 0, cv.width, cv.height);
      cx.drawImage(s.cv, x0, y0, cv.width, cv.height, 0, 0, cv.width, cv.height);
      c.fresh = true; c.box = [x0, y0];
    }
    const [x0 = 0, y0 = 0] = c.box, snap = c.snap![0];
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(x0, y0, snap.width, snap.height); g.drawImage(snap, x0, y0);
    g.setTransform(k, 0, 0, k, 0, 0); elTransform(g, el); g.globalAlpha = el.opacity ?? 1;
    drawVideoBox(g, el, c.v, c.v.videoWidth, c.v.videoHeight, false);
    g.restore(); s.tex.needsUpdate = true;
  }
}
