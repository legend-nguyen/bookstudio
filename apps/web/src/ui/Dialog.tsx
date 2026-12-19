// Site dialogs: the shared <Dialog> frame and <AskHost>, which shows ask()/askText() from ./ask.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { onAsk, type Ask } from './ask';
import { trapKeys } from './mailBits';
import { holdOverlay } from './store';

export function Dialog({ title, onClose, children, wide }: { title: string; onClose?: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(holdOverlay, []);
  useEffect(() => { // focus moves into the dialog (unless an autoFocus field took it) and back to the opener on close
    const prev = document.activeElement as HTMLElement | null;
    if (!ref.current?.contains(document.activeElement)) ref.current?.focus();
    return () => prev?.focus();
  }, []);
  return (
    <div className="dlg-bg" onClick={e => { if (e.target === e.currentTarget) onClose?.(); }}>
      <div ref={ref} className={wide ? 'dlg wide' : 'dlg'} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} onKeyDown={e => trapKeys(e, () => onClose?.())}>
        <h3>{title}{onClose && <button className="ib" aria-label="Đóng" onClick={onClose}>✕</button>}</h3>
        {children}
      </div>
    </div>
  );
}

/** Mounted once in App; shows one ask at a time (a newer ask cancels the open one). */
export function AskHost() {
  const [a, setA] = useState<Ask | null>(null), [v, setV] = useState('');
  useEffect(() => onAsk(n => { setV(n.value ?? ''); setA(p => { p?.done(null); return n; }); }), []);
  if (!a) return null;
  const end = (r: string | null) => { a.done(r); setA(null); };
  return (
    // stopPropagation: keep Delete / Ctrl+Z / arrows away from the window-level editor shortcuts while asking
    <div onKeyDown={e => { e.stopPropagation(); if (e.key === 'Escape') end(null); }}>
      <Dialog title={a.value === undefined ? 'Xác nhận' : a.text} onClose={() => end(null)}>
        <form onSubmit={e => { e.preventDefault(); end(v); }}>
          {a.value === undefined ? <p>{a.text}</p> : <input className="dlg-in" autoFocus value={v} onChange={e => setV(e.target.value)} aria-label={a.text} />}
          <div className="btns" style={{ marginTop: 14 }}>
            <button type="button" className="btn" onClick={() => end(null)}>Huỷ</button>
            <button type="submit" className="btn pri" autoFocus={a.value === undefined}>{a.ok}</button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
