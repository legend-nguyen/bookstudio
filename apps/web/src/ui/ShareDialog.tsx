// The share dialog ("Chia sẻ sách"), split from Account.tsx so share-link viewers and guests never load it (video library, link-preview picture, QR).
import { keepVideos, parseDoc, RIGHTS_LABEL, trackRefs, VIDEO_RIGHTS_LABEL, videoIds, type Doc, type ImageSize, type UserVideo } from '@bs/shared';
import { lazy, Suspense, useEffect, useState, useSyncExternalStore, type FormEvent } from 'react';
import { subscribeUserTracks, userTracks } from '../core/audio/tracks';
import { loadTheme } from '../themes';
import { ApiError, api } from '../store/api';
import type { UrlMap } from '../store/assetUrls';
import { cloudAudio } from '../store/audioLibrary';
import { CloudDocStore } from '../store/CloudDocStore';
import { videoLib } from '../store/videoLibrary';
import { DAY, expired, ShareBadges, useAction, views, when } from './Account';
import { ask } from './ask';
import { signIn, useAccount } from './auth';
import { Dialog } from './Dialog';
import { useEngine } from './engineContext';
import { coverHash, uploadOg } from './ogImage';

const QrPanel = lazy(() => import('./QrPanel')); // only when "Mã QR" is opened
const localYmd = (d: Date) => d.toLocaleDateString('sv'); // YYYY-MM-DD in the user's time zone
/** The end of a picked day (date input) in the user's time zone, as an ISO instant. */
const endOfDay = (ymd: string) => { const [y, m, d] = ymd.split('-').map(Number); return new Date(y!, m! - 1, d!, 23, 59, 59).toISOString(); };
const rel = (u: string) => { const x = new URL(u); return x.pathname + x.search; }; // same origin in prod; dev serves /og via the proxy
const urlOf = (m?: UrlMap) => (ref: string, size: ImageSize = 'full') => {
  if (!ref.startsWith('asset:')) return ref;
  const id = ref.slice(6);
  return m?.[id]?.[size] ?? `/api/assets/${id}${size === 'thumb' ? '?size=thumb' : ''}`;
};

interface ShareState { enabled: boolean; url: string | null; autoUpdate: boolean; publishedVersion: number | null; publishedAt: string | null; hasUnpublishedChanges: boolean; hasPassword: boolean; expiresAt: string | null; viewCount: number; lastViewedAt: string | null;
  og: { url: string; title: string; description: string; image: string } | null; ogHash: string | null; ogUpload?: boolean }

