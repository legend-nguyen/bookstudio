// Letters (phase 13b): the themed look shared by the visitor panel and the owner's "Hộp thư", and the visitor panel
// itself (Viết thư · Sổ lưu bút · Thư của tôi). In the editor / owner view / guest book it is a preview with sample data.
import { CHAT_PLACEHOLDER, PX, PY } from '@bs/shared';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { mkCanvas } from '../core/canvas';
import { FONTS } from '../core/render';
import { ApiError, api } from '../store/api';
import type { CloudDocStore } from '../store/CloudDocStore';
import { SharedDocStore } from '../store/SharedDocStore';
import type { MailboxStyle, Theme } from '../themes/types';
import { ask } from './ask';
import { signIn, useAccount } from './auth';
import { useEngine, useSiteDoc } from './engineContext';

export type Visibility = 'private' | 'pending' | 'public';
export const MAX_LETTER = 500;

/* ---------- theme look ---------- */
const NEUTRAL: MailboxStyle = { paper: '#fffaf0', cardBg: '#ffffff', cardBorder: '#eadfcb', accent: '#6E3F18', nameFont: 'body', bodyFont: 'body', decoration: 'none' };
const papers = new Map<string, string>();
/** A theme background name is painted once per theme to a small JPEG; anything else is already CSS. */
function paperCss(th: Theme, paper: string) {
  const bg = th.backgrounds[paper];
  if (!bg) return paper;
  const k = th.key + ':' + paper;
  let v = papers.get(k);
  if (!v) { const [cv, c] = mkCanvas(PX / 2, PY / 2); c.scale(.5, .5); bg.draw(c, PX, PY, 0); v = `url(${cv.toDataURL('image/jpeg', .8)}) center/cover`; papers.set(k, v); }
  return v;
}
/** Class, CSS variables and per-card background for the current theme (re-read on a theme switch). */
export function useMailLook() {
  const th = (useSiteDoc(), useEngine().theme), m = th.ui.mailbox ?? NEUTRAL;
  const style = { '--mb-paper': paperCss(th, m.paper), '--mb-border': m.cardBorder, '--mb-accent': m.accent, '--mb-name': FONTS[m.nameFont], '--mb-body': FONTS[m.bodyFont] } as CSSProperties;
  const card = (i: number) => ({ '--mb-card': Array.isArray(m.cardBg) ? m.cardBg[i % m.cardBg.length] : m.cardBg }) as CSSProperties;
  return { cls: 'mb deco-' + m.decoration, style, card, deco: m.decoration };
}

const DECO: Partial<Record<MailboxStyle['decoration'], ReactNode>> = {
  pin: <svg viewBox="0 0 24 24"><circle cx="12" cy="9" r="6" fill="var(--mb-accent)" /><circle cx="10" cy="7" r="2" fill="#fff" opacity=".55" /><path d="M12 15v7" stroke="#7a6a5a" strokeWidth="1.6" strokeLinecap="round" /></svg>,
  stamp: <svg viewBox="0 0 64 44"><circle cx="18" cy="24" r="15" fill="none" stroke="#9a8a7a" strokeWidth="1.2" opacity=".6" /><path d="M2 18q8-5 16 0t16 0M2 26q8-5 16 0t16 0" fill="none" stroke="#9a8a7a" strokeWidth="1.2" opacity=".6" />
    <rect x="34" y="4" width="27" height="34" rx="1" fill="#fff" stroke="var(--mb-accent)" strokeWidth="1.5" strokeDasharray="2 2" /><rect x="38" y="8" width="19" height="20" fill="var(--mb-accent)" opacity=".75" /><path d="M40 25l5-7 4 5 3-3 4 5z" fill="#fff" opacity=".8" /></svg>,
  leaf: <svg viewBox="0 0 40 40"><path d="M6 34C6 16 18 6 36 4c-2 18-12 30-30 30z" fill="#6f8f4e" opacity=".85" /><path d="M6 34L30 10M14 26l-2-7M20 20l-1-7M20 20l7 1M14 26l7 1" stroke="#e8dcc0" strokeWidth="1" fill="none" /></svg>,
};
const Deco = ({ k }: { k: MailboxStyle['decoration'] }) => k === 'washi' ? <span className="mb-deco washi" aria-hidden /> : DECO[k] ? <span className={'mb-deco ' + k} aria-hidden>{DECO[k]}</span> : null;

