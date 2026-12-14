// Account chrome: sign-in button / avatar menu, "Sách của tôi" shelf, version history, share dialog, conflict and guest-upload dialogs.
import { RIGHTS_LABEL, trackRefs, type Doc } from '@bs/shared';
import { lazy, Suspense, useEffect, useState, useSyncExternalStore } from 'react';
import { subscribeUserTracks, userTracks } from '../core/audio/tracks';
import { THEMES } from '../themes';
import { ApiError, api } from '../store/api';
import { cloudAudio } from '../store/audioLibrary';
import { CloudDocStore } from '../store/CloudDocStore';
import { createBook, deleteAccount, dismissGuestOffer, logout, openBook, signIn, uploadGuest, useAccount, type BookMeta } from './auth';
import { useEngine } from './engineContext';
import { Dialog } from './Dialog';
import { ask, askText } from './ask';

interface Revision { id: number; version: number; reason: 'autosave' | 'import' | 'restore' | 'conflict'; createdAt: string }
const REASON: Record<Revision['reason'], string> = { autosave: 'Tự động lưu', import: 'Nhập từ tệp', restore: 'Trước khi khôi phục', conflict: 'Bản không được chọn khi xung đột' };
const when = (s: string) => new Date(s).toLocaleString('vi-VN');
const close = () => useAccount.setState({ panel: null });
const Mailbox = lazy(() => import('./Mailbox')); // owner-only, so visitors and guests never load it

/** Runs an async action with a busy flag; failures become a toast. */
function useAction() {
  const engine = useEngine(), [busy, setBusy] = useState(false);
  const run = (f: () => Promise<unknown> | void) => {
    setBusy(true);
    Promise.resolve().then(f).catch((e: unknown) => engine.toast(e instanceof ApiError ? e.message : 'Không kết nối được máy chủ, thử lại nhé')).finally(() => setBusy(false));
  };
  return [busy, run] as const;
}


export function AccountMenu() {
  const user = useAccount(s => s.user), cloud = useAccount(s => s.store) instanceof CloudDocStore, engine = useEngine();
  const [open, setOpen] = useState(false), [, run] = useAction();
  if (!user) return <button className="acct-login" title="Đăng nhập bằng Google" aria-label="Đăng nhập bằng Google" onClick={signIn}><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.6 13.2l7.9 6.2C12.4 13.6 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z"/><path fill="#FBBC05" d="M10.5 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.2C.9 16.6 0 20.2 0 24s.9 7.4 2.6 10.8l7.9-6.2z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.3 0-11.6-4.1-13.5-9.9l-7.9 6.2C6.6 42.6 14.6 48 24 48z"/></svg>Đăng nhập</button>;
  const item = (label: string, f: () => unknown, cls = '') =>
    <button role="menuitem" className={cls} onClick={() => { setOpen(false); run(f as () => Promise<unknown>); }}>{label}</button>;
  return (
    <div className="acct" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }} onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }}>
      <button className="acct-av" title={user.email} aria-label="Tài khoản" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        {user.avatarUrl ? <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" /> : (user.name || user.email).slice(0, 1).toUpperCase()}
      </button>
      {open && (
        <div className="acct-menu" role="menu">
          <div className="acct-who"><b>{user.name || user.email}</b><small>{user.email}</small></div>
          {item('📚 Sách của tôi', () => useAccount.setState({ panel: 'shelf' }))}
          {cloud && item('🕘 Lịch sử phiên bản', () => useAccount.setState({ panel: 'history' }))}
          {item('⬇ Xuất JSON', async () => (await import('../core/editing/controller')).exportJSON(engine))} {/* lazy: the share viewer loads no editor code */}
          {item('Đăng xuất', logout)}
          {item('Xoá tài khoản', deleteAccount, 'warn')}
        </div>
      )}
    </div>
  );
}

