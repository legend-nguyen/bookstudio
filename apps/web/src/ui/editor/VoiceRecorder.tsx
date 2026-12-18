// 🎤 Voice note recorder of the editor (phase 20a): the shared <VoiceRecorder> for the voice element `useUi.recorder`, saving to
// the user's library (bucket / this device), plus the list of clips already saved.
import { mb, VOICE_LIMITS, type UserTrack, type VoiceElement } from '@bs/shared';
import { useEffect, useState } from 'react';
import { fmtMs } from '../../core/render';
import { useAccount } from '../auth';
import { useEngine } from '../engineContext';
import { useUi } from '../store';
import { VoiceRecorder } from '../VoiceRecorder';
import { useCtl } from './fields';
import { libOf, removeUpload } from './SoundPanels';

/** Point the element at a clip (just saved, or picked from the list); the played length is after the silence trim. */
function pointAt(el: VoiceElement, ref: string, t: { durationMs: number; peaks?: number[] | null; startMs?: number; endMs?: number }) {
  el.src = ref; if (t.peaks) el.peaks = t.peaks; else delete el.peaks;
  if (t.startMs !== undefined && t.endMs !== undefined) { el.startMs = t.startMs; el.endMs = t.endMs; } else { delete el.startMs; delete el.endMs; }
  el.durationMs = (t.endMs ?? t.durationMs) - (t.startMs ?? 0);
}

export function VoiceRecorderHost() {
  const id = useUi(s => s.recorder), engine = useEngine();
  const el = id ? [engine.doc.cover, ...engine.doc.pages].flatMap(s => s.elements).find((e): e is VoiceElement => e.id === id && e.type === 'voice') : undefined;
  return el ? <ElementRecorder key={el.id} el={el} /> : null;
}

function ElementRecorder({ el }: { el: VoiceElement }) {
  const engine = useEngine(), ctl = useCtl(), bookId = useAccount(s => s.bookId), lib = libOf(engine);
  const [clips, setClips] = useState<{ clips: UserTrack[]; used: { count: number; bytes: number } } | null>(null);
  const close = () => useUi.setState({ recorder: null });
  const refresh = () => lib?.voices().then(setClips, () => undefined);
  useEffect(() => { void refresh(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const choose = (ref: string, t: Parameters<typeof pointAt>[2]) => { pointAt(el, ref, t); engine.book.markAll(); ctl.changed(); engine.commit(); close(); };

  const lim = lib?.cloud ? 'account' : 'guest';
  return (
    <VoiceRecorder title={el.src ? '🎤 Ghi lại lời nhắn' : '🎤 Ghi âm lời nhắn'} name={el.label?.trim() || 'Lời nhắn'} lib={lib} onSaved={choose} onClose={close}>
      {lib && clips && clips.clips.length > 0 && <>
        <h4>Lời nhắn đã ghi <small>{clips.used.count}/{VOICE_LIMITS[lim].count} · {mb(clips.used.bytes)}/{mb(VOICE_LIMITS[lim].bytes)} MB{lim === 'guest' ? ' · trên máy này' : ''}</small></h4>
        <div className="pagelist">{clips.clips.map(t => <div key={t.ref} className="pg trk">
          <span>{t.title} <small>{fmtMs(t.durationMs)}</small></span>
          <button className="btn" onClick={() => choose(t.ref, { durationMs: t.durationMs, peaks: t.peaks ?? null })}>Dùng</button>
          <button className="btn warn" aria-label={'Xoá ' + t.title} onClick={() => void removeUpload(engine, lib, t, bookId, 'lời nhắn').then(ok => { if (ok) { if (el.src === t.ref) close(); else void refresh(); } })}>✕</button>
        </div>)}</div>
      </>}
    </VoiceRecorder>
  );
}
