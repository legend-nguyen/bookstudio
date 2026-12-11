// In-page replacements for window.confirm/prompt, shown by <AskHost> (ui/Dialog.tsx). Plain .ts so core/ can import it.
export interface Ask { text: string; ok: string; value?: string; done: (v: string | null) => void }
let show: ((a: Ask) => void) | null = null;
/** AskHost registers itself; returns the unregister function. */
export const onAsk = (f: (a: Ask) => void) => { show = f; return () => { if (show === f) show = null; }; };
const open = (text: string, ok: string, value?: string) => new Promise<string | null>(done => (show ? show({ text, ok, value, done }) : done(null)));
/** Yes/no question; resolves false on cancel, Escape or backdrop click. */
export const ask = (text: string, ok = 'Đồng ý') => open(text, ok).then(v => v !== null);
/** Text input; resolves null on cancel. */
export const askText = (label: string, value: string) => open(label, 'Lưu', value);
