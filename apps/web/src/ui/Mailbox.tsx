// The owner's "Hộp thư" (phase 13b): letters of the open cloud book, filters, approve / unpublish / delete / block, and
// "Đưa vào sách" (a bubble with msgRef on a page; a voice element for a voice wish, phase 20b). Lazy-loaded from <AccountLayer>; visitors never download it.
import { PY, type BubbleElement, type VoiceElement } from '@bs/shared';
import { useEffect, useRef, useState } from 'react';
import { mkCanvas } from '../core/canvas';
import { fontCss, wrapLines } from '../core/render';
import { freeSpot, newElement } from '../core/templates';
import type { Engine } from '../core/engine';
import { api } from '../store/api';
import type { CloudDocStore } from '../store/CloudDocStore';
import { ask } from './ask';
import { useAccount } from './auth';
import { useEngine } from './engineContext';
import { Avatar, errText, LetterCard, useMailLook, usePaged, VoiceWish, type Visibility, type WishVoice } from './Letters';
import { trapKeys } from './mailBits';

interface Letter {
  id: number; sender: { id: string; name: string | null; avatarUrl: string | null }; body: string; allowPublic: boolean;
  visibility: Visibility; createdAt: string; readAt: string | null; inBook: boolean; voice: (WishVoice & { id: string }) | null;
}
interface Blocked { userId: string; name: string | null; avatarUrl: string | null }
type Filter = 'unread' | 'all' | 'pending' | 'public';
const FILTERS: [Filter, string][] = [['unread', 'Chưa đọc'], ['all', 'Tất cả'], ['pending', 'Chờ duyệt'], ['public', 'Công khai']];
const ERR = { not_allowed: 'Người gửi chưa cho phép hiện công khai', not_found: 'Thư này không còn nữa' };
const NOT_PUBLIC = 'Người gửi chưa cho phép hiện công khai';
const close = () => useAccount.setState({ panel: null });