const rtf = new Intl.RelativeTimeFormat('vi', { numeric: 'auto' });
const UNITS = [['year', 31536e3], ['month', 2592e3], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]] as const;
/** "2 giờ trước". */
export function ago(iso: string, now = Date.now()) {
  const s = (new Date(iso).getTime() - now) / 1000;
  for (const [u, n] of UNITS) if (Math.abs(s) >= n) return rtf.format(Math.round(s / n), u);
  return 'vừa xong';
}

export const Avatar = ({ name, url }: { name: string | null; url: string | null }) =>
  <span className="mb-av" aria-hidden>{url ? <img src={url} alt="" referrerPolicy="no-referrer" /> : (name || '?').slice(0, 1).toUpperCase()}</span>;

/** One themed letter card; `children` = badges / actions below the body. */
export function LetterCard({ look, i, name, avatarUrl, createdAt, body, clamp, children }: {
  look: ReturnType<typeof useMailLook>; i: number; name: string | null; avatarUrl: string | null; createdAt: string; body: string; clamp?: boolean; children?: ReactNode;
}) {
  return (
    <div className="mb-card" style={look.card(i)}>
      <Deco k={look.deco} />
      <div className="mb-head"><Avatar name={name} url={avatarUrl} /><b className="mb-name">{name || 'Khách'}</b><time dateTime={createdAt} title={new Date(createdAt).toLocaleString('vi-VN')}>{ago(createdAt)}</time></div>
      <p className={'mb-body' + (clamp ? ' clamp' : '')}>{body}</p>
      {children}
    </div>
  );
}

export const ENVELOPE = <svg viewBox="0 0 24 24" aria-hidden><rect x="3" y="5.5" width="18" height="13" rx="2" fill="currentColor" /><path d="M4 7l8 6 8-6" fill="none" stroke="var(--chat-bg,#fff)" strokeWidth="1.7" strokeLinejoin="round" /></svg>;

/** Envelope with the owner's unread badge: the FAB launcher in view mode and an editor top-bar button. */
export function MailboxButton({ store, className }: { store: CloudDocStore; className: string }) {
  const sub = useCallback((f: () => void) => store.onLetters(f), [store]);
  const n = useSyncExternalStore(sub, () => store.letters)?.unread ?? 0;
  return (
    <button type="button" className={className} title="Hộp thư" aria-label={n ? `Hộp thư · ${n} thư chưa đọc` : 'Hộp thư'} onClick={() => useAccount.setState({ panel: 'mailbox' })}>
      {ENVELOPE}{n > 0 && <span className="mb-badge" aria-hidden>{n > 99 ? '99+' : n}</span>}
    </button>
  );
}

/* ---------- cursor pages + infinite scroll ---------- */
interface Paged<T> { items: T[]; nextCursor: string | null }
/** Pages of `url` (null = nothing to load); <Sentinel/> at the list end loads the next one when it scrolls into view. */
export function usePaged<T>(url: string | null) {
  const [st, setSt] = useState<{ url: string | null; items: T[]; next: string | null | undefined; failed: boolean }>({ url, items: [], next: undefined, failed: false });
  const busy = useRef(false);
  if (st.url !== url) setSt({ url, items: [], next: undefined, failed: false }); // new filter / tab: start over
  const more = useCallback(() => {
    if (!url || busy.current || st.next === null || st.url !== url) return;
    busy.current = true;
    api<Paged<T>>(st.next ? `${url}${url.includes('?') ? '&' : '?'}cursor=${encodeURIComponent(st.next)}` : url)
      .then(r => setSt(s => (s.url === url ? { ...s, items: [...s.items, ...r.items], next: r.nextCursor, failed: false } : s)),
        () => setSt(s => (s.url === url ? { ...s, failed: true } : s)))
      .finally(() => { busy.current = false; });
  }, [url, st.next, st.url]);
  const setItems = (f: (xs: T[]) => T[]) => setSt(s => ({ ...s, items: f(s.items) }));
  const done = st.next === null || !url;
  // keyed by the item count: a fresh observer fires once more while the end is still visible (fills a tall panel)
  const sentinel = st.failed ? <button className="btn mb-retry" onClick={() => { setSt(s => ({ ...s, failed: false })); }}>Tải lại</button>
    : done ? null : <Sentinel key={st.items.length} onSeen={more} />;
  return { items: st.items, setItems, loading: st.next === undefined && !!url && !st.failed, done, sentinel };
}
function Sentinel({ onSeen }: { onSeen: () => void }) {
  const ref = useRef<HTMLDivElement>(null), cb = useRef(onSeen);
  useEffect(() => { cb.current = onSeen; });
  useEffect(() => {
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) cb.current(); });
    io.observe(ref.current!); return () => io.disconnect();
  }, []);
  return <div ref={ref} className="mb-more" aria-hidden>…</div>;
}

