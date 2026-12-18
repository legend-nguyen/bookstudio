// View-mode lightbox (phase 18): the photo clicked on a page, large ('full' variant), with caption, counter and ← → across
// every zoomable photo of the book. Touch: swipe to browse, pinch or double-tap (2.5×) to zoom, drag to pan.
// Phase 21b: a clip opens here alone, with native controls and sound (the music ducks); closing lets the page play it muted again.
import { useEffect, useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import { clamp, zoomableImages, type VideoElement } from '@bs/shared';
import { paintPhoto } from '../core/images/photo';
import { useDoc, useEngine } from './engineContext';
import { useUi } from './store';

export function Lightbox() {
  const id = useUi(u => u.lightbox), doc = useDoc();
  if (!id) return null;
  const clip = [doc.cover, ...doc.pages].flatMap(s => s.elements).find((e): e is VideoElement => e.id === id && e.type === 'video');
  return clip ? <VideoBox el={clip} /> : <LightboxView id={id} />;
}

function VideoBox({ el }: { el: VideoElement }) {
  const engine = useEngine(), close = useRef<HTMLButtonElement>(null), vid = useRef<HTMLVideoElement>(null);
  const url = engine.store.videoUrl?.(el.src) ?? '', caption = el.caption?.trim().slice(0, 200), shut = () => engine.closeLightbox();
  useEffect(() => {
    close.current?.focus(); engine.audio.duckFor(true);
    const v = vid.current, c = engine.canvas;
    return () => { engine.audio.duckFor(false); if (v) { v.pause(); v.removeAttribute('src'); v.load(); } c.focus({ preventScroll: true }); };
  }, [engine]);
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); shut(); }
    else if (e.key === 'Tab') { // focus trap: the player and the close button
      const f = [vid.current, close.current].filter((x): x is HTMLVideoElement | HTMLButtonElement => !!x), a = f[0], b = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b?.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a?.focus(); }
    }
  };
  return (
    <div className="lightbox" role="dialog" aria-modal="true" tabIndex={-1} aria-label={caption || 'Video'} onKeyDown={onKey}>
      <div className="lb-stage clip">
        {url ? <video ref={vid} src={url} poster={el.poster ? engine.store.assetUrl(el.poster, 'full') : undefined} controls autoPlay playsInline loop={el.loop} aria-label={caption || 'Video'} />
          : <p className="lb-cap">Video này chưa phát được ở đây.</p>}
      </div>
      <div className="lb-bar">{caption && <p className="lb-cap">{caption}</p>}</div>
      <button ref={close} className="lb-close" aria-label="Đóng video (Esc)" onClick={shut}>✕</button>
    </div>
  );
}