export default function Mailbox() {
  const engine = useEngine(), store = useAccount(s => s.store) as CloudDocStore, look = useMailLook();
  const [filter, setFilter] = useState<Filter>(() => (store.letters?.unread ? 'unread' : 'all'));
  const p = usePaged<Letter>(`/api/books/${store.bookId}/messages?filter=${filter}`);
  const [openId, setOpenId] = useState<number | null>(null), [blocking, setBlocking] = useState<Letter | null>(null), [placing, setPlacing] = useState<Letter | null>(null);
  const [blocked, setBlocked] = useState<Blocked[] | null>(null), [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const counts = (d: { unread?: number; pending?: number }) => { const c = store.letters ?? { unread: 0, pending: 0 }; store.setLetters({ unread: Math.max(0, c.unread + (d.unread ?? 0)), pending: Math.max(0, c.pending + (d.pending ?? 0)) }); };
  const patch = (id: number, o: Partial<Letter>) => p.setItems(xs => xs.map(x => (x.id === id ? { ...x, ...o } : x)));

  // fresh counts on open; focus goes in, and back to the launcher on close
  useEffect(() => {
    void store.refresh();
    const prev = document.activeElement as HTMLElement | null;
    box.current?.querySelector<HTMLElement>('[role=tab][aria-selected=true]')?.focus();
    return () => prev?.focus?.();
  }, [store]);

  // opening a letter marks it read; ids go to the server in one request per second (and on close)
  const unread = useRef(new Set<number>()), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flush = useRef(() => {
    clearTimeout(timer.current);
    const ids = [...unread.current].slice(0, 200); ids.forEach(i => unread.current.delete(i));
    if (ids.length) void api(`/api/books/${store.bookId}/messages/read`, { method: 'POST', body: { ids } }).catch(() => undefined);
    if (unread.current.size) timer.current = setTimeout(flush.current, 1000);
  });
  useEffect(() => () => flush.current(), []);
  const toggle = (l: Letter) => {
    setOpenId(openId === l.id ? null : l.id);
    if (l.readAt) return;
    patch(l.id, { readAt: new Date().toISOString() }); counts({ unread: -1 });
    unread.current.add(l.id); clearTimeout(timer.current); timer.current = setTimeout(flush.current, 1000);
  };

  const run = async (f: () => Promise<void>) => { setBusy(true); try { await f(); } catch (e) { engine.toast(errText(e, ERR)); } finally { setBusy(false); } };
  const flip = (l: Letter, to: 'approve' | 'unpublish') => run(async () => {
    const r = await api<{ visibility: Visibility }>(`/api/messages/${l.id}/${to}`, { method: 'POST' });
    patch(l.id, { visibility: r.visibility }); counts({ pending: to === 'approve' ? -1 : 1 });
  });
  const remove = (l: Letter) => void ask(`Xoá thư của ${l.sender.name || 'khách'}?${l.inBook ? ' Lời nhắn này cũng sẽ biến mất khỏi trang sách.' : ''}`, 'Xoá').then(ok => { if (ok) void run(async () => {
    await api(`/api/messages/${l.id}`, { method: 'DELETE' });
    p.setItems(xs => xs.filter(x => x.id !== l.id)); counts({ unread: l.readAt ? 0 : -1, pending: l.visibility === 'pending' ? -1 : 0 });
    if (l.inBook) void store.refresh(); // the server took the bubble out of the book: show that copy
  }); });
  const block = (l: Letter, del: boolean) => run(async () => {
    await api('/api/blocks', { method: 'POST', body: { userId: l.sender.id, deleteTheirLetters: del } });
    setBlocking(null); setBlocked(null);
    p.setItems(xs => del ? xs.filter(x => x.sender.id !== l.sender.id) : xs.map(x => (x.sender.id === l.sender.id && x.visibility === 'public' ? { ...x, visibility: 'pending' } : x)));
    void store.refresh(); // counts (and the book, when letters on its pages went with them)
    engine.toast(`Đã chặn ${l.sender.name || 'người gửi'}`);
  });
  const loadBlocked = () => run(async () => setBlocked(await api<Blocked[]>('/api/blocks')));
  const unblock = (b: Blocked) => run(async () => { await api(`/api/blocks/${b.userId}`, { method: 'DELETE' }); setBlocked(bs => bs && bs.filter(x => x.userId !== b.userId)); });

  /** ↑ ↓ Home End move between letters; Enter / Space opens one. */
  const listKey = (e: React.KeyboardEvent<HTMLUListElement>) => {
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>('.mb-item')], i = items.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key];
    if (to === undefined || i < 0 && e.key.startsWith('Arrow') === false) return;
    e.preventDefault(); items[Math.max(0, Math.min(items.length - 1, to))]?.focus();
  };

  const c = store.letters;
  return (
    <div className="dlg-bg" onClick={e => { if (e.target === e.currentTarget) close(); }}>
      <div ref={box} className={look.cls + ' mb-modal'} style={look.style} role="dialog" aria-modal="true" aria-label="Hộp thư" onKeyDown={e => trapKeys(e, () => (placing ? setPlacing(null) : blocking ? setBlocking(null) : close()))}>
        <header><b>Hộp thư</b><button className="x" aria-label="Đóng" onClick={close}>×</button></header>
        <div className="mb-tabs" role="tablist">
          {FILTERS.map(([k, l]) => {
            const n = k === 'unread' ? c?.unread : k === 'pending' ? c?.pending : 0;
            return <button key={k} role="tab" aria-selected={filter === k} onClick={() => { setFilter(k); setOpenId(null); }}>{l}{n ? ` (${n})` : ''}</button>;
          })}
        </div>
        <div className="mb-scroll">
          {!p.items.length && p.done && <p className="mb-empty">{filter === 'unread' ? 'Không còn thư chưa đọc 🎉' : 'Chưa có thư nào ở đây.'}</p>}
          <ul className="mb-list" onKeyDown={listKey}>{p.items.map((l, i) => {
            const open = openId === l.id;
            return (
              <li key={l.id} className={l.readAt ? '' : 'unread'}>
                <div className="mb-item" role="button" tabIndex={0} aria-expanded={open} onClick={() => toggle(l)}
                  onKeyDown={e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); toggle(l); } }}>
                  <LetterCard look={look} i={i} name={l.sender.name} avatarUrl={l.sender.avatarUrl} createdAt={l.createdAt} body={l.body} clamp={!open}>
                    {l.voice && <VoiceWish src={`/api/messages/${l.id}/voice-url`} voice={l.voice} />}
                    <div className="mb-foot">
                      {!l.readAt && <span className="mb-badge-v new">Mới</span>}
                      {l.visibility === 'public' && <span className="mb-badge-v public">Công khai</span>}
                      {l.visibility === 'pending' && <span className="mb-badge-v pending">Chờ duyệt</span>}
                      {l.inBook && <span className="mb-badge-v inbook">Đã đưa vào sách</span>}
                    </div>
                  </LetterCard>
                </div>
                {open && <div className="mb-actions">
                  {l.visibility === 'pending' && <button className="btn pri" disabled={busy} onClick={() => void flip(l, 'approve')}>Duyệt</button>}
                  {l.visibility === 'public' && <button className="btn" disabled={busy} onClick={() => void flip(l, 'unpublish')}>Ẩn khỏi sổ lưu bút</button>}
                  <button className="btn" disabled={busy || !l.allowPublic} title={l.allowPublic ? undefined : NOT_PUBLIC} aria-describedby={l.allowPublic ? undefined : 'mb-np'} onClick={() => setPlacing(l)}>Đưa vào sách</button>
                  {!l.allowPublic && <span id="mb-np" className="sr">{NOT_PUBLIC}</span>}
                  <button className="btn warn" disabled={busy} onClick={() => remove(l)}>Xoá</button>
                  <button className="btn warn" disabled={busy} onClick={() => setBlocking(l)}>Chặn người gửi</button>
                </div>}
              </li>
            );
          })}</ul>
          {p.sentinel}
          <details className="mb-blocked" onToggle={e => { if ((e.target as HTMLDetailsElement).open && !blocked) void loadBlocked(); }}>
            <summary>Đã chặn</summary>
            {!blocked ? <p className="muted">Đang tải…</p> : !blocked.length ? <p className="muted">Chưa chặn ai.</p>
              : <ul>{blocked.map(b => <li key={b.userId}><Avatar name={b.name} url={b.avatarUrl} /><span>{b.name || 'Không tên'}</span><button className="btn" disabled={busy} onClick={() => void unblock(b)}>Bỏ chặn</button></li>)}</ul>}
          </details>
        </div>
        {blocking && <BlockConfirm l={blocking} busy={busy} onCancel={() => setBlocking(null)} onOk={del => void block(blocking, del)} />}
        {placing && <PagePicker engine={engine} onCancel={() => setPlacing(null)} onOk={i => { putInBook(engine, placing, i); close(); }} />}
      </div>
    </div>
  );
}

