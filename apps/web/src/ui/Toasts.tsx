// Legacy app.toast(): one message at a time, shown 2.2 s. Lives outside the lazy editor (the exit toast shows in view mode).
import { useEffect, useState } from 'react';
import { useEngine } from './engineContext';

export function Toasts() {
  const engine = useEngine(), [msg, setMsg] = useState({ text: '', show: false, n: 0 });
  useEffect(() => engine.on('toast', text => setMsg(m => ({ text, show: true, n: m.n + 1 }))), [engine]);
  useEffect(() => { if (!msg.show) return; const t = setTimeout(() => setMsg(m => ({ ...m, show: false })), 2200); return () => clearTimeout(t); }, [msg.n, msg.show]);
  return <div className={'toast' + (msg.show ? ' show' : '')} id="toast" role="status">{msg.text}</div>;
}
