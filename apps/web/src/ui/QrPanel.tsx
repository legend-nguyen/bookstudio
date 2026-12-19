// Phase 16: "Mã QR" in the share dialog (lazy: qrcode-generator loads only when opened). Encodes exactly the share URL.
import { useEffect, useMemo, useRef, useState } from 'react';
import { getTheme, loadTheme } from '../themes';
import { useEngine } from './engineContext';
import { cardPng, download, drawQr, qrColors, qrMatrix, qrPng, qrSvg, slug, type Badge } from './qr';

const PREVIEW = 360; // canvas px, shown at 180 CSS px

export default function QrPanel({ url, title, themeKey }: { url: string; title: string; themeKey: string }) {
  const engine = useEngine(), ref = useRef<HTMLCanvasElement>(null), [badge, setBadge] = useState<Badge>('none');
  const [th, setTh] = useState(() => getTheme(themeKey));
  useEffect(() => { let live = true; void loadTheme(themeKey).then(t => { if (live) setTh(t); }); return () => { live = false; }; }, [themeKey]);
  const col = qrColors(th.palette), m = useMemo(() => qrMatrix(url), [url]), name = slug(title);
  useEffect(() => { const c = ref.current?.getContext('2d'); if (c) drawQr(c, m, 0, 0, PREVIEW, col, badge, title); }, [m, col.fg, col.bg, badge, title]); // eslint-disable-line react-hooks/exhaustive-deps -- col is rebuilt each render
  const save = (f: () => Promise<Blob> | Blob, file: string) => Promise.resolve().then(f).then(b => download(b, file), () => engine.toast('Không tạo được ảnh, thử lại nhé'));
  return (
    <div className="share-qr">
      <canvas ref={ref} width={PREVIEW} height={PREVIEW} role="img" aria-label={`Mã QR của link ${url}`} />
      <div className="share-qr-side">
        <label>Giữa mã
          <select value={badge} onChange={e => setBadge(e.target.value as Badge)}>
            <option value="none">Không có</option><option value="monogram">Chữ viết tắt tên sách</option><option value="book">Biểu tượng sách</option>
          </select>
        </label>
        <button className="btn" onClick={() => void save(() => qrPng(m, col, badge, title), `${name}-qr.png`)}>Tải PNG</button>
        <button className="btn" onClick={() => void save(() => new Blob([qrSvg(m, col, badge, title)], { type: 'image/svg+xml' }), `${name}-qr.svg`)}>Tải SVG</button>
        <button className="btn" onClick={() => void save(() => cardPng(m, col, th.palette, badge, title), `${name}-the-in.png`)}>Tải thẻ in</button>
      </div>
    </div>
  );
}
