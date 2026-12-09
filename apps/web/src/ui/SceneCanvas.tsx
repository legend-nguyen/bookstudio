// Owns the single Engine: created on the <canvas>, booted, disposed on unmount (StrictMode / HMR safe).
// Children render only once the engine has booted and drawn its first frame.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Engine } from '../core/engine';
import type { DocStore } from '@bs/shared';
import { CloudDocStore } from '../store/CloudDocStore';
import { bindEngine, useUi } from './store';
import { EngineContext } from './engineContext';

/** A new store (login, another book) means a new Engine on the same canvas. */
export function SceneCanvas({ store, children }: { store: DocStore; children: ReactNode }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [engine, setEngine] = useState<Engine | null>(null);
  useEffect(() => {
    const engine = new Engine(ref.current!, store);
    const unbind = bindEngine(engine);
    let alive = true;
    void engine.boot().then(() => { if (alive) { setEngine(engine); useUi.setState({ ready: true }); if (store instanceof CloudDocStore) store.attach(engine); } });
    return () => { alive = false; unbind(); engine.dispose(); setEngine(null); useUi.setState(useUi.getInitialState()); };
  }, [store]);
  return (
    <>
      <canvas id="gl" ref={ref} />
      <EngineContext.Provider value={engine}>{engine && children}</EngineContext.Provider>
    </>
  );
}
