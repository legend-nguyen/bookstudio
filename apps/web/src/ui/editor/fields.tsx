// Typed inspector fields (legacy editor.js `F` form builder). A field is bound to a value through a Binding;
// `bind(obj, 'bg.color', onSet)` makes one from a typed dot path. Inputs are uncontrolled: live on 'input',
// commit on native 'change', and re-synced from the data on every render and on controller.onLive (drag, nudge,
// inline typing) unless focused — so per-move values never go through React state.
import { createContext, useContext, useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import type { EditorController } from '../../core/editing/controller';

export const CtlContext = createContext<EditorController | null>(null);
export function useCtl() { const c = useContext(CtlContext); if (!c) throw new Error('useCtl outside <EditorShell>'); return c; }

/* ---------- typed dot paths ---------- */
type Obj = Record<string, unknown>;
/** 'x' | 'bg' | 'bg.color' | …; distributes over unions (Background), does not descend into arrays. */
export type Path<T> = T extends readonly unknown[] ? never : T extends object
  ? { [K in keyof T & string]: NonNullable<T[K]> extends readonly unknown[] ? K : NonNullable<T[K]> extends object ? K | `${K}.${Path<NonNullable<T[K]>>}` : K }[keyof T & string]
  : never;
export type PathValue<T, P extends string> = T extends unknown
  ? P extends `${infer K}.${infer R}` ? K extends keyof T ? PathValue<NonNullable<T[K]>, R> : never : P extends keyof T ? T[P] : never
  : never;
export const getPath = (o: object, p: string): unknown => p.split('.').reduce<unknown>((a, k) => (a as Obj | undefined)?.[k], o);
export function setPath(o: object, p: string, v: unknown) {
  const ks = p.split('.'), last = ks.pop()!;
  (ks.reduce((a, k) => (a[k] ??= {}) as Obj, o as Obj))[last] = v;
}

export interface Binding<V> { get(): V; set(v: V, live: boolean): void }
/** Binding to `obj[path]`; `onSet(path, live)` runs after every write (repaint, commit on !live). */
export const bind = <T extends object, P extends Path<T>>(obj: T, p: P, onSet: (p: string, live: boolean) => void): Binding<PathValue<T, P>> => ({
  get: () => getPath(obj, p) as PathValue<T, P>,
  set: (v, live) => { setPath(obj, p, v); onSet(p, live); },
});

/* ---------- plumbing ---------- */
const r1 = (v: number) => Math.round(v * 10) / 10;
const toHex = (c: string | undefined) => /^#[0-9a-f]{6}$/i.test(c || '') ? c! : /^#[0-9a-f]{3}$/i.test(c || '') ? '#' + [...c!.slice(1)].map(x => x + x).join('') : '#ffffff';
type Native = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
function useNative<E extends Native>(show: () => string, onVal: (raw: string, live: boolean) => void) {
  const ref = useRef<E>(null), ctl = useCtl(), cur = useRef({ show, onVal });
  useLayoutEffect(() => { cur.current = { show, onVal }; const el = ref.current; if (el && el !== document.activeElement) el.value = cur.current.show(); });
  useEffect(() => {
    const el = ref.current; if (!el) return; // seg buttons render no input
    const inp = () => cur.current.onVal(el.value, true), chg = () => cur.current.onVal(el.value, false);
    el.addEventListener('input', inp); el.addEventListener('change', chg);
    const off = ctl.onLive(() => { if (el !== document.activeElement) el.value = cur.current.show(); });
    return () => { el.removeEventListener('input', inp); el.removeEventListener('change', chg); off(); };
  }, [ctl]);
  return ref;
}
/** Props that make a div (tile, list row, theme card) a keyboard-usable button. */
export const clickable = (fn: () => void) => ({
  role: 'button', tabIndex: 0, onClick: fn,
  onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); fn(); } },
});
export const Row = ({ label, col, children }: { label: ReactNode; col?: boolean; children: ReactNode }) =>
  <div className={'row' + (col ? ' col' : '')}><label>{label}</label><div className="ctl">{children}</div></div>;

/* ---------- fields ---------- */
export function TextField({ label, b, ph = '', rows }: { label: ReactNode; b: Binding<string | undefined>; ph?: string; rows?: number }) {
  const ref = useNative<HTMLInputElement & HTMLTextAreaElement>(() => b.get() ?? '', (v, live) => b.set(v, live));
  return rows ? <Row label={label} col><textarea ref={ref} rows={rows} /></Row> : <Row label={label}><input ref={ref} type="text" placeholder={ph} /></Row>;
}

/** `range` slider with its value readout, or a bare number box (`xy` grid). */
export function NumberField({ label, b, min, max, step = 1, def = 0, kind = 'range', unit = '' }: { label: string; b: Binding<number | undefined>; min?: number; max?: number; step?: number; def?: number; kind?: 'range' | 'number'; unit?: string }) {
  const out = useRef<HTMLOutputElement>(null);
  const show = () => { const s = String(r1(b.get() ?? def)); if (out.current) out.current.textContent = s + unit; return s; };
  const ref = useNative<HTMLInputElement>(show, (raw, live) => { const v = parseFloat(raw) || 0; if (out.current) out.current.textContent = r1(v) + unit; b.set(v, live); });
  if (kind === 'number') return <label>{label}<input ref={ref} type="number" step={step} /></label>;
  return <Row label={label}><input ref={ref} type="range" min={min} max={max} step={step} /><output ref={out} /></Row>;
}

/** <select>, or `seg` = the legacy segmented buttons (click commits). */
export function SelectField<V extends string | number>({ label, b, opts, seg }: { label: string; b: Binding<V | undefined>; opts: readonly (readonly [V, string])[]; seg?: boolean }) {
  const pick = (raw: string) => opts.find(o => String(o[0]) === raw)?.[0];
  const ref = useNative<HTMLSelectElement>(() => String(b.get() ?? ''), (raw, live) => { const v = pick(raw); if (v !== undefined) b.set(v, live); });
  const cur = String(b.get());
  if (seg) return <Row label={label}><div className="seg">{opts.map(([v, l]) => <button key={v} className={String(v) === cur ? 'on' : ''} onClick={() => b.set(v, false)}>{l}</button>)}</div></Row>;
  return <Row label={label}><select ref={ref}>{opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Row>;
}

export function SwatchRow({ b, sw }: { b: Binding<string | undefined>; sw: readonly string[] }) {
  const v = b.get();
  return <div className="sw">{sw.map(c => <button key={c} className={c === v ? 'on' : ''} title={c} onClick={() => b.set(c, false)}
    style={{ background: c === 'transparent' ? 'repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0 0/8px 8px' : c }} />)}</div>;
}
export function ColorField({ label, b, sw }: { label: string; b: Binding<string | undefined>; sw: readonly string[] }) {
  const ref = useNative<HTMLInputElement>(() => toHex(b.get()), (v, live) => b.set(v, live));
  return <Row label={label}><SwatchRow b={b} sw={sw} /><input ref={ref} type="color" /></Row>;
}

export function ToggleField({ label, b }: { label: string; b: Binding<boolean | undefined> }) {
  return <label className="check"><input type="checkbox" checked={!!b.get()} onChange={e => b.set(e.target.checked, false)} /> {label}</label>;
}
