// 🎬 Phase 21a: "Video của bạn" in the toolbox (signed in only) and the <VideoTrimmer>: filmstrip, a draggable 1–30 s window,
// preview with sound, then convert (Mediabunny, lazy chunk) → poster (phase 15 image) → presigned PUT → complete.
import { mb, VIDEO_LIMITS as L, VIDEO_RIGHTS_LABEL, type UserVideo } from '@bs/shared';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react';
import type { Engine } from '../../core/engine';
import { fmtMs } from '../../core/render';
import { estimateBytes } from '../../core/video/plan';
import { CloudDocStore } from '../../store/CloudDocStore';
import { videoLib, type VideoUsage } from '../../store/videoLibrary';
import { ask } from '../ask';
import { Dialog } from '../Dialog';
import { useEngine } from '../engineContext';
import { errText } from './SoundPanels';
import { Tile } from './Toolbox';

type Convert = typeof import('../../core/video/convert');
type Probe = Awaited<ReturnType<Convert['probeVideo']>>;
const ACCEPT = 'video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm';

/** Drop the clip's elements from the open book and save, so the server's DELETE finds nothing to bump here. */
async function stripVideo(engine: Engine, ref: string) {
  for (const s of [engine.doc.cover, ...engine.doc.pages]) s.elements = s.elements.filter(e => !(e.type === 'video' && e.src === ref));
  engine.setSelection(engine.sel.surf, null); engine.book.markAll(); engine.commit(); await engine.store.save(engine.doc);
}