function Shelf() {
  const engine = useEngine(), bookId = useAccount(s => s.bookId), hasGuest = useAccount(s => s.hasGuest), sharing = useAccount(s => s.sharing);
  const [books, setBooks] = useState<BookMeta[] | null>(null), [theme, setTheme] = useState('playroom'), [busy, run] = useAction();
  const reload = () => api<BookMeta[]>('/api/books').then(setBooks);
  useEffect(() => { if (sharing === null) run(reload); }, [sharing]); // eslint-disable-line react-hooks/exhaustive-deps -- on open and after the share dialog (🔗)

  const rename = (b: BookMeta) => run(async () => {
    const title = (await askText('Tên sách', b.title))?.trim();
    if (!title || title === b.title) return;
    if (b.id === bookId) { engine.doc.cover.title = title; engine.markDirty(); engine.commit(); } // the open book saves itself
    else {
      const cur = await api<{ version: number; doc: { cover: object } }>(`/api/books/${b.id}`);
      await api(`/api/books/${b.id}`, { method: 'PUT', headers: { 'if-match': String(cur.version) }, body: { doc: { ...cur.doc, cover: { ...cur.doc.cover, title } } } });
    }
    setBooks(bs => bs && bs.map(x => (x.id === b.id ? { ...x, title } : x)));
  });
  const remove = (b: BookMeta) => run(async () => {
    if (!await ask(`Xoá sách “${b.title}”? Sách sẽ biến mất khỏi kệ.`, 'Xoá')) return;
    // the open book's unsaved edits first: the server keeps an image only if a saved book still uses it
    const saved = await Promise.race([engine.saveNow().then(() => true, () => false), new Promise<boolean>(r => setTimeout(r, 10_000, false))]); // offline retries never settle
    if (!saved) { engine.toast('Chưa lưu được sách đang mở nên chưa xoá, thử lại sau nhé.'); return; }
    await api(`/api/books/${b.id}`, { method: 'DELETE' });
    const rest = (books ?? []).filter(x => x.id !== b.id);
    if (b.id === bookId) openBook(rest[0]?.id ?? await createBook('playroom'));
    else setBooks(rest);
  });

  return (
    <Dialog title="Sách của tôi" onClose={close}>
      {!books ? <p className="muted">Đang tải…</p> : (
        <ul className="shelf">
          {hasGuest && (
            <li><span><b>Sách trên máy này</b><small>Chưa có trong tài khoản</small></span>
              <button className="btn pri" disabled={busy} onClick={() => run(uploadGuest)}>Đưa lên</button></li>
          )}
          {books.map(b => (
            <li key={b.id} className={b.id === bookId ? 'on' : ''}>
              <span><b>{b.shared && <span title="Đang chia sẻ">🔗 </span>}{b.title || 'Chưa đặt tên'}</b><small>{THEMES[b.themeKey]?.name ?? b.themeKey} · {when(b.updatedAt)} · <span aria-label={`${b.likeCount} lượt yêu thích`}>♥ {b.likeCount}</span>{b.unreadCount > 0 && <> · <span aria-label={`${b.unreadCount} thư chưa đọc`}>✉ {b.unreadCount}</span></>}</small></span>
              <button className="btn" disabled={busy || b.id === bookId} onClick={() => openBook(b.id)}>{b.id === bookId ? 'Đang mở' : 'Mở'}</button>
              <button className="btn" disabled={busy} onClick={() => useAccount.setState({ sharing: b.id })}>Chia sẻ</button>
              <button className="btn" disabled={busy} onClick={() => rename(b)}>Đổi tên</button>
              <button className="btn warn" disabled={busy} onClick={() => remove(b)}>Xoá</button>
            </li>
          ))}
        </ul>
      )}
      <div className="btns">
        <select value={theme} onChange={e => setTheme(e.target.value)} aria-label="Chủ đề sách mới">
          {Object.values(THEMES).filter(t => !t.comingSoon).map(t => <option key={t.key} value={t.key}>{t.name}</option>)}
        </select>
        <button className="btn pri" disabled={busy} onClick={() => run(async () => openBook(await createBook(theme)))}>＋ Sách mới</button>
      </div>
    </Dialog>
  );
}