function BlockConfirm({ l, busy, onCancel, onOk }: { l: Letter; busy: boolean; onCancel: () => void; onOk: (del: boolean) => void }) {
  const [del, setDel] = useState(false);
  return (
    <div className="mb-sub" role="alertdialog" aria-label="Chặn người gửi">
      <p>Chặn <b>{l.sender.name || 'người này'}</b>? Họ sẽ không gửi thư được cho các sách của bạn nữa, và thư công khai của họ rời khỏi sổ lưu bút.</p>
      <label><input type="checkbox" checked={del} onChange={e => setDel(e.target.checked)} /> Xoá cả thư của người này</label>
      <div className="btns"><button className="btn" autoFocus onClick={onCancel}>Huỷ</button><button className="btn warn" disabled={busy} onClick={() => onOk(del)}>Chặn</button></div>
    </div>
  );
}

/** Default: the first page titled like a guestbook ("Lời chúc", "lời nhắn"), else the open spread's right page. */
function defaultPage(engine: Engine) {
  const pages = engine.doc.pages, i = pages.findIndex(p => /lời chúc|lời nhắn/i.test(p.title));
  if (i >= 0) return i;
  const right = engine.book.visibleSurfaces().find(v => v.side === 'right')?.id;
  return Math.max(0, pages.findIndex(p => p.id === right));
}
function PagePicker({ engine, onCancel, onOk }: { engine: Engine; onCancel: () => void; onOk: (i: number) => void }) {
  const [i, setI] = useState(() => defaultPage(engine)), pages = engine.doc.pages;
  if (!pages.length) return <div className="mb-sub" role="alertdialog"><p>Sách chưa có trang nào.</p><div className="btns"><button className="btn" autoFocus onClick={onCancel}>Đóng</button></div></div>;
  return (
    <div className="mb-sub" role="alertdialog" aria-label="Đưa vào sách">
      <label>Đưa lời nhắn vào trang<select autoFocus value={i} onChange={e => setI(+e.target.value)}>
        {pages.map((p, k) => <option key={p.id} value={k}>Trang {k + 1}{p.title ? ` · ${p.title}` : ''}</option>)}
      </select></label>
      <div className="btns"><button className="btn" onClick={onCancel}>Huỷ</button><button className="btn pri" onClick={() => onOk(i)}>Đưa vào</button></div>
    </div>
  );
}

/** Adds a bubble quoting the letter (a voice element for a voice wish) in the first free spot of page `i`, then opens the editor on it, selected. */
function putInBook(engine: Engine, l: Letter, i: number) {
  const th = engine.theme, page = engine.doc.pages[i]!;
  const el = l.voice ? newElement('voice', th.palette, { src: `audio:${l.voice.id}`, label: `Lời chúc của ${l.sender.name || 'Khách'}`.slice(0, 60), msgRef: String(l.id),
    durationMs: l.voice.durationMs, ...(l.voice.peaks ? { peaks: l.voice.peaks } : {}) }, th.alias) as VoiceElement : bubble(engine, l);
  [el.x, el.y] = freeSpot(page.elements, el.w, el.h);
  page.elements.push(el);
  engine.markDirty(page.id); engine.commit();
  engine.setTab('page'); engine.setMode('edit');
  engine.goTo(engine.book.spreadOfPage(i));
  engine.setSelection(page.id, el.id);
}
function bubble(engine: Engine, l: Letter) {
  const th = engine.theme;
  const el = newElement('bubble', th.palette, { text: `“${l.body}” — ${l.sender.name || 'Khách'}`, msgRef: String(l.id), size: 22, w: 440 }, th.alias) as BubbleElement;
  const [, cx] = mkCanvas(1, 1), pad = Math.max(16, el.size * .7);
  cx.font = fontCss(el);
  el.h = Math.min(PY - 48, Math.ceil(wrapLines(cx, el.text, el.w - pad * 2).length * el.size * (el.lh || 1.25) + pad * 1.4));
  return el;
}
