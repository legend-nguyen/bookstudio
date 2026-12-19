// Floating chat launcher + letters panel (labels, colours and copy from doc.chat), and the like heart beside it.
import { lazy, Suspense, useEffect, type CSSProperties, type ReactNode } from 'react';
import type { ChatIcon } from '@bs/shared';
import { CloudDocStore } from '../store/CloudDocStore';
import { useAccount } from './auth';
import { MailboxButton } from './mailBits';
import { useEngine, useSiteDoc } from './engineContext';
import type { Likeable } from './LikeButton';
import { useUi } from './store';

export const ICONS: Record<Exclude<ChatIcon, 'image'>, ReactNode> = {
  bubble: <svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4h0A2.5 2.5 0 0 1 3 13.5z" fill="currentColor" /></svg>,
  smile: <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="currentColor" /><circle cx="9" cy="10" r="1.3" fill="var(--chat-bg)" /><circle cx="15" cy="10" r="1.3" fill="var(--chat-bg)" /><path d="M8 14c2 2.4 6 2.4 8 0" stroke="var(--chat-bg)" strokeWidth="1.8" fill="none" strokeLinecap="round" /></svg>,
  pinwheel: <svg viewBox="0 0 24 24"><path d="M12 12V2l8 6z" fill="#E2452C" /><path d="M12 12h10l-6 8z" fill="#2B7CDC" /><path d="M12 12v10l-8-6z" fill="#3aa65a" /><path d="M12 12H2l6-8z" fill="#fff" /></svg>,
  heart: <svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="currentColor" /></svg>,
  wave: <span style={{ fontSize: 26, lineHeight: 1 }}>👋</span>,
};

export const CHAT_ICON_LABELS: Record<ChatIcon, string> = { bubble: 'Bong bóng', smile: 'Mặt cười', pinwheel: 'Chong chóng', heart: 'Trái tim', wave: 'Vẫy tay', image: 'Ảnh tải lên' };

const ink = (hex: string) => { const n = parseInt((hex || '#000').slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#2a1606' : '#ffffff'; };

const LikeButton = lazy(() => import('./LikeButton')); // guests (local book) never load the likes code
const LetterPanel = lazy(() => import('./Letters').then(m => ({ default: m.LetterPanel }))); // only once the chat panel opens

/** The fixed corner cluster: [heart][launcher] in chat.side's corner (mirrored on the left); without chat the heart takes the corner. */
export function FloatingActions() {
  const left = useSiteDoc().chat.side === 'left', store = useAccount(s => s.store);
  useEffect(() => { // back from the Google sign-in started in "Viết thư" (returnTo …#thu): reopen the panel
    if (location.hash !== '#thu') return;
    history.replaceState(null, '', location.pathname + location.search);
    useUi.setState({ chatOpen: true });
  }, []);
  return (
    <div className={'fab' + (left ? ' left' : '')}>
      {store && 'getLike' in store && <Suspense><LikeButton store={store as Likeable} /></Suspense>}
      <ChatWidget />
    </div>
  );
}

/** Launcher + letters panel. In view mode the owner's launcher is the mailbox (always shown); the panel then is the visitor preview (#chat links, "Mở thử"). */
function ChatWidget() {
  const engine = useEngine(), cfg = useSiteDoc().chat, open = useUi(u => u.chatOpen), store = useAccount(s => s.store);
  const view = useUi(u => u.mode) === 'view', owner = view && store instanceof CloudDocStore ? store : null; // the editor shows the visitor launcher (preview)
  const toggle = (v = !open) => useUi.setState({ chatOpen: v });
  const img = cfg.icon === 'image' && engine.store.assetUrl(cfg.iconImage, 'thumb');
  const style = { display: cfg.enabled || owner ? undefined : 'none', '--chat-bg': cfg.color, '--chat-fg': ink(cfg.color) } as CSSProperties;

  return (
    <div id="chat" className={'chat' + (open ? ' open' : '') + (cfg.side === 'left' ? ' left' : '')} style={style}
      onKeyDown={e => { if (e.key === 'Escape' && open) { e.stopPropagation(); toggle(false); } }}>
      <div className="chat-panel">{open && <Suspense><LetterPanel onClose={() => toggle(false)} /></Suspense>}</div>
      {owner ? <MailboxButton store={owner} className="chat-launch mb-launch" />
        : <button className="chat-launch" aria-label={cfg.title || 'Gửi lời nhắn'} aria-expanded={open} onClick={() => toggle()}>
          {img ? <img src={img} alt="" crossOrigin="anonymous" /> : ICONS[cfg.icon as keyof typeof ICONS] ?? ICONS.bubble}
        </button>}
    </div>
  );
}
