// Phones in portrait: a full-screen "turn your phone" gate (shown by CSS media query only). Tap = fullscreen + landscape lock where the browser allows it.
const rotate = async () => {
  try {
    await document.documentElement.requestFullscreen();
    // lock() is missing from TS's DOM lib; Android Chrome supports it only in fullscreen
    await (screen.orientation as ScreenOrientation & { lock(o: 'landscape'): Promise<void> }).lock('landscape');
  } catch { /* iOS Safari: no fullscreen / lock API — the gate stays until the user turns the phone */ }
};

export function RotateGate() {
  return (
    <button className="rotate-gate" onClick={() => void rotate()}>
      <span className="rg-card">
        <span className="rg-stage" aria-hidden="true"><span className="rg-phone" /></span>
        Xoay ngang điện thoại để xem
        <small>Chạm vào đây để chuyển sang màn hình ngang</small>
      </span>
    </button>
  );
}
