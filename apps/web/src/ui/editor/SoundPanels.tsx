// 🎵 Âm thanh tab: background music (settings, playlist, library) on the left; page-turn sound and music credits on the right.
import { mb, RIGHTS_LABEL, SLIDESHOW_DEFAULTS, trackUsage, type AudioUsage, type TrackRef, type UserTrack } from '@bs/shared';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Engine } from '../../core/engine';
import { allTracks, subscribeUserTracks, themeTracks, trackInfo, userTracks, type TrackInfo } from '../../core/audio/tracks';
import { ApiError } from '../../store/api';
import { cloudAudio, localAudio, prepareAudio, type Library } from '../../store/audioLibrary';
import { CloudDocStore } from '../../store/CloudDocStore';
import { IndexedDbDocStore } from '../../store/IndexedDbDocStore';
import { ask } from '../ask';
import { useAccount } from '../auth';
import { useDoc, useEngine } from '../engineContext';
import { useUi } from '../store';
import { startSlideshow } from '../Slideshow';
import { bind, clickable, NumberField, SelectField, setPath, ToggleField } from './fields';

const label = (t: TrackInfo | null, ref: string) => t ? t.title + (t.artist ? ' — ' + t.artist : '') : `Bài không còn (${ref})`;

/** ▶ / ❚❚ "Nghe thử": plays in edit mode until pressed again, the tab is left or the editor closes. */
function Preview({ r }: { r: TrackRef }) {
  const audio = useEngine().audio; useUi(u => u.audio);
  const on = audio.previewing === r;
  return <i title="Nghe thử" aria-label="Nghe thử" aria-pressed={on} {...clickable(() => audio.setPreview(on ? null : r))}>{on ? '❚❚' : '▶'}</i>;
}

export function SoundToolbox() {
  const engine = useEngine(); useDoc();
  const m = engine.music, th = engine.theme, [drag, setDrag] = useState<number | null>(null);
  useEffect(() => () => engine.audio.setPreview(null), [engine]);
  const onSet = (_k: string, live: boolean) => { engine.audio.sync(); if (!live) engine.commit(); };
  const set = (pl: TrackRef[]) => bind(m, 'playlist', onSet).set(pl, false);
  const move = (i: number, j: number) => { if (j < 0 || j >= m.playlist.length || i === j) return; const a = [...m.playlist], [x] = a.splice(i, 1); a.splice(j, 0, x!); set(a); };
  const lib = (ts: TrackInfo[]) => <div className="pagelist">{ts.map(t => <div key={t.ref} className="pg trk"><span>{t.title}{t.artist && <small> — {t.artist}</small>}</span>
    <Preview r={t.ref} />
    <button className="btn" disabled={m.playlist.includes(t.ref)} aria-label={'Thêm vào danh sách: ' + t.title} onClick={() => set([...m.playlist, t.ref])}>＋</button></div>)}</div>;
  const gens = allTracks().filter(t => t.kind === 'gen').sort((a, b) => +(b.theme?.key === th.key) - +(a.theme?.key === th.key)), files = themeTracks(th).filter(t => t.kind === 'file');
  return (
    <aside className="panel left" id="left">
      <div className="sec"><h3>🎵 Nhạc nền</h3>
        <ToggleField label="Bật nhạc nền" b={bind(m, 'enabled', onSet)} />
        <ToggleField label="Tự phát khi mở bìa sách" b={bind(m, 'startOnOpen', onSet)} />
        <SelectField label="Cách phát" b={bind(m, 'mode', onSet)} opts={[['one', 'Lặp 1 bài'], ['loop', 'Lặp tất cả'], ['shuffle', 'Ngẫu nhiên']]} seg />
        <NumberField label="Âm lượng" b={bind(m, 'volume', onSet)} min={0} max={1} step={.05} def={.5} />
      </div>
      <div className="sec"><h3>Danh sách phát <small>kéo để đổi thứ tự</small></h3>
        {m.playlist.length ? <div className="pagelist">{m.playlist.map((r, i) => <div key={r} className={'pg trk' + (drag === i ? ' on' : '')} draggable
          onDragStart={e => { setDrag(i); e.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => setDrag(null)}
          onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); if (drag !== null) move(drag, i); setDrag(null); }}>
          <b>{i + 1}</b><span>{label(trackInfo(r), r)}</span>
          <Preview r={r} />
          <i title="Lên" aria-label="Chuyển lên" {...clickable(() => move(i, i - 1))}>↑</i>
          <i title="Xuống" aria-label="Chuyển xuống" {...clickable(() => move(i, i + 1))}>↓</i>
          <i title="Bỏ khỏi danh sách" aria-label="Bỏ khỏi danh sách" {...clickable(() => set(m.playlist.filter(x => x !== r)))}>✕</i>
        </div>)}</div> : <p className="note">Danh sách trống — sách sẽ im lặng, trừ những trang có nhạc riêng. Thêm bài từ thư viện bên dưới.</p>}
      </div>
      <div className="sec"><h3>Nhạc tạo tự động</h3>{lib(gens)}
        <p className="note">Nhạc được máy tạo ra ngay khi phát — không tải gì, chơi mãi không lặp.</p></div>
      <div className="sec"><h3>Nhạc mẫu của chủ đề</h3>{files.length ? lib(files) : <p className="note">Chủ đề này chưa có bài nhạc mẫu.</p>}</div>
      <MyTracks add={r => set([...m.playlist, r])} inList={r => m.playlist.includes(r)} />
    </aside>
  );
}

