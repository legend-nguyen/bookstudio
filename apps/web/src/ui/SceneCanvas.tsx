// Owns the single Engine: created on the <canvas>, booted, disposed on unmount (StrictMode / HMR safe).
// Children render only once the engine has booted and drawn its first frame.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Engine } from '../core/engine';
import type { DocStore } from '@bs/shared';
import { CloudDocStore } from '../store/CloudDocStore';
import { IndexedDbDocStore } from '../store/IndexedDbDocStore';
import { bindEngine, useUi } from './store';
import { EngineContext } from './engineContext';

const NO_GL = 'Không mở được sách 3D. Hãy tải lại trang; nếu vẫn lỗi, bật “tăng tốc phần cứng” trong trình duyệt hoặc thử trình duyệt khác.';
// edits are already in IndexedDB (600 ms debounce), so the reload this asks for loses nothing
const GL_LOST = 'Trình duyệt đã tạm dừng đồ hoạ 3D (thường do máy thiếu bộ nhớ). Tải lại trang để xem tiếp, sách của bạn vẫn được giữ nguyên.';

/** A new store (login, another book) means a new Engine on the same canvas. */
export function SceneCanvas({ store, children }: { store: DocStore; children: ReactNode }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    let engine: Engine;
    // no WebGL (blocked GPU, hardware acceleration off) throws here; without the catch React unmounts everything → blank page
    try { engine = new Engine(ref.current!, store); } catch (e) { console.error('[book-studio] WebGL', e); queueMicrotask(() => setFailed(NO_GL)); return; }
    const unbind = bindEngine(engine), canvas = ref.current!, lost = () => setFailed(GL_LOST);
    const syncPause = (s = useUi.getState()) => engine.setPaused(s.overlays > 0 || !!s.lightbox);
    syncPause(); const unsubPause = useUi.subscribe(syncPause);
    canvas.addEventListener('webglcontextlost', lost);
    let alive = true;
    engine.boot().then(
      () => { if (alive) { setEngine(engine); useUi.setState({ ready: true }); if (store instanceof CloudDocStore) store.attach(engine);
        if (store instanceof IndexedDbDocStore && store.migrated) { engine.toast(`Đã tối ưu ${store.migrated} ảnh trong sách`); store.migrated = 0; } } },
      e => { console.error('[book-studio] boot', e); if (alive) setFailed(NO_GL); },
    );
    return () => { alive = false; canvas.removeEventListener('webglcontextlost', lost); unsubPause(); unbind(); engine.dispose(); if (store instanceof IndexedDbDocStore) store.close(); setEngine(null); setFailed(null); useUi.setState(s => ({ ...useUi.getInitialState(), overlays: s.overlays })); };
  }, [store]);
  return (
    <>
      <canvas id="gl" ref={ref} tabIndex={-1} />{/* focusable: the lightbox hands focus back to the book */}
      {failed && <div className="shared-gone" role="alert" style={{ zIndex: 100 }}>
        <p>{failed}</p>
        <button className="btn pri" onClick={() => location.reload()}>Tải lại</button>
      </div>}
      <EngineContext.Provider value={engine}>{engine && children}</EngineContext.Provider>
    </>
  );
}