/** Tab key stays inside `el`; Esc calls onClose. For a modal's onKeyDown. */
export function trapKeys(e: KeyboardEvent<HTMLElement>, onClose: () => void) {
  if (e.key === 'Escape') { e.stopPropagation(); onClose(); return; }
  if (e.key !== 'Tab') return;
  const f = [...e.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled),[href],input:not(:disabled),textarea,select,[tabindex="0"]')].filter(x => x.offsetParent !== null);
  const first = f[0], last = f[f.length - 1];
  if (!first || !last) return;
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

/* ---------- visitor panel ---------- */
const STATUS: Record<Visibility, string> = { private: 'Chỉ chủ sách đọc được', pending: 'Đang chờ duyệt', public: 'Đã hiện trong sổ lưu bút' };
const BADGE: Record<Visibility, string> = { private: 'Riêng tư', pending: 'Chờ duyệt', public: 'Công khai' };
const H = 3600e3, NOW = Date.now();
const SAMPLE = [
  { id: -1, name: 'Lan Anh', avatarUrl: null, body: 'Cuốn sách xinh quá, chúc cả nhà luôn vui nhé!', createdAt: new Date(NOW - 2 * H).toISOString() },
  { id: -2, name: 'Minh Quân', avatarUrl: null, body: 'Lật từng trang mà thấy ấm áp ghê ✨', createdAt: new Date(NOW - 26 * H).toISOString() },
  { id: -3, name: 'Bảo Ngọc', avatarUrl: null, body: 'Cảm ơn vì đã chia sẻ những khoảnh khắc thật đẹp.', createdAt: new Date(NOW - 80 * H).toISOString() },
];
const MINE_SAMPLE = [{ id: -4, body: 'Chúc mừng nhé, hẹn gặp ở buổi tiệc!', allowPublic: true, visibility: 'pending' as Visibility, createdAt: new Date(NOW - 5 * H).toISOString() }];
interface PublicLetter { id: number; name: string | null; avatarUrl: string | null; body: string; createdAt: string }
interface MyLetter { id: number; body: string; allowPublic: boolean; visibility: Visibility; createdAt: string }

const SEND_ERR: Record<string, string> = {
  too_many: 'Bạn đã gửi khá nhiều thư rồi, nghỉ một lát rồi gửi tiếp nhé',
  mailbox_full: 'Hộp thư của cuốn sách này đã đầy, chưa nhận thêm thư được',
  cannot_send: 'Không gửi được thư tới cuốn sách này',
  owner: 'Đây là sách của bạn — thư của khách nằm trong Hộp thư',
  invalid: `Lời nhắn cần từ 1 đến ${MAX_LETTER} ký tự`, bad_request: `Lời nhắn cần từ 1 đến ${MAX_LETTER} ký tự`,
  unauthorized: 'Phiên đăng nhập đã hết, hãy đăng nhập lại', not_found: 'Link này không còn được chia sẻ',
};
export const errText = (e: unknown, map: Record<string, string> = SEND_ERR) =>
  !(e instanceof ApiError) ? 'Không kết nối được, kiểm tra mạng rồi thử lại nhé' : map[e.code] ?? e.message;
/** Code points after the server's normalisation (close enough: NFC + trim). */
export const letterLength = (s: string) => [...s.normalize('NFC').trim()].length;

type TabKey = 'write' | 'book' | 'mine';

/** Contents of the chat panel. `onClose` closes the popover / sheet. */
export function LetterPanel({ onClose }: { onClose: () => void }) {
  const cfg = useSiteDoc().chat, store = useAccount(s => s.store), user = useAccount(s => s.user), look = useMailLook();
  const shared = store instanceof SharedDocStore ? store : null;
  const [tab, setTab] = useState<TabKey>('write'), [pubCount, setPubCount] = useState(shared?.mailbox.publicCount ?? SAMPLE.length);
  const tabs: [TabKey, string][] = [['write', 'Viết thư']];
  if (!shared || shared.mailbox.guestbookEnabled) tabs.push(['book', `Sổ lưu bút (${pubCount})`]);
  if (!shared || user) tabs.push(['mine', 'Thư của tôi']);
  const onTabKey = (e: KeyboardEvent) => {
    const i = tabs.findIndex(t => t[0] === tab), d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (d) { const t = tabs[(i + d + tabs.length) % tabs.length]![0]; setTab(t); (e.currentTarget.querySelector(`[data-t=${t}]`) as HTMLElement | null)?.focus(); }
  };
  return (
    <div className={look.cls + ' mb-panel'} style={look.style} role="dialog" aria-label={cfg.title}>
      <header><b>{cfg.title}</b><button className="x" aria-label="Đóng" onClick={onClose}>×</button></header>
      {tabs.length > 1 && <div className="mb-tabs" role="tablist" onKeyDown={onTabKey}>
        {tabs.map(([k, l]) => <button key={k} data-t={k} role="tab" aria-selected={tab === k} tabIndex={tab === k ? 0 : -1} onClick={() => setTab(k)}>{l}</button>)}
      </div>}
      {!shared && <div className="mb-note" role="note">{store && 'bookId' in store
        ? <p><b>Bản xem thử</b> — khách thấy khung này khi mở link chia sẻ. Thư gửi ở đây không đi đâu cả; thư thật nằm trong Hộp thư.</p>
        : <><p><b>Bản xem thử</b> — lời nhắn hoạt động khi sách được chia sẻ. Thư gửi ở đây không đi đâu cả.</p><button type="button" className="btn pri" onClick={signIn}>Đăng nhập để nhận lời nhắn</button></>}</div>}
      <div className="mb-scroll" role="tabpanel">
        {tab === 'write' ? <Write shared={shared} onSent={v => { if (v === 'public') setPubCount(n => n + 1); }} />
          : tab === 'book' ? <Guestbook shared={shared} look={look} />
            : <Mine shared={shared} look={look} onGone={v => { if (v === 'public') setPubCount(n => Math.max(0, n - 1)); }} />}
      </div>
    </div>
  );
}

function Write({ shared, onSent }: { shared: SharedDocStore | null; onSent: (v: Visibility) => void }) {
  const engine = useEngine(), cfg = useSiteDoc().chat, user = useAccount(s => s.user);
  const [draft, setDraft] = useState(''), [pub, setPub] = useState(false), [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<Visibility | null>(null), [flying, setFlying] = useState(false);
  const n = letterLength(draft);
  if (shared && !user) {
    const back = location.pathname + location.search + '#thu'; // the panel reopens after the Google round trip
    return <>
      <p className="mb-greet">{cfg.greeting}</p>
      <a className="btn pri mb-login" href={`/api/auth/google?returnTo=${encodeURIComponent(back)}`}>Đăng nhập bằng Google để gửi lời nhắn</a>
    </>;
  }
  const done = (v: Visibility) => {
    setDraft(''); setPub(false); setSent(v); onSent(v);
    setFlying(!matchMedia('(prefers-reduced-motion: reduce)').matches);
  };
  const send = async () => {
    if (!n || n > MAX_LETTER || busy) return;
    if (!shared) { done(pub ? 'public' : 'private'); return; } // preview: nothing leaves the page
    setBusy(true);
    try { done((await api<{ id: number; visibility: Visibility }>(`/api/s/${encodeURIComponent(shared.token)}/messages`, { method: 'POST', body: { body: draft, allowPublic: pub } })).visibility); }
    catch (e) { engine.toast(errText(e)); if (e instanceof ApiError && e.status === 401) useAccount.setState({ user: null }); }
    finally { setBusy(false); }
  };
  if (flying) return <div className="mb-fly" onAnimationEnd={() => setFlying(false)}>{ENVELOPE}</div>;
  if (sent) return (
    <div className="mb-thanks" role="status">
      <div className="mb-card"><p className="mb-body">{cfg.autoReply}</p></div>
      <p className="mb-status">✉ {shared ? STATUS[sent] : 'Bản xem thử — thư chưa được gửi đi'}</p>
      <button className="btn" onClick={() => setSent(null)}>Viết thư khác</button>
    </div>
  );
  return (
    <form className="mb-write" onSubmit={e => { e.preventDefault(); void send(); }}>
      <p className="mb-greet">{cfg.greeting}</p>
      <textarea value={draft} onChange={e => setDraft(e.target.value)} placeholder={cfg.placeholder || CHAT_PLACEHOLDER} rows={4} aria-label="Lời nhắn" aria-describedby="mb-count" />
      <div className="mb-row">
        <div className="mb-chips">{cfg.replies.filter(Boolean).map((r, i) => <button key={i} type="button" onClick={() => setDraft(r)}>{r}</button>)}</div>
        <span id="mb-count" className={'mb-count' + (n > MAX_LETTER ? ' over' : '')}>{n}/{MAX_LETTER}</span>
      </div>
      <label className="mb-pub"><input type="checkbox" checked={pub} onChange={e => setPub(e.target.checked)} /> Cho phép hiện công khai
        <small>Tên và ảnh đại diện của bạn sẽ hiện cùng lời nhắn</small></label>
      <button className="btn pri mb-send" disabled={busy || !n || n > MAX_LETTER}>{busy ? 'Đang gửi…' : shared ? 'Gửi' : 'Gửi thử'}</button>
    </form>
  );
}

function Guestbook({ shared, look }: { shared: SharedDocStore | null; look: ReturnType<typeof useMailLook> }) {
  const p = usePaged<PublicLetter>(shared && `/api/s/${encodeURIComponent(shared.token)}/guestbook`), items = shared ? p.items : SAMPLE;
  return <>
    {!items.length && !p.loading && p.done && <p className="mb-empty">Chưa có lời nhắn nào trong sổ lưu bút.</p>}
    <ul className="mb-list">{items.map((l, i) => <li key={l.id}><LetterCard look={look} i={i} name={l.name} avatarUrl={l.avatarUrl} createdAt={l.createdAt} body={l.body} /></li>)}</ul>
    {p.sentinel}
  </>;
}

function Mine({ shared, look, onGone }: { shared: SharedDocStore | null; look: ReturnType<typeof useMailLook>; onGone: (v: Visibility) => void }) {
  const engine = useEngine(), user = useAccount(s => s.user);
  const p = usePaged<MyLetter>(shared && `/api/s/${encodeURIComponent(shared.token)}/messages/mine`), items = shared ? p.items : MINE_SAMPLE;
  const remove = async (l: MyLetter) => {
    if (!shared) { engine.toast('Bản xem thử — không có gì bị xoá'); return; }
    if (!await ask('Xoá lời nhắn này? Chủ sách sẽ không đọc được nữa.', 'Xoá')) return;
    try { await api(`/api/messages/${l.id}`, { method: 'DELETE' }); p.setItems(xs => xs.filter(x => x.id !== l.id)); onGone(l.visibility); engine.toast('Đã xoá lời nhắn'); }
    catch (e) { engine.toast(errText(e)); }
  };
  return <>
    {!items.length && !p.loading && p.done && <p className="mb-empty">Bạn chưa gửi lời nhắn nào cho cuốn sách này.</p>}
    <ul className="mb-list">{items.map((l, i) => (
      <li key={l.id}><LetterCard look={look} i={i} name={user?.name ?? 'Bạn'} avatarUrl={user?.avatarUrl ?? null} createdAt={l.createdAt} body={l.body}>
        <div className="mb-foot"><span className={'mb-badge-v ' + l.visibility}>{BADGE[l.visibility]}</span>
          <button type="button" className="mb-act warn" onClick={() => void remove(l)}>Xoá</button></div>
      </LetterCard></li>
    ))}</ul>
    {p.sentinel}
  </>;
}
