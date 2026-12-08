import { useEffect, useRef } from 'react';
import { PX, PY, COVER_H } from '@bs/shared';

// Phase 0 shell: the <canvas> the Engine will own. The Engine (created/disposed in this effect) arrives in a later phase.
export function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (import.meta.env.DEV) console.info('[book-studio] canvas ready', { PX, PY, COVER_H });
    return () => { /* engine.dispose() */ };
  }, []);
  return (
    <>
      <canvas id="gl" ref={canvasRef} style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', display: 'block' }} />
      <div id="loader" style={{ position: 'fixed', inset: 0, display: 'grid', placeItems: 'center', font: '600 18px "Baloo 2", system-ui', color: '#6E3F18' }}>
        đang mở hộp đồ chơi…
      </div>
    </>
  );
}