export default function ShareDialog({ id }: { id: string }) {
  const engine = useEngine(), user = useAccount(s => s.user), store = useAccount(s => s.store), bookId = useAccount(s => s.bookId);
  const [st, setSt] = useState<ShareState | null>(null), [busy, run] = useAction(), url = `/api/books/${id}/share`;
  const done = () => useAccount.setState({ sharing: null });
  // uploaded songs of this book whose rights are not confirmed: publish leaves them out
  const tracks = useSyncExternalStore(subscribeUserTracks, userTracks), [other, setOther] = useState<{ doc: Doc; assetUrls?: UrlMap } | null>(null);
  const doc = id === bookId ? engine.doc : other?.doc ?? null, refs = doc && trackRefs(doc);
  const assetUrl = id === bookId ? (r: string, z?: ImageSize) => store!.assetUrl(r, z) : urlOf(other?.assetUrls);
  const [editPw, setEditPw] = useState(false), [pw, setPw] = useState(''), [showPw, setShowPw] = useState(false), [pwErr, setPwErr] = useState('');
  const [pick, setPick] = useState<string | null>(null), [qr, setQr] = useState(false), [ogBusy, setOgBusy] = useState(false);
  // the link preview picture follows the published cover; only drawn when the doc here is exactly the published one (never leaks unpublished edits)
  const got = (s: ShareState, force = false, d = doc, au = assetUrl) => {
    setSt(s);
    // a password link never shows its preview picture (the server serves the generic one): nothing to draw
    if (!d || !store || !s.enabled || s.ogUpload === false || s.hasPassword || s.publishedVersion === null || s.hasUnpublishedChanges || (id === bookId && store instanceof CloudDocStore && store.dirty)) return;
    setOgBusy(true);
    void (async () => {
      // as published: without the clips whose rights are not confirmed (their posters must not reach a public picture)
      const ok = new Set((await videoLib.list()).clips.filter(c => c.rightsConfirmed).map(c => c.id)), pub = keepVideos(d, i => ok.has(i));
      if (force || s.ogHash !== await coverHash(pub)) setSt(await uploadOg<ShareState>(id, pub, au));
    })()
      .catch((e: unknown) => engine.toast(e instanceof ApiError ? e.message : 'Chưa tạo được ảnh xem trước')).finally(() => setOgBusy(false));
  };
  useEffect(() => {
    if (!user) return;
    run(async () => {
      const [s, b] = await Promise.all([
        api<ShareState>(url),
        id === bookId ? null : api<{ doc: unknown; assetUrls?: UrlMap }>(`/api/books/${id}`).then(async r => { const d = parseDoc(r.doc); await loadTheme(d.theme); return { doc: d, assetUrls: r.assetUrls }; }),
      ]);
      if (b) setOther(b);
      got(s, false, id === bookId ? engine.doc : b?.doc ?? null, id === bookId ? (r, z) => store!.assetUrl(r, z) : urlOf(b?.assetUrls));
    });
  }, [url]); // eslint-disable-line react-hooks/exhaustive-deps
  // video clips in this book without the rights box: publish removes them from the shared copy
  const [clips, setClips] = useState<UserVideo[]>([]), vids = doc ? new Set(videoIds(doc)) : null;
  useEffect(() => { if (user) void videoLib.list().then(r => setClips(r.clips), () => undefined); }, [user]);
  const noRights = clips.filter(c => !c.rightsConfirmed && vids?.has(c.id));
  const unconfirmed = tracks.filter(t => t.ref.startsWith('audio:') && !t.rightsConfirmed && refs?.has(t.ref));
  if (!user) return (
    <Dialog title="Chia sẻ sách" onClose={done}>
      <p>Đăng nhập bằng Google để chia sẻ sách</p>
      <div className="btns"><button className="btn pri" onClick={signIn}>Đăng nhập bằng Google</button></div>
    </Dialog>
  );
  const call = (path: string, body?: object, after?: () => void) => run(async () => {
    // the share copies the server's doc: the open book's latest edits must be there first (password / expiry copy nothing)
    const gateOnly = body && ('password' in body || 'expiresAt' in body);
    if (path !== '/rotate' && !gateOnly && id === bookId && store instanceof CloudDocStore && store.dirty) { engine.toast('Đang lưu thay đổi mới nhất, thử lại sau giây lát'); return; }
    got(await api<ShareState>(url + path, { method: body ? 'PUT' : 'POST', body }));
    after?.();
  });
  const savePw = (e: FormEvent) => {
    e.preventDefault();
    if (pw.length < 4) { setPwErr('Mật khẩu cần ít nhất 4 ký tự.'); return; }
    call('', { password: pw }, () => { setEditPw(false); setPw(''); setShowPw(false); engine.toast('Đã lưu mật khẩu ✓'); });
  };
  const togglePw = (on: boolean) => {
    setPwErr(''); setPw('');
    if (on) setEditPw(true);
    else if (!st?.hasPassword) setEditPw(false);
    else void ask('Bỏ mật khẩu? Ai có link đều mở được sách.', 'Bỏ mật khẩu').then(ok => { if (ok) call('', { password: null }, () => setEditPw(false)); });
  };
  const expiry = pick ?? (st?.expiresAt ? 'date' : 'never');
  const setExpiry = (v: string) => { setPick(v); if (v === 'never') call('', { expiresAt: null }); else if (v !== 'date') call('', { expiresAt: new Date(Date.now() + +v * DAY).toISOString() }); };
  const copy = () => run(async () => { await navigator.clipboard.writeText(st!.url!); engine.toast('Đã sao chép link ✓'); });
  return (
    <Dialog title="Chia sẻ sách" onClose={done}>
      {!st ? <p className="muted">Đang tải…</p> : <div className="share">
        <label><input type="checkbox" checked={st.enabled} disabled={busy} onChange={e => call('', { enabled: e.target.checked })} /> Bất kỳ ai có link đều xem được</label>
        {unconfirmed.length > 0 && <div className="share-rights" role="note">
          <b>{unconfirmed.length} bài chưa xác nhận quyền sẽ không phát trên link chia sẻ</b>
          {unconfirmed.map(t => <label key={t.ref}><input type="checkbox" disabled={busy} onChange={() => run(async () => { await cloudAudio.patch(t.ref, { rightsConfirmed: true }); await cloudAudio.list(); })} /> “{t.title}”: {RIGHTS_LABEL}</label>)}
          <p className="muted">Bạn chịu trách nhiệm về quyền sử dụng bài nhạc. Xác nhận xong, bấm “Cập nhật bản chia sẻ”.</p>
        </div>}
        {noRights.length > 0 && <div className="share-rights" role="note">
          <b>{noRights.length} video chưa xác nhận quyền sẽ bị gỡ khỏi bản chia sẻ</b>
          {noRights.map((c, i) => <label key={c.id}><input type="checkbox" disabled={busy} onChange={() => run(async () => { await videoLib.patch(c.id, true); setClips((await videoLib.list()).clips); })} /> Video {i + 1} ({Math.round(c.durationMs / 1000)} s): {VIDEO_RIGHTS_LABEL}</label>)}
          <p className="muted">Bạn chịu trách nhiệm về quyền sử dụng video. Xác nhận xong, bấm “Cập nhật bản chia sẻ”.</p>
        </div>}
        {st.enabled && st.url && <>
          <div className="share-link"><input readOnly value={st.url} aria-label="Link chia sẻ" onFocus={e => e.target.select()} /><button className="btn" onClick={copy}>Sao chép</button></div>
          <label><input type="checkbox" checked={st.autoUpdate} disabled={busy} onChange={e => call('', { autoUpdate: e.target.checked })} /> Tự động cập nhật khi tôi sửa</label>
          <div className="btns">
            <button className="btn pri" disabled={busy} onClick={() => call('/publish')}>Cập nhật bản chia sẻ{st.hasUnpublishedChanges && <span className="badge">Có thay đổi chưa chia sẻ</span>}</button>
            <button className="btn warn" disabled={busy} onClick={() => void ask('Tạo link mới? Link cũ sẽ ngừng hoạt động ngay.', 'Tạo link mới').then(ok => { if (ok) call('/rotate'); })}>Tạo link mới</button>
          </div>
          {st.publishedAt && <p className="muted">Cập nhật lần cuối: {when(st.publishedAt)}</p>}
          {st.og && <figure className="og-card" aria-label="Xem trước khi gửi link">
            <img src={rel(st.og.image)} alt="" width={1200} height={630} />
            <figcaption><small>{new URL(st.og.url).host}</small><b>{st.og.title}</b><span>{st.og.description}</span></figcaption>
          </figure>}
          {!st.hasPassword && st.ogUpload !== false && <div className="btns"><button className="btn" disabled={busy || ogBusy || st.hasUnpublishedChanges} title={st.hasUnpublishedChanges ? 'Bấm “Cập nhật bản chia sẻ” trước' : undefined} onClick={() => got(st, true)}>{ogBusy ? 'Đang tạo ảnh xem trước…' : 'Tạo lại ảnh xem trước'}</button></div>}
          <p className="muted">Zalo, Facebook có thể giữ ảnh xem trước cũ một thời gian. “Tạo link mới” luôn cho ảnh mới.</p>
          <p className="share-stat">{views(st.viewCount, st.lastViewedAt)}<ShareBadges hasPassword={st.hasPassword} expiresAt={st.expiresAt} /></p>
          <label><input type="checkbox" checked={st.hasPassword || editPw} disabled={busy} onChange={e => togglePw(e.target.checked)} /> Bảo vệ bằng mật khẩu</label>
          {editPw ? <form className="pw-field" onSubmit={savePw}>
            <input type={showPw ? 'text' : 'password'} value={pw} onChange={e => { setPw(e.target.value); setPwErr(''); }} maxLength={128} autoComplete="new-password" autoFocus
              placeholder="Ít nhất 4 ký tự" aria-label={st.hasPassword ? 'Mật khẩu mới' : 'Mật khẩu'} aria-invalid={!!pwErr} aria-describedby="pw-err" />
            <button type="button" className="btn" onClick={() => setShowPw(!showPw)} aria-pressed={showPw} aria-label={showPw ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}>{showPw ? 'Ẩn' : 'Hiện'}</button>
            <button className="btn pri" disabled={busy}>Lưu</button>
            {st.hasPassword && <button type="button" className="btn" onClick={() => { setEditPw(false); setPwErr(''); }}>Huỷ</button>}
          </form> : st.hasPassword && <div className="btns"><button className="btn" disabled={busy} onClick={() => setEditPw(true)}>Đổi mật khẩu</button></div>}
          {pwErr && <p id="pw-err" className="err" role="alert">{pwErr}</p>}
          <label>Hết hạn
            <select value={expiry} disabled={busy} onChange={e => setExpiry(e.target.value)}>
              <option value="never">Không hết hạn</option><option value="1">1 ngày</option><option value="7">7 ngày</option><option value="30">30 ngày</option><option value="date">Chọn ngày…</option>
            </select>
            {expiry === 'date' && <input type="date" aria-label="Ngày hết hạn" min={localYmd(new Date())} disabled={busy} value={st.expiresAt ? localYmd(new Date(st.expiresAt)) : ''} onChange={e => { if (e.target.value) call('', { expiresAt: endOfDay(e.target.value) }); }} />}
          </label>
          {st.expiresAt && <p className="muted">{expired(st.expiresAt) ? 'Link đã hết hạn lúc' : 'Link hết hạn lúc'} {when(st.expiresAt)}{' '}
            <button className="btn" disabled={busy} onClick={() => call('', { expiresAt: new Date(Math.max(Date.now(), Date.parse(st.expiresAt!)) + 7 * DAY).toISOString() })}>Gia hạn thêm 7 ngày</button></p>}
          <details className="share-qr-box" onToggle={e => setQr(e.currentTarget.open)}>
            <summary>Mã QR</summary>
            {qr && doc && <Suspense fallback={<p className="muted">Đang tạo mã…</p>}><QrPanel url={st.url} title={doc.cover.title} themeKey={doc.theme} /></Suspense>}
          </details>
        </>}
      </div>}
    </Dialog>
  );
}