function LightboxView({ id }: { id: string }) {
  const engine = useEngine(), doc = useDoc(), list = zoomableImages(doc), i = list.findIndex(x => x.el.id === id), cur = list[i];
  const box = useRef<HTMLDivElement>(null), img = useRef<HTMLCanvasElement>(null), close = useRef<HTMLButtonElement>(null);
  const z = useRef({ s: 1, x: 0, y: 0 });
  const url = (k: number) => { const e = list[k]?.el; return e ? engine.store.assetUrl(e.src, 'full') : ''; };
  const go = (d: 1 | -1) => { const n = list[i + d]; if (n) engine.openLightbox(n.el.id); };
  const shut = () => engine.closeLightbox();
  const apply = () => { const { s, x, y } = z.current; if (img.current) img.current.style.transform = `translate(${x}px,${y}px) scale(${s})`; };

  useEffect(() => { if (!cur) shut(); }); // the photo left the doc (undo in another tab, …)
  // focus in on open, back to the book on close
  useEffect(() => { close.current?.focus(); const c = engine.canvas; return () => c.focus({ preventScroll: true }); }, [engine]);
  // a new photo starts unzoomed; only its neighbours are fetched ahead
  useLayoutEffect(() => {
    z.current = { s: 1, x: 0, y: 0 }; apply();
    const pre = [url(i - 1), url(i + 1)].filter(Boolean).map(u => { const im = new Image(); im.crossOrigin = 'anonymous'; im.src = u; return im; });
    return () => pre.forEach(im => { im.src = ''; });
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  // the photo as framed and filtered on its page (crop + filter), at the full image's resolution
  const el = cur?.el, src = el ? url(i) : '';
  useEffect(() => {
    if (!el || !src) return;
    let live = true; const im = new Image(); im.crossOrigin = 'anonymous';
    im.onload = () => { if (live && img.current) void paintPhoto(img.current, im, el); }; im.src = src;
    return () => { live = false; im.onload = null; };
  }, [el, src]);

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') shut();
    else if (e.key === 'ArrowRight') go(1);
    else if (e.key === 'ArrowLeft') go(-1);
    else if (e.key === 'Tab') { // focus trap
      const f = [...box.current!.querySelectorAll<HTMLElement>('button:not(:disabled)')], a = f[0], b = f[f.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); b?.focus(); } else if (!e.shiftKey && document.activeElement === b) { e.preventDefault(); a?.focus(); }
      return;
    } else return;
    e.preventDefault(); e.stopPropagation();
  };

  // pointer gestures on the stage (refs + style, no React state per move)
  const g = useRef({ pts: new Map<number, [number, number]>(), x0: 0, y0: 0, t0: 0, ox: 0, oy: 0, d0: 0, s0: 1, multi: false, lastTap: 0 });
  const dist = () => { const [a, b] = [...g.current.pts.values()]; return a && b ? Math.hypot(a[0] - b[0], a[1] - b[1]) || 1 : 1; };
  const down = (e: React.PointerEvent) => {
    const q = g.current; e.currentTarget.setPointerCapture(e.pointerId); q.pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (q.pts.size === 2) { q.multi = true; q.d0 = dist(); q.s0 = z.current.s; }
    else if (q.pts.size === 1) { q.multi = false; q.x0 = e.clientX; q.y0 = e.clientY; q.t0 = e.timeStamp; q.ox = z.current.x; q.oy = z.current.y; }
  };
  const move = (e: React.PointerEvent) => {
    const q = g.current; if (!q.pts.has(e.pointerId)) return; q.pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (q.pts.size === 2) { z.current.s = clamp(q.s0 * dist() / q.d0, 1, 4); apply(); }
    else if (q.pts.size === 1 && !q.multi && z.current.s > 1) { z.current.x = q.ox + e.clientX - q.x0; z.current.y = q.oy + e.clientY - q.y0; apply(); }
  };
  const up = (e: React.PointerEvent) => {
    const q = g.current; if (!q.pts.delete(e.pointerId) || q.pts.size) return;
    if (z.current.s <= 1.02) { z.current = { s: 1, x: 0, y: 0 }; apply(); }
    if (q.multi) return;
    const dx = e.clientX - q.x0, dy = e.clientY - q.y0, now = e.timeStamp;
    if (z.current.s === 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) && now - q.t0 < 800) { go(dx < 0 ? 1 : -1); return; }
    if (Math.hypot(dx, dy) > 8) return;
    if (now - q.lastTap < 300) { // double tap: 2.5× around the tapped point, or back to fit
      q.lastTap = 0;
      const r = e.currentTarget.getBoundingClientRect(), k = 2.5;
      z.current = z.current.s > 1 ? { s: 1, x: 0, y: 0 } : { s: k, x: -(e.clientX - r.left - r.width / 2) * (k - 1), y: -(e.clientY - r.top - r.height / 2) * (k - 1) };
      apply();
    } else q.lastTap = now;
  };
  const cancel = (e: React.PointerEvent) => { g.current.pts.delete(e.pointerId); };

  if (!cur) return null;
  const caption = cur.el.caption?.trim().slice(0, 200);
  return (
    <div ref={box} className="lightbox" role="dialog" aria-modal="true" tabIndex={-1} aria-label={caption || 'Ảnh phóng to'} onKeyDown={onKey}>
      {/* shortcut: panning is not clamped to the photo's edges; add bounds if visitors get lost in a zoomed photo */}
      <div className="lb-stage" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={cancel}>
        <canvas ref={img} key={id} role="img" aria-label={caption || `Ảnh ${i + 1}`} width={0} height={0} />
      </div>
      <div className="lb-bar">
        <span className="lb-count" aria-live="polite">{i + 1} / {list.length}</span>
        {caption && <p className="lb-cap">{caption}</p>}
      </div>
      <button className="lb-nav prev" aria-label="Ảnh trước" disabled={i === 0} onClick={() => go(-1)}>‹</button>
      <button className="lb-nav next" aria-label="Ảnh sau" disabled={i === list.length - 1} onClick={() => go(1)}>›</button>
      <button ref={close} className="lb-close" aria-label="Đóng ảnh (Esc)" onClick={shut}>✕</button>
    </div>
  );
}
