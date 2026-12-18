// 🎤 The recorder dialog (phase 20a voice notes, 20b visitors' voice wishes): record (or upload) a clip, preview it, upload it to
// `lib` as a voice clip and hand back its ref. The meter is drawn from refs, never React state.
import { mb, trackLimitError, VOICE_LIMITS, VOICE_RIGHTS_LABEL, type TrackRef } from '@bs/shared';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { analyse, micError, micUnavailable, MIC_MESSAGES, Recorder, type Take } from '../core/audio/recorder';
import { fmtMs } from '../core/render';
import { prepareAudio, type Library } from '../store/audioLibrary';
import { Dialog } from './Dialog';
import { useEngine } from './engineContext';

type Phase = 'idle' | 'rec' | 'review' | 'saving';
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const span = (ms: number) => (ms >= 120_000 ? `${ms / 60_000} phút` : `${ms / 1000} giây`);

/** `children` shows under the start buttons while idle (the editor's list of saved clips). */
export function VoiceRecorder({ title, name, lib, maxMs = VOICE_LIMITS.trackMs, onSaved, onClose, children }: {
  title: string; name: string; lib: Library | null; maxMs?: number; onSaved: (ref: TrackRef, t: Take) => void; onClose: () => void; children?: ReactNode;
}) {
  const engine = useEngine();
  const [phase, setPhase] = useState<Phase>('idle'), [err, setErr] = useState(() => { const u = micUnavailable(); return u ? MIC_MESSAGES[u] : ''; });
  const [take, setTake] = useState<(Take & { url: string }) | null>(null), [progress, setProgress] = useState(0), [mine, setMine] = useState(false);
  const rec = useRef<Recorder | null>(null), cv = useRef<HTMLCanvasElement>(null), left = useRef<HTMLSpanElement>(null), file = useRef<HTMLInputElement>(null), ctrl = useRef(new AbortController());

  useEffect(() => { engine.audio.stopVoice(); return () => { rec.current?.close(); ctrl.current.abort(); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (take) URL.revokeObjectURL(take.url); }, [take]);
  const review = (t: Take) => { setTake({ ...t, url: URL.createObjectURL(t.blob) }); setPhase('review'); };

  // live meter while recording: scrolling level bars + countdown, auto-stop at the limit
  useEffect(() => {
    if (phase !== 'rec') return;
    const r = rec.current!, c = cv.current!.getContext('2d')!, hist: number[] = []; let raf = 0;
    const draw = () => {
      hist.push(r.level()); if (hist.length > 120) hist.shift();
      const { width: w, height: h } = c.canvas; c.clearRect(0, 0, w, h); c.fillStyle = engine.theme.ui.accent;
      hist.forEach((v, i) => { const bh = Math.max(2, v * h); c.fillRect(w - (hist.length - i) * (w / 120), (h - bh) / 2, w / 120 - 1, bh); });
      const rest = r.maxMs - r.elapsed; if (left.current) left.current.textContent = `còn ${fmtMs(Math.max(0, rest))}`;
      if (rest <= 0) r.stop(); else raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = async () => {
    setErr('');
    try {
      if (!rec.current) { const r = new Recorder(maxMs); await r.open(); rec.current = r; }
      rec.current.start(async t => {
        try { review(await analyse(t.blob, t.mime)); }
        catch { setErr('Không đọc được bản ghi, hãy thử lại.'); setPhase('idle'); }
      });
      setPhase('rec');
    } catch (e) { rec.current?.close(); rec.current = null; setErr(MIC_MESSAGES[micError(e)]); }
  };
  const pickFile = async (f: File | undefined) => {
    if (!f) return; setErr('');
    try { const p = await prepareAudio(f, 'voice'); review(await analyse(p.file, p.mime)); }
    catch (e) { setErr(e instanceof Error && e.message ? e.message : 'Trình duyệt không đọc được tệp này.'); }
    if (file.current) file.current.value = '';
  };
  const save = async () => {
    if (!take || !lib || !mine) return;
    const big = take.durationMs > maxMs + 500 ? `Bản ghi dài tối đa ${span(maxMs)}.` : trackLimitError(take.blob.size, take.durationMs, 'voice'); // +500: MediaRecorder stops a little late
    if (big) { setErr(big); return; }
    setPhase('saving'); setErr('');
    try {
      const sha256 = hex(await crypto.subtle.digest('SHA-256', await take.blob.arrayBuffer()));
      const ref = await lib.upload({ file: take.blob, mime: take.mime, sha256, bytes: take.blob.size, durationMs: Math.max(1, Math.min(maxMs, take.durationMs)), title: name, artist: null, kind: 'voice', peaks: take.peaks, rightsConfirmed: mine }, setProgress, ctrl.current.signal);
      onSaved(ref, take);
    } catch (e) { if (!ctrl.current.signal.aborted) { setErr(e instanceof Error ? e.message : 'Không kết nối được máy chủ, thử lại nhé'); setPhase('review'); } }
  };

  return (
    <div onKeyDown={e => e.stopPropagation()}>
      <Dialog title={title} onClose={phase === 'rec' ? undefined : onClose}>
        {!lib && <p className="note">Không ghi âm được ở chế độ này.</p>}
        {err && <p className="note err" role="alert">{err}</p>}
        {phase === 'idle' && <>
          <p className="note">Nói tối đa {span(maxMs)}. Khoảng lặng ở đầu và cuối sẽ được cắt bớt khi phát.</p>
          <div className="btns">
            <button className="btn pri" disabled={!lib || !!micUnavailable()} onClick={() => void start()}>● Bắt đầu ghi</button>
            <button className="btn" disabled={!lib} onClick={() => file.current?.click()}>⬆ Tải tệp ghi âm</button>
          </div>
          <input ref={file} type="file" hidden accept=".m4a,.mp3,.ogg,.oga,.opus,.webm,audio/mp4,audio/mpeg,audio/ogg,audio/webm" onChange={e => void pickFile(e.target.files?.[0])} />
          <p className="note"><small>m4a, mp3, ogg, webm · tối đa 2 MB</small></p>
          {children}
        </>}
        {phase === 'rec' && <>
          <canvas ref={cv} width={360} height={64} style={{ width: '100%', height: 64 }} aria-hidden="true" />
          <p className="note" aria-live="off">● Đang ghi… <span ref={left} /></p>
          <div className="btns"><button className="btn pri" autoFocus onClick={() => rec.current?.stop()}>■ Dừng</button></div>
        </>}
        {(phase === 'review' || phase === 'saving') && take && <>
          <audio src={take.url} controls style={{ width: '100%' }} />
          <p className="note">{fmtMs(take.durationMs)} · {mb(take.blob.size)} MB{take.startMs !== undefined && ' · đã cắt khoảng lặng'}</p>
          {phase === 'saving' ? <progress max={1} value={progress} aria-label="Đang lưu bản ghi" style={{ width: '100%' }} />
            : <><label><input type="checkbox" autoFocus={!mine} checked={mine} onChange={e => setMine(e.target.checked)} /> {VOICE_RIGHTS_LABEL}</label>
            <div className="btns">
              <button className="btn" onClick={() => { setTake(null); setPhase('idle'); }}>🗑 Bỏ</button>
              <button className="btn" onClick={() => { setTake(null); void start(); }}>↺ Ghi lại</button>
              <button className="btn pri" disabled={!mine} title={!mine ? 'Đánh dấu ô xác nhận trước' : undefined} onClick={() => void save()}>✓ Dùng bản này</button>
            </div></>}
        </>}
      </Dialog>
    </div>
  );
}