function History() {
  const engine = useEngine(), store = useAccount(s => s.store) as CloudDocStore;
  const [revs, setRevs] = useState<Revision[] | null>(null), [busy, run] = useAction();
  useEffect(() => { run(() => api<Revision[]>(`/api/books/${store.bookId}/revisions`).then(setRevs)); }, [store]); // eslint-disable-line react-hooks/exhaustive-deps
  const restore = (r: Revision) => run(async () => {
    if (store.dirty) { engine.toast('Đang lưu thay đổi mới nhất, thử lại sau giây lát'); return; }
    if (!await ask(`Khôi phục phiên bản lúc ${when(r.createdAt)}? Bản hiện tại vẫn được giữ trong lịch sử.`, 'Khôi phục')) return;
    const b = await api<{ version: number; doc: Doc }>(`/api/books/${store.bookId}/revisions/${r.id}/restore`, { method: 'POST' });
    store.adopt(b.doc, b.version);
    close(); engine.toast('Đã khôi phục phiên bản ✓');
  });
  return (
    <Dialog title="Lịch sử phiên bản" onClose={close}>
      {!revs ? <p className="muted">Đang tải…</p> : !revs.length ? <p className="muted">Chưa có phiên bản nào.</p> : (
        <ul className="shelf">
          {revs.map(r => (
            <li key={r.id}><span><b>{when(r.createdAt)}</b><small>{REASON[r.reason]} · bản {r.version}</small></span>
              <button className="btn" disabled={busy} onClick={() => restore(r)}>Khôi phục</button></li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

interface ShareState { enabled: boolean; url: string | null; autoUpdate: boolean; publishedVersion: number | null; publishedAt: string | null; hasUnpublishedChanges: boolean }

/** "Chia sẻ" in the site nav, next to sign-in: the open book's share dialog (guests get the sign-in prompt). */
export function ShareButton() {
  return <button className="btn share-btn" onClick={() => useAccount.setState({ sharing: useAccount.getState().bookId ?? '' })}>
    <svg viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" /></svg>Chia sẻ</button>;
}

function ShareDialog({ id }: { id: string }) {
  const engine = useEngine(), user = useAccount(s => s.user), store = useAccount(s => s.store), bookId = useAccount(s => s.bookId);
  const [st, setSt] = useState<ShareState | null>(null), [busy, run] = useAction(), url = `/api/books/${id}/share`;
  const done = () => useAccount.setState({ sharing: null });
  useEffect(() => { if (user) run(() => api<ShareState>(url).then(setSt)); }, [url]); // eslint-disable-line react-hooks/exhaustive-deps
  // uploaded songs of this book whose rights are not confirmed: publish leaves them out
  const tracks = useSyncExternalStore(subscribeUserTracks, userTracks), [other, setOther] = useState<Set<string> | null>(null), refs = id === bookId ? trackRefs(engine.doc) : other;
  useEffect(() => { if (user && id !== bookId) void api<{ doc: Doc }>(`/api/books/${id}`).then(r => setOther(trackRefs(r.doc)), () => undefined); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  const unconfirmed = tracks.filter(t => t.ref.startsWith('audio:') && !t.rightsConfirmed && refs?.has(t.ref));
  if (!user) return (
    <Dialog title="Chia sẻ sách" onClose={done}>
      <p>Đăng nhập bằng Google để chia sẻ sách</p>
      <div className="btns"><button className="btn pri" onClick={signIn}>Đăng nhập bằng Google</button></div>
    </Dialog>
  );
  const call = (path: string, body?: object) => run(async () => {
    // the share copies the server's doc: the open book's latest edits must be there first
    if (path !== '/rotate' && id === bookId && store instanceof CloudDocStore && store.dirty) { engine.toast('Đang lưu thay đổi mới nhất, thử lại sau giây lát'); return; }
    setSt(await api<ShareState>(url + path, { method: body ? 'PUT' : 'POST', body }));
  });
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
        {st.enabled && st.url && <>
          <div className="share-link"><input readOnly value={st.url} aria-label="Link chia sẻ" onFocus={e => e.target.select()} /><button className="btn" onClick={copy}>Sao chép</button></div>
          <label><input type="checkbox" checked={st.autoUpdate} disabled={busy} onChange={e => call('', { autoUpdate: e.target.checked })} /> Tự động cập nhật khi tôi sửa</label>
          <div className="btns">
            <button className="btn pri" disabled={busy} onClick={() => call('/publish')}>Cập nhật bản chia sẻ{st.hasUnpublishedChanges && <span className="badge">Có thay đổi chưa chia sẻ</span>}</button>
            <button className="btn warn" disabled={busy} onClick={() => void ask('Tạo link mới? Link cũ sẽ ngừng hoạt động ngay.', 'Tạo link mới').then(ok => { if (ok) call('/rotate'); })}>Tạo link mới</button>
          </div>
          {st.publishedAt && <p className="muted">Cập nhật lần cuối: {when(st.publishedAt)}</p>}
        </>}
      </div>}
    </Dialog>
  );
}

/** Account dialogs; rendered inside <SceneCanvas> (they talk to the engine). */
export function AccountLayer() {
  const panel = useAccount(s => s.panel), sharing = useAccount(s => s.sharing), conflict = useAccount(s => s.conflict), guestOffer = useAccount(s => s.guestOffer);
  const [busy, run] = useAction();
  if (conflict) return (
    <Dialog title="Sách đã được sửa ở nơi khác">
      <p>Cuốn sách này vừa được lưu từ một máy hoặc thẻ trình duyệt khác. Chọn bản muốn dùng — bản còn lại vẫn được cất trong “Lịch sử phiên bản”.</p>
      <div className="btns"><button className="btn pri" onClick={() => conflict('local')}>Giữ bản trên máy này</button><button className="btn" onClick={() => conflict('server')}>Dùng bản trên máy chủ</button></div>
    </Dialog>
  );
  if (guestOffer) return (
    <Dialog title="Đưa cuốn sách trên máy này vào tài khoản?">
      <p>Cuốn sách bạn làm khi chưa đăng nhập vẫn nằm trên máy này. Đưa lên để mở được ở mọi nơi.</p>
      <div className="btns">
        <button className="btn pri" disabled={busy} onClick={() => run(async () => { await uploadGuest(); dismissGuestOffer(); })}>Đưa lên</button>
        <button className="btn" disabled={busy} onClick={dismissGuestOffer}>Để sau</button>
      </div>
    </Dialog>
  );
  return <>
    {panel === 'shelf' ? <Shelf /> : panel === 'history' ? <History /> : panel === 'mailbox' ? <Suspense><Mailbox /></Suspense> : null}
    {sharing !== null && <ShareDialog id={sharing} />}
  </>;
}
