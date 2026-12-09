// Floating chat launcher + panel, fully driven by doc.chat (port of legacy ui/chat.js).
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { ChatIcon } from '@bs/shared';
import { useEngine, useSiteDoc } from './engineContext';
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

export function ChatWidget() {
  const engine = useEngine(), cfg = useSiteDoc().chat, open = useUi(u => u.chatOpen);
  const [log, setLog] = useState<{ me: boolean; text: string }[]>([]);
  const [typing, setTyping] = useState(0), [draft, setDraft] = useState('');
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]), msgs = useRef<HTMLDivElement>(null);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useLayoutEffect(() => { if (msgs.current) msgs.current.scrollTop = 1e6; }, [log, typing, cfg.greeting]);

  const toggle = (v = !open) => useUi.setState({ chatOpen: v });
  const send = (text: string) => {
    setLog(l => [...l, { me: true, text }]); setTyping(n => n + 1);
    timers.current.push(setTimeout(() => { setTyping(n => n - 1); setLog(l => [...l, { me: false, text: engine.doc.chat.autoReply }]); }, 700));
  };
  const img = cfg.icon === 'image' && engine.store.assetUrl(cfg.iconImage);
  const style = { display: cfg.enabled ? undefined : 'none', '--chat-bg': cfg.color, '--chat-fg': ink(cfg.color) } as CSSProperties;

  return (
    <div id="chat" className={'chat' + (open ? ' open' : '') + (cfg.side === 'left' ? ' left' : '')} style={style}
      onKeyDown={e => { if (e.key === 'Escape' && open) { e.stopPropagation(); toggle(false); } }}>
      <div className="chat-panel">
        <header><b>{cfg.title}</b><button className="x" aria-label="Đóng" onClick={() => toggle(false)}>×</button></header>
        <div className="msgs" ref={msgs}>
          {[{ me: false, text: cfg.greeting }, ...log].map((m, i) => <div key={i} className={'m ' + (m.me ? 'me' : '')}>{m.text}</div>)}
          {typing > 0 && <div className="m typing" aria-label="Đang trả lời…"><i /><i /><i /></div>}
        </div>
        <div className="quick">{cfg.replies.filter(Boolean).map((r, i) => <button key={i} type="button" onClick={() => send(r)}>{r}</button>)}</div>
        <form onSubmit={e => { e.preventDefault(); if (draft.trim()) send(draft.trim()); setDraft(''); }}>
          <input placeholder="Nhập tin nhắn…" value={draft} onChange={e => setDraft(e.target.value)} /><button>Gửi</button>
        </form>
      </div>
      <button className="chat-launch" aria-label="Mở chat" onClick={() => toggle()}>
        {img ? <img src={img} alt="" /> : ICONS[cfg.icon as keyof typeof ICONS] ?? ICONS.bubble}
      </button>
    </div>
  );
}
