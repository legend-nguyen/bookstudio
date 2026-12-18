// Account chrome: sign-in button / avatar menu, "Sách của tôi" shelf, version history, share dialog, conflict and guest-upload dialogs.
import type { Doc } from '@bs/shared';
import { lazy, Suspense, useEffect, useState } from 'react';
import { loadAllThemes, loadTheme, THEMES } from '../themes';
import { ApiError, api } from '../store/api';
import { CloudDocStore } from '../store/CloudDocStore';
import { createBook, deleteAccount, dismissGuestOffer, logout, openBook, signIn, uploadGuest, useAccount, type BookMeta } from './auth';
import { useEngine } from './engineContext';
import { Dialog } from './Dialog';
import { ask, askText } from './ask';
import { ago } from './Letters';

interface Revision { id: number; version: number; reason: 'autosave' | 'import' | 'restore' | 'conflict'; createdAt: string }
const REASON: Record<Revision['reason'], string> = { autosave: 'Tự động lưu', import: 'Nhập từ tệp', restore: 'Trước khi khôi phục', conflict: 'Bản không được chọn khi xung đột' };
export const when = (s: string) => new Date(s).toLocaleString('vi-VN');
const close = () => useAccount.setState({ panel: null });
const Mailbox = lazy(() => import('./Mailbox')); // owner-only, so visitors and guests never load it
const TemplateGallery = lazy(() => Promise.all([import('./TemplateGallery'), loadAllThemes()]).then(([m]) => m)); // its previews draw every theme
const ShareDialog = lazy(() => import('./ShareDialog')); // owners only: video library, link-preview picture, QR
export const DAY = 864e5;
export const views = (n: number, last: string | null) => `👁 ${n.toLocaleString('vi-VN')} lượt xem${last ? ` · lần cuối ${ago(last)}` : ''}`;
export const expired = (iso: string) => Date.parse(iso) <= Date.now();
/** "Có mật khẩu" · "Hết hạn 20/12" / "Đã hết hạn" (dialog and shelf). */
export const ShareBadges = ({ hasPassword, expiresAt }: { hasPassword: boolean; expiresAt: string | null }) => <>
  {hasPassword && <span className="badge">Có mật khẩu</span>}
  {expiresAt && <span className="badge">{expired(expiresAt) ? 'Đã hết hạn' : `Hết hạn ${new Date(expiresAt).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })}`}</span>}
</>;

/** Runs an async action with a busy flag; failures become a toast. */
export function useAction() {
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
              <span><b>{b.shared && <span title="Đang chia sẻ">🔗 </span>}{b.title || 'Chưa đặt tên'}</b><small>{THEMES[b.themeKey]?.name ?? b.themeKey} · {when(b.updatedAt)} · <span aria-label={`${b.likeCount} lượt yêu thích`}>♥ {b.likeCount}</span>{b.unreadCount > 0 && <> · <span aria-label={`${b.unreadCount} thư chưa đọc`}>✉ {b.unreadCount}</span></>} · {views(b.viewCount, b.lastViewedAt)}{b.shared && <ShareBadges hasPassword={b.hasPassword} expiresAt={b.expiresAt} />}</small></span>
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
        <button className="btn pri" disabled={busy} onClick={() => useAccount.setState({ panel: 'templates' })}>＋ Sách mới từ mẫu</button>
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
    await loadTheme(b.doc.theme); store.adopt(b.doc, b.version);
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


/** "Chia sẻ" in the site nav, next to sign-in: the open book's share dialog (guests get the sign-in prompt). */
export function ShareButton() {
  return <button className="btn share-btn" onClick={() => useAccount.setState({ sharing: useAccount.getState().bookId ?? '' })}>
    <svg viewBox="0 0 24 24" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="m8.2 10.8 7.6-4.4M8.2 13.2l7.6 4.4" /></svg>Chia sẻ</button>;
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
    {panel === 'shelf' ? <Shelf /> : panel === 'history' ? <History /> : panel === 'mailbox' ? <Suspense><Mailbox /></Suspense> : panel === 'templates' ? <Suspense><TemplateGallery /></Suspense> : null}
    {sharing !== null && <Suspense><ShareDialog id={sharing} /></Suspense>}
  </>;
}
