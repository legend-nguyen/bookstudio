// Slideshow chrome (phase 18): start (fullscreen, wake lock, music), the auto-hiding controls, "Xem lại" at the end.
// The timing itself is core/slideshow.ts, driven by the engine.
import { useEffect, useRef } from 'react';
import type { Engine } from '../core/engine';
import { SPEEDS } from '../core/slideshow';
import { useEngine } from './engineContext';
import { useUi } from './store';

type FsDoc = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => void };
const fsElement = () => document.fullscreenElement ?? (document as FsDoc).webkitFullscreenElement ?? null;

let lock: WakeLockSentinel | null = null, backToEdit = false, wentFs = false;
const wake = () => { if ('wakeLock' in navigator && !document.hidden) navigator.wakeLock.request('screen').then(l => { lock = l; }, () => {}); };
// the browser drops the lock whenever the tab is hidden: take it again on return
const onVis = () => { if (!document.hidden && useUi.getState().slide.on) wake(); };

/** Must run inside the click / key press: fullscreen, wake lock and audio all need that user gesture. */
export function startSlideshow(engine: Engine) {
  backToEdit = engine.mode === 'edit'; // the editor's "Xem thử"
  if (backToEdit) engine.setMode('view');
  const el = document.documentElement as FsEl;
  // iPhone Safari has no element fullscreen: the show simply runs in the page
  wentFs = !fsElement();
  try { if (el.requestFullscreen) el.requestFullscreen().catch(() => { wentFs = false; }); else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen(); else wentFs = false; } catch { wentFs = false; }
  wake();
  if (!engine.audio.prefs.muted) engine.audio.setPlaying(true);
  engine.slides.start();
}

export function stopSlideshow(engine: Engine) {
  engine.slides.stop();
  void lock?.release().catch(() => {}); lock = null;
  if (wentFs && fsElement()) { const d = document as FsDoc; if (d.exitFullscreen) d.exitFullscreen().catch(() => {}); else d.webkitExitFullscreen?.(); }
  wentFs = false;
  if (backToEdit) { backToEdit = false; engine.setMode('edit'); }
}

/** "▶ Trình chiếu" for the HUD and the share viewer. */
export function SlideshowButton({ className }: { className?: string }) {
  const engine = useEngine();
  return <button className={className} id={className ? undefined : 'playBtn'} onClick={() => startSlideshow(engine)}>Trình chiếu<span className="ic" aria-hidden> ▶</span></button>;
}

export function SlideshowOverlay() {
  const engine = useEngine(), st = useUi(u => u.slide), bar = useRef<HTMLDivElement>(null), s = engine.slides;

  // keys: P starts (view mode); while running Space ← → Esc. The lightbox, inputs and dialogs keep theirs.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const u = useUi.getState(), t = e.target as Element | null;
      if (u.mode !== 'view' || u.lightbox || e.ctrlKey || e.metaKey || e.altKey || t?.closest?.('input,textarea,select,[aria-modal]')) return;
      if (!engine.slides.state.on) { if (e.key === 'p' || e.key === 'P') startSlideshow(engine); return; }
      if (e.key === ' ' && !t?.closest?.('button')) { e.preventDefault(); engine.slides.toggle(); }
      else if (e.key === 'ArrowRight') engine.slides.nudge(1);
      else if (e.key === 'ArrowLeft') engine.slides.nudge(-1);
      else if (e.key === 'Escape') stopSlideshow(engine);
    };
    // Esc in fullscreen is eaten by the browser: leaving fullscreen ends the show
    const fs = () => { if (wentFs && !fsElement() && engine.slides.state.on) { wentFs = false; stopSlideshow(engine); } };
    addEventListener('keydown', key); document.addEventListener('fullscreenchange', fs); document.addEventListener('webkitfullscreenchange', fs);
    document.addEventListener('visibilitychange', onVis);
    return () => {
      removeEventListener('keydown', key); document.removeEventListener('fullscreenchange', fs); document.removeEventListener('webkitfullscreenchange', fs);
      document.removeEventListener('visibilitychange', onVis);
      if (engine.slides.state.on) stopSlideshow(engine);
    };
  }, [engine]);

  // heart, mailbox, nav and HUD step aside; the controls hide after 2 s without pointer / key activity (class only, no re-render)
  useEffect(() => {
    document.documentElement.classList.toggle('slideshow', st.on);
    if (!st.on) return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const poke = () => { bar.current?.classList.remove('idle'); clearTimeout(t); t = setTimeout(() => bar.current?.classList.add('idle'), 2000); };
    poke();
    addEventListener('pointermove', poke); addEventListener('pointerdown', poke); addEventListener('keydown', poke);
    return () => { clearTimeout(t); removeEventListener('pointermove', poke); removeEventListener('pointerdown', poke); removeEventListener('keydown', poke); document.documentElement.classList.remove('slideshow'); };
  }, [st.on]);

  if (!st.on) return null;
  return (
    <>
      <div ref={bar} className="slidebar" role="toolbar" aria-label="Điều khiển trình chiếu">
        <button aria-label="Trang trước" onClick={() => s.nudge(-1)}>←</button>
        <button className="pp" aria-label={st.playing ? 'Tạm dừng' : 'Phát tiếp'} onClick={() => s.toggle()}>{st.playing ? '❚❚' : '▶'}</button>
        <button aria-label="Trang sau" onClick={() => s.nudge(1)}>→</button>
        <span className="sep" aria-hidden />
        <span role="radiogroup" aria-label="Tốc độ">
          {SPEEDS.map(x => <button key={x} role="radio" aria-checked={st.speed === x} className={st.speed === x ? 'on' : undefined} onClick={() => s.setSpeed(x)}>{x.toLocaleString('vi')}×</button>)}
        </span>
        <span className="sep" aria-hidden />
        <button onClick={() => stopSlideshow(engine)}>Thoát</button>
      </div>
      {st.ended && <div className="slide-end" role="dialog" aria-label="Hết sách">
        <p>Hết sách rồi</p>
        <div className="btns"><button className="btn pri" autoFocus onClick={() => s.start()}>↺ Xem lại</button><button className="btn" onClick={() => stopSlideshow(engine)}>Thoát</button></div>
      </div>}
    </>
  );
}
