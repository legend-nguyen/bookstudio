// Phones in portrait: a full-screen "turn your phone" gate (shown by CSS media query only). Tap = fullscreen + landscape lock where the browser allows it.
import { useEffect, useState } from 'react';
import { holdOverlay } from './store';

const rotate = async () => {
  try {
    await document.documentElement.requestFullscreen();
    // lock() is missing from TS's DOM lib; Android Chrome supports it only in fullscreen
    await (screen.orientation as ScreenOrientation & { lock(o: 'landscape'): Promise<void> }).lock('landscape');
  } catch { /* iOS Safari: no fullscreen / lock API — the gate stays until the user turns the phone */ }
};

// Messenger/Facebook/Instagram/Zalo/Line webviews are portrait-locked on iPhone and lack fullscreen/lock, so turning the phone does nothing there
const inApp = /FBAN|FBAV|FB_IAB|Messenger|Instagram|Zalo|Line\//i.test(navigator.userAgent);
const GATE_MQ = '(orientation: portrait) and (pointer: coarse) and (max-width: 600px)';

export function RotateGate() {
  const [skip, setSkip] = useState(false);
  useEffect(() => {
    if (skip) return;
    const mq = matchMedia(GATE_MQ);
    let off: (() => void) | null = null;
    const sync = () => { if (mq.matches && !off) off = holdOverlay(); else if (!mq.matches && off) { off(); off = null; } };
    sync(); mq.addEventListener('change', sync);
    return () => { mq.removeEventListener('change', sync); off?.(); };
  }, [skip]);
  if (skip) return null;
  return (
    <div className="rotate-gate">
      <button className="rg-card" onClick={() => void rotate()}>
        <span className="rg-stage" aria-hidden="true"><span className="rg-phone" /></span>
        Xoay ngang điện thoại để xem
        <small>{inApp ? 'Trình duyệt trong ứng dụng này không xoay ngang được — bấm ⋯ rồi chọn “Mở bằng trình duyệt”' : 'Chạm vào đây để chuyển sang màn hình ngang'}</small>
      </button>
      <button className="rg-skip" onClick={() => setSkip(true)}>Vẫn xem màn hình dọc</button>
    </div>
  );
}
