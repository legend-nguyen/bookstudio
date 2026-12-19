// The small letters bits the eager UI needs (relative time, modal key trap, the owner's mailbox launcher), kept out of
// ./Letters so the visitor panel + voice wishes load only when the chat panel opens.
import { useCallback, useSyncExternalStore, type KeyboardEvent } from 'react';
import type { CloudDocStore } from '../store/CloudDocStore';
import { useAccount } from './auth';

const rtf = new Intl.RelativeTimeFormat('vi', { numeric: 'auto' });
const UNITS = [['year', 31536e3], ['month', 2592e3], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]] as const;
/** "2 giờ trước". */
export function ago(iso: string, now = Date.now()) {
  const s = (new Date(iso).getTime() - now) / 1000;
  for (const [u, n] of UNITS) if (Math.abs(s) >= n) return rtf.format(Math.round(s / n), u);
  return 'vừa xong';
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