export function MyVideos() {
  const engine = useEngine(), cloud = engine.store instanceof CloudDocStore, store = engine.store;
  const [lib, setLib] = useState<{ clips: UserVideo[]; used: VideoUsage; limits: VideoUsage } | null>(null), [file, setFile] = useState<File | null>(null), [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const refresh = () => videoLib.list().then(setLib, (e: unknown) => engine.toast(errText(e)));
  useEffect(() => { if (cloud) void refresh(); }, [cloud]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!cloud) return <div className="sec"><h3>Video của bạn</h3><p className="note">🎬 Đăng nhập để thêm video.</p></div>;
  const pick = (f?: File) => { if (f) { if (f.size > L.sourceBytes) engine.toast(`Video lớn hơn ${mb(L.sourceBytes)} MB.`); else setFile(f); } };
  const remove = async (c: UserVideo) => {
    const here = [engine.doc.cover, ...engine.doc.pages].some(s => s.elements.some(e => e.type === 'video' && e.src === c.ref));
    if (!await ask('Xoá video này? Video sẽ được gỡ khỏi mọi trang đang dùng nó, ở tất cả sách của bạn.', 'Xoá')) return;
    try { if (here) await stripVideo(engine, c.ref); await videoLib.remove(c.id); engine.toast('Đã xoá video 🗑'); void refresh(); } catch (e) { engine.toast(errText(e)); }
  };
  const rights = (c: UserVideo, v: boolean) => void videoLib.patch(c.id, v).then(() => refresh(), (e: unknown) => engine.toast(errText(e)));
  const used = lib?.used, lim = lib?.limits ?? L.account;
  return (
    <div className="sec" id="my-videos"><h3>Video của bạn <small>{lib ? `${lib.clips.length} video` : '…'}</small></h3>
      <div className={'upload' + (over ? ' over' : '')} role="button" tabIndex={0} onClick={() => input.current?.click()} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.current?.click(); } }}
        onDragOver={e => { e.preventDefault(); e.stopPropagation(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={e => { e.preventDefault(); e.stopPropagation(); setOver(false); pick([...e.dataTransfer.files].find(f => f.type.startsWith('video/'))); }}>
        🎬 Thêm video<small>mp4, mov, webm ≤ {mb(L.sourceBytes)} MB · cắt còn ≤ 30 giây, nén thành MP4 720p ngay trên máy bạn.</small>
      </div>
      <input ref={input} type="file" hidden accept={ACCEPT} onChange={e => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      {used && <p className="note" style={{ marginTop: 6 }}>Đã dùng {mb(used.bytes)} / {mb(lim.bytes)} MB · {used.count} / {lim.count} video
        <progress max={lim.bytes} value={used.bytes} aria-hidden="true" style={{ width: '100%' }} /></p>}
      {lib && lib.clips.length > 0 && <div className="grid g2" style={{ marginTop: 8 }}>{lib.clips.map(c => {
        const k = Math.min(400 / c.width, 300 / c.height);
        return <Tile key={c.id} spec={{ kind: 'video', o: { src: c.ref, poster: c.poster ?? '', durationMs: c.durationMs, w: Math.round(c.width * k), h: Math.round(c.height * k) } }} label={fmtMs(c.durationMs) + ' · ' + mb(c.bytes) + ' MB'} extra="mini">
          {c.poster ? <img src={store.assetUrl(c.poster, 'thumb')} alt="" crossOrigin="anonymous" /> : <div className="ic">🎬</div>}
          <label className="vr" title={VIDEO_RIGHTS_LABEL + ' (bắt buộc để phát trên link chia sẻ)'} draggable={false} onClick={e => e.stopPropagation()} onKeyDown={e => e.stopPropagation()}>
            <input type="checkbox" checked={c.rightsConfirmed} onChange={e => rights(c, e.target.checked)} /> Có quyền dùng</label>
          <button className="del" title="Xoá video" aria-label="Xoá video" draggable={false} onKeyDown={e => e.stopPropagation()} onClick={e => { e.stopPropagation(); void remove(c); }}>✕</button>
        </Tile>;
      })}</div>}
      {lib && lib.clips.some(c => !c.rightsConfirmed) && <p className="note">Tick “Có quyền dùng” ({VIDEO_RIGHTS_LABEL.toLowerCase()}) thì video mới phát trên link chia sẻ.</p>}
      {file && <VideoTrimmer file={file} onClose={() => setFile(null)} onDone={() => { setFile(null); engine.toast('Đã thêm video — kéo thả vào trang nhé 🎬'); void refresh(); }} />}
    </div>
  );
}

type Phase = 'probe' | 'edit' | 'convert' | 'upload';
export function VideoTrimmer({ file, onClose, onDone }: { file: File; onClose: () => void; onDone: (ref: string) => void }) {
  const [phase, setPhase] = useState<Phase>('probe'), [err, setErr] = useState(''), [progress, setProgress] = useState(0);
  const [p, setP] = useState<Probe | null>(null), [frames, setFrames] = useState<string[]>([]), [win, setWin] = useState<[number, number]>([0, 0]), [posterMs, setPosterMs] = useState<number | null>(null);
  const mod = useRef<Convert | null>(null), ctrl = useRef<AbortController | null>(null), vid = useRef<HTMLVideoElement>(null), strip = useRef<HTMLDivElement>(null);
  const [url] = useState(() => URL.createObjectURL(file));
  useEffect(() => {
    let probe: Probe | null = null, dead = false;
    void (async () => {
      try {
        const m = mod.current = await import('../../core/video/convert');
        probe = await m.probeVideo(file); if (dead) return probe.input.dispose();
        setP(probe); setWin([0, Math.min(probe.info.durationMs, L.clipMs)]);
        if (probe.plan.kind === 'unsupported') { setErr(probe.plan.reason); setPhase('edit'); return; }
        setPhase('edit'); const f = await m.filmstrip(probe, 10); if (!dead) setFrames(f);
      } catch (e) { if (!dead) { setErr(errText(e)); setPhase('edit'); } }
    })();
    return () => { dead = true; ctrl.current?.abort(); probe?.input.dispose(); URL.revokeObjectURL(url); };
  }, [file, url]);

  const dur = p?.info.durationMs ?? 0, fixed = p?.plan.kind === 'original', [s, e] = win, len = e - s;
  // drag the window (move) or one of its edges (resize), kept within 1–30 s and the clip
  const drag = (mode: 'move' | 'start' | 'end') => (ev: RPointerEvent) => {
    if (fixed || !strip.current) return;
    ev.preventDefault(); ev.stopPropagation();
    const box = strip.current.getBoundingClientRect(), x0 = ev.clientX, [s0, e0] = win, k = dur / box.width;
    const move = (m: PointerEvent) => {
      const d = (m.clientX - x0) * k;
      if (mode === 'move') { const ns = Math.max(0, Math.min(dur - (e0 - s0), s0 + d)); setWin([ns, ns + e0 - s0]); }
      else if (mode === 'start') setWin([Math.max(0, e0 - L.clipMs, Math.min(e0 - L.minMs, s0 + d)), e0]);
      else setWin([s0, Math.min(dur, s0 + L.clipMs, Math.max(s0 + L.minMs, e0 + d))]);
    };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); };
    addEventListener('pointermove', move); addEventListener('pointerup', up);
  };
  const nudge = (mode: 'start' | 'end') => (ev: KeyboardEvent) => {
    const d = ev.key === 'ArrowLeft' ? -500 : ev.key === 'ArrowRight' ? 500 : 0; if (!d || fixed) return;
    ev.preventDefault(); ev.stopPropagation();
    setWin(([a, b]) => (mode === 'start' ? [Math.max(0, b - L.clipMs, Math.min(b - L.minMs, a + d)), b] : [a, Math.min(dur, a + L.clipMs, Math.max(a + L.minMs, b + d))]));
  };
  useEffect(() => { if (vid.current && phase === 'edit') vid.current.currentTime = s / 1000; }, [s, phase]);

  const run = async () => {
    if (!p || !mod.current) return;
    const c = ctrl.current = new AbortController(); setErr('');
    try {
      vid.current?.pause(); setPhase('convert'); setProgress(0);
      const out = await mod.current.convertVideo(p, s, e, setProgress, c.signal);
      if (out.blob.size > L.clipBytes) throw new Error(`Video sau khi nén vẫn lớn hơn ${mb(L.clipBytes)} MB — hãy cắt ngắn hơn.`);
      const poster = await mod.current.frameAt(p, posterMs ?? s);
      setPhase('upload'); setProgress(0);
      onDone(await videoLib.upload({ ...out, poster, source: file, startMs: s, endMs: e }, setProgress, c.signal));
    } catch (x) { if (!c.signal.aborted) setErr(errText(x)); setPhase('edit'); }
  };
  const busy = phase === 'convert' || phase === 'upload', pct = (ms: number) => (dur ? ms / dur * 100 : 0) + '%';
  return (
    <div onKeyDown={ev => ev.stopPropagation()}>
      <Dialog title="🎬 Cắt video" onClose={busy ? undefined : onClose}>
        {err && <p className="note err" role="alert">{err}</p>}
        {phase === 'probe' && <p className="note" aria-live="polite">Đang đọc video…</p>}
        {p && p.plan.kind !== 'unsupported' && <>
          <video ref={vid} src={url} controls playsInline preload="metadata" style={{ width: '100%', maxHeight: '40vh', background: '#000', borderRadius: 8 }}
            onTimeUpdate={ev => { const v = ev.currentTarget; if (v.currentTime * 1000 >= e || v.currentTime * 1000 < s - 250) v.currentTime = s / 1000; }} />
          <div ref={strip} className="vt-strip" aria-hidden={fixed}>
            {frames.map((f, i) => (f ? <img key={i} src={f} alt="" /> : <span key={i} />))}
            <div className="vt-win" style={{ left: pct(s), width: pct(len) }} onPointerDown={drag('move')}>
              <i role="slider" tabIndex={0} aria-label="Điểm bắt đầu" aria-valuemin={0} aria-valuemax={dur} aria-valuenow={s} aria-valuetext={fmtMs(s)} onPointerDown={drag('start')} onKeyDown={nudge('start')} />
              <i role="slider" tabIndex={0} aria-label="Điểm kết thúc" aria-valuemin={0} aria-valuemax={dur} aria-valuenow={e} aria-valuetext={fmtMs(e)} onPointerDown={drag('end')} onKeyDown={nudge('end')} />
            </div>
          </div>
          <p className="note">{fixed ? 'Trình duyệt này không nén được video nên giữ nguyên bản gốc (đã đủ nhỏ). ' : 'Kéo khung để chọn đoạn 1–30 giây. '}
            Đoạn {fmtMs(s)}–{fmtMs(e)} ({(len / 1000).toFixed(1)} s) · ước tính ~{mb(fixed ? p.info.bytes : estimateBytes(len, !!p.info.audioCodec))} MB
            {posterMs !== null && ` · ảnh đại diện ở ${fmtMs(posterMs)}`}</p>
          {busy ? <>
            <p className="note" aria-live="polite">{phase === 'convert' ? `Đang nén… ${Math.round(progress * 100)}%` : `Đang tải lên… ${Math.round(progress * 100)}%`}</p>
            <progress max={1} value={progress} style={{ width: '100%' }} aria-label={phase === 'convert' ? 'Đang nén video' : 'Đang tải video lên'} />
            <div className="btns"><button className="btn" onClick={() => ctrl.current?.abort()}>✕ Huỷ</button></div>
          </> : <div className="btns">
            <button className="btn" onClick={() => setPosterMs(Math.round((vid.current?.currentTime ?? s / 1000) * 1000))}>🖼 Lấy khung đang xem làm ảnh đại diện</button>
            <button className="btn pri" autoFocus onClick={() => void run()}>✓ Nén & lưu</button>
          </div>}
        </>}
        {p?.plan.kind === 'unsupported' && <div className="btns"><button className="btn" onClick={onClose}>Đóng</button></div>}
      </Dialog>
    </div>
  );
}