/** Out of the open book first, and saved, so the server's own clean-up on delete does not race this tab's next save. */
async function stripTrack(engine: Engine, ref: TrackRef) {
  const m = engine.music; m.playlist = m.playlist.filter(r => r !== ref);
  for (const p of engine.doc.pages) if (p.music === ref) delete p.music;
  for (const s of [engine.doc.cover, ...engine.doc.pages]) s.elements = s.elements.filter(e => !(e.type === 'voice' && e.src === ref));
  engine.audio.stopVoice(); engine.setSelection(engine.sel.surf, null); engine.book.markAll();
  if (engine.audio.previewing === ref) engine.audio.setPreview(null);
  engine.audio.sync(); engine.commit(); await engine.store.save(engine.doc);
}

/** Re-renders when the user's song list changes (upload, rename, delete, store switch). */
export const useUserTracks = () => useSyncExternalStore(subscribeUserTracks, userTracks);
const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.round(ms / 1000) % 60).padStart(2, '0')}`;
export const errText = (e: unknown) => (e instanceof Error ? e.message : 'Không kết nối được máy chủ, thử lại nhé');
/** The library of the open book's store; null for a share link. */
export const libOf = (engine: Engine): Library | null => (engine.store instanceof CloudDocStore ? cloudAudio : engine.store instanceof IndexedDbDocStore ? localAudio : null);
/** Delete an uploaded song / voice note after a confirmation listing where it is used (this book and, signed in, the others). */
export async function removeUpload(engine: Engine, lib: Library, t: UserTrack, bookId: string | null, noun = 'bài') {
  try {
    const here = trackUsage(engine.doc, t.ref), others = lib === cloudAudio ? (await cloudAudio.usage(t.ref)).filter(b => b.bookId !== bookId) : [];
    const where = [...(here.length ? [`sách đang mở (${here.join(', ')})`] : []), ...others.map(b => `“${b.title || 'Sách chưa đặt tên'}” (${b.where.join(', ')})`)];
    if (!await ask(`Xoá ${noun} “${t.title}”?` + (where.length ? ` Đang được dùng ở: ${where.join('; ')} — những chỗ đó sẽ thôi phát ${noun} này.` : ''), 'Xoá')) return false;
    if (here.length) await stripTrack(engine, t.ref);
    await lib.remove(t.ref); engine.toast(`Đã xoá ${noun}`); return true;
  } catch (e) { engine.toast(e instanceof ApiError || e instanceof Error ? e.message : 'Không xoá được, thử lại nhé'); return false; }
}
interface Job { id: number; name: string; p: number; err?: string; ctrl: AbortController }
let jobSeq = 0;

/** "Bài của bạn": the account's songs (bucket) or, for a guest, the ones kept on this device. */
function MyTracks({ add, inList }: { add: (r: TrackRef) => void; inList: (r: TrackRef) => boolean }) {
  const engine = useEngine(), bookId = useAccount(s => s.bookId), tracks = useUserTracks();
  const lib = libOf(engine);
  const [used, setUsed] = useState<AudioUsage | null>(null), [jobs, setJobs] = useState<Job[]>([]), [over, setOver] = useState(false);
  const queue = useRef(Promise.resolve()), input = useRef<HTMLInputElement>(null);
  const refresh = () => lib?.list().then(setUsed, (e: unknown) => engine.toast(errText(e)));
  useEffect(() => { void refresh(); }, [lib]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!lib) return null;
  const job = (id: number, o: Partial<Job> | null) => setJobs(js => (o ? js.map(j => (j.id === id ? { ...j, ...o } : j)) : js.filter(j => j.id !== id)));
  // one upload at a time, in the order picked; each can be cancelled while it waits or uploads
  const pick = (files: FileList | null) => {
    for (const file of [...(files ?? [])]) {
      const j: Job = { id: ++jobSeq, name: file.name, p: 0, ctrl: new AbortController() };
      setJobs(js => [...js, j]);
      queue.current = queue.current.then(async () => {
        if (j.ctrl.signal.aborted) return;
        try { await lib.upload(await prepareAudio(file), p => job(j.id, { p }), j.ctrl.signal); job(j.id, null); await refresh(); }
        catch (e) { if (j.ctrl.signal.aborted) job(j.id, null); else job(j.id, { err: errText(e) }); }
      });
    }
    if (input.current) input.current.value = '';
  };
  const patch = (t: UserTrack, o: Parameters<typeof lib.patch>[1]) => lib.patch(t.ref, o).then(refresh, (e: unknown) => engine.toast(errText(e)));
  const remove = async (t: UserTrack) => { if (await removeUpload(engine, lib, t, bookId, 'bài nhạc')) await refresh(); };
  const lim = lib.limits;
  return (
    <div className="sec"><h3>Bài của bạn {!lib.cloud && <small>lưu trên máy này</small>}</h3>
      {used && <p className="note">Đã dùng {mb(used.bytes)} / {mb(lim.bytes)} MB · {used.count} / {lim.count} bài<br /><progress max={lim.bytes} value={used.bytes} aria-label="Dung lượng nhạc đã dùng" style={{ width: '100%' }} /></p>}
      <div className={'upload' + (over ? ' over' : '')} role="button" tabIndex={0} onClick={() => input.current?.click()} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.current?.click(); } }}
        onDragOver={e => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={e => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files); }}>
        🎵 Tải bài hát lên<small>mp3, m4a, ogg, webm · tối đa 15 MB, 10 phút mỗi bài</small>
      </div>
      <input ref={input} type="file" accept=".mp3,.m4a,.ogg,.oga,.opus,.webm,audio/mpeg,audio/mp4,audio/ogg,audio/webm" multiple hidden onChange={e => pick(e.target.files)} />
      {jobs.length > 0 && <div className="pagelist" aria-live="polite">{jobs.map(j => <div key={j.id} className="pg trk"><span>{j.name}{j.err ? <small className="err"> — {j.err}</small> : <progress max={1} value={j.p} aria-label={'Đang tải ' + j.name} style={{ width: '100%' }} />}</span>
        <i title={j.err ? 'Đóng' : 'Huỷ'} aria-label={j.err ? 'Đóng' : 'Huỷ tải lên: ' + j.name} {...clickable(() => { j.ctrl.abort(); job(j.id, null); })}>✕</i></div>)}</div>}
      {tracks.length ? <div className="pagelist">{tracks.map(t => <div key={t.ref} className="pg trk mine">
        <span>
          <input defaultValue={t.title} maxLength={120} aria-label="Tên bài" onBlur={e => { const v = e.target.value.trim(); if (v && v !== t.title) void patch(t, { title: v }); else e.target.value = t.title; }} />
          <input defaultValue={t.artist ?? ''} maxLength={120} placeholder="Ca sĩ" aria-label="Ca sĩ" onBlur={e => { const v = e.target.value.trim(); if (v !== (t.artist ?? '')) void patch(t, { artist: v || null }); }} />
          <small>{mmss(t.durationMs)} · {mb(t.bytes)} MB</small>
          {lib.cloud && <label className="rights"><input type="checkbox" checked={t.rightsConfirmed} onChange={e => void patch(t, { rightsConfirmed: e.target.checked })} /> {RIGHTS_LABEL}</label>}
        </span>
        <Preview r={t.ref} />
        <button className="btn" disabled={inList(t.ref)} aria-label={'Thêm vào danh sách: ' + t.title} onClick={() => add(t.ref)}>＋</button>
        <i title="Xoá bài" aria-label={'Xoá bài: ' + t.title} {...clickable(() => void remove(t))}>🗑</i>
      </div>)}</div> : <p className="note">Chưa có bài nào.</p>}
      <p className="note">{lib.cloud
        ? 'Bạn chịu trách nhiệm về quyền sử dụng các bài mình tải lên. Bài chưa xác nhận quyền chỉ phát cho bạn, không phát trên link chia sẻ.'
        : 'Bài nằm trên máy này, không có trong tệp xuất JSON. Đăng nhập để đưa lên tài khoản và chia sẻ.'}</p>
    </div>
  );
}

export function SoundInspector() {
  const engine = useEngine(); useDoc();
  const pt = engine.music.pageTurn, files = engine.theme.music.tracks, ss = engine.doc.slideshow ?? { ...SLIDESHOW_DEFAULTS };
  const onSet = (_k: string, live: boolean) => { if (!live) engine.commit(); };
  const onSS = (k: string, live: boolean) => { setPath(engine.doc, 'slideshow', ss); onSet(k, live); }; // the doc gets the settings on the first edit, not on render
  return (
    <aside className="panel right" id="right">
      <div className="sec"><h3>📄 Tiếng lật giấy</h3>
        <ToggleField label="Phát tiếng khi lật trang" b={bind(pt, 'enabled', onSet)} />
        <SelectField label="Loại giấy" b={bind(pt, 'style', onSet)} opts={[['thin', 'Giấy mỏng'], ['thick', 'Giấy dày']]} seg />
        <NumberField label="Âm lượng" b={bind(pt, 'volume', onSet)} min={0} max={1} step={.05} def={.6} />
        <div className="btns" style={{ marginTop: 6 }}><button className="btn" onClick={() => engine.audio.turn(1, false, true)}>▶ Nghe thử</button></div>
      </div>
      <div className="sec"><h3>▶ Trình chiếu <small>tự lật trang, phát nhạc</small></h3>
        <NumberField label="Mỗi trang (giây)" b={bind(ss, 'seconds', onSS)} min={2} max={30} def={6} unit=" s" />
        <SelectField label="Máy quay" b={bind(ss, 'cameraMotion', onSS)} opts={[['gentle', 'Lướt nhẹ'], ['none', 'Đứng yên']]} seg />
        <ToggleField label="Bắt đầu từ bìa sách" b={bind(ss, 'startFromCover', onSS)} />
        <ToggleField label="Lặp lại khi hết sách" b={bind(ss, 'loop', onSS)} />
        <div className="btns" style={{ marginTop: 6 }}><button className="btn" onClick={() => startSlideshow(engine)}>▶ Xem thử</button></div>
        <p className="note">Từng trang có thể đặt thời gian riêng trong tab Trang. Khách bấm “▶ Trình chiếu” hoặc phím P để xem.</p>
      </div>
      <div className="sec"><h3>Nguồn nhạc</h3>
        {files.length ? <ul className="credits">{files.map(f => <li key={f.id}><b>{f.title}</b> — {f.artist}<br /><small>{f.license} · <a href={f.sourceUrl} target="_blank" rel="noopener noreferrer">nguồn</a></small></li>)}</ul>
          : <p className="note">Chủ đề này chỉ dùng nhạc tạo tự động bằng mã — không cần ghi nguồn.</p>}
      </div>
    </aside>
  );
}
