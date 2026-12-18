// "Sách mới từ mẫu" (phase 24): cards of the book templates (cover + first two pages painted by renderPage, lazily, one
// at a time, cached as small images), filters, search, then a short form with a live cover preview and "Tạo sách".
// Lazy-loaded from <AccountLayer>.
import { COVER_H, PX, PY, parseDoc, type Doc } from '@bs/shared';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BOOK_TEMPLATES, FIELD_LABEL, type BookTemplate, type TemplateValues } from '../core/bookTemplates';
import { exportJSON } from '../core/editing/controller';
import { fontsReady, renderPage } from '../core/render';
import { getTheme } from '../themes';
import { api } from '../store/api';
import { openBook, useAccount } from './auth';
import { Dialog } from './Dialog';
import { useEngine } from './engineContext';

const W = 240;
/** Paints surface `i` (0 = cover) of `doc` into `cv` at W px wide. */
function paint(cv: HTMLCanvasElement, doc: Doc, i: number) {
  const s = i ? doc.pages[i - 1]! : doc.cover, theme = getTheme(doc.theme);
  cv.width = W; cv.height = Math.round(W * (i ? PY : COVER_H) / PX);
  renderPage(cv.getContext('2d')!, s, { theme, doc, assetUrl: r => r, t: 1.4, scale: W / PX, surfId: s.id });
}

// previews: built once per session, drawn one per frame (never more than one canvas in flight), kept as data URLs
const docs = new Map<string, Doc>(), thumbs = new Map<string, string[]>();
const docOf = (t: BookTemplate) => docs.get(t.key) ?? docs.set(t.key, t.build(getTheme(t.themeKey), {})).get(t.key)!;
const queue: { t: BookTemplate; done: (urls: string[]) => void }[] = [];
let running = false;
async function drain() {
  if (running) return; running = true;
  await fontsReady();
  const cv = document.createElement('canvas');
  for (let job; (job = queue.shift());) {
    const urls: string[] = [];
    for (let i = 0; i < 3; i++) { paint(cv, docOf(job.t), i); urls.push(cv.toDataURL('image/webp', .8)); await new Promise(requestAnimationFrame); }
    thumbs.set(job.t.key, urls); job.done(urls);
  }
  running = false;
}

function Card({ t, onPick }: { t: BookTemplate; onPick: () => void }) {
  const ref = useRef<HTMLButtonElement>(null), [urls, setUrls] = useState(thumbs.get(t.key));
  useEffect(() => {
    if (urls) return;
    let live = true;
    const io = new IntersectionObserver(([e]) => {
      if (!e?.isIntersecting) return;
      io.disconnect(); queue.push({ t, done: u => { if (live) setUrls(u); } }); void drain();
    }, { rootMargin: '120px' });
    io.observe(ref.current!);
    return () => { live = false; io.disconnect(); const k = queue.findIndex(j => j.t === t); if (k >= 0) queue.splice(k, 1); };
  }, [t, urls]);
  return (
    <button ref={ref} className="tpl-card" onClick={onPick}>
      <span className="tpl-pv">{urls ? urls.map((u, i) => <img key={i} src={u} alt="" />) : <i aria-hidden />}</span>
      <b>{t.name}</b>
      <small>{[...new Set([getTheme(t.themeKey).name, ...t.tags])].join(' · ')}</small>
    </button>
  );
}

function Form({ t, onBack }: { t: BookTemplate; onBack: () => void }) {
  const engine = useEngine(), user = useAccount(s => s.user);
  const [v, setV] = useState<TemplateValues>({}), [busy, setBusy] = useState(false), [confirm, setConfirm] = useState(false);
  const cv = useRef<HTMLCanvasElement>(null), doc = useMemo(() => t.build(getTheme(t.themeKey), v), [t, v]);
  useEffect(() => { let live = true; void fontsReady().then(() => { if (live && cv.current) paint(cv.current, doc, 0); }); return () => { live = false; }; }, [doc]);
  const create = async () => {
    setBusy(true);
    try {
      const d = parseDoc(doc);
      if (user) openBook((await api<{ id: string }>('/api/books', { method: 'POST', body: { doc: d } })).id);
      else { engine.applyDoc(d); engine.commit(); engine.saveSoon(); useAccount.setState({ panel: null }); }
      engine.toast(`Đã tạo sách “${d.cover.title}” ✓`);
    } catch { engine.toast('Không tạo được sách, thử lại nhé'); setBusy(false); }
  };
  if (confirm) return <>
    <p>Sách hiện tại trên máy sẽ được thay thế bằng sách mới từ mẫu “{t.name}”. Nên xuất JSON để giữ một bản sao trước.</p>
    <div className="btns">
      <button className="btn" onClick={() => void exportJSON(engine)}>⬇ Xuất JSON trước</button>
      <button className="btn pri" disabled={busy} onClick={() => void create()}>Tạo sách mới</button>
      <button className="btn" onClick={() => setConfirm(false)}>Huỷ</button>
    </div>
  </>;
  return (
    <form className="tpl-form" onSubmit={e => { e.preventDefault(); if (user) void create(); else setConfirm(true); }}>
      <canvas ref={cv} className="tpl-cover" aria-label={`Bìa sách: ${doc.cover.title}`} />
      <div>
        <p className="muted">{t.description}</p>
        {t.fields.map(f => <label key={f} className="tpl-field">{t.labels?.[f] ?? FIELD_LABEL[f]}
          <input type={f === 'date' ? 'date' : 'text'} maxLength={60} value={v[f] ?? ''} placeholder={f === 'date' ? undefined : t.defaults[f]}
            onChange={e => setV({ ...v, [f]: e.target.value })} /></label>)}
        <div className="btns" style={{ marginTop: 12 }}>
          <button type="button" className="btn" onClick={onBack}>← Mẫu khác</button>
          <button className="btn pri" disabled={busy}>{busy ? 'Đang tạo…' : 'Tạo sách'}</button>
        </div>
      </div>
    </form>
  );
}

export default function TemplateGallery() {
  const [pick, setPick] = useState<BookTemplate | null>(null), [chip, setChip] = useState(''), [q, setQ] = useState('');
  const chips = useMemo(() => [...new Set(BOOK_TEMPLATES.flatMap(t => [getTheme(t.themeKey).name, ...t.tags]))], []);
  const norm = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').toLowerCase();
  const list = BOOK_TEMPLATES.filter(t => {
    const words = [t.name, t.description, getTheme(t.themeKey).name, ...t.tags];
    return (!chip || words.includes(chip)) && (!q || norm(words.join(' ')).includes(norm(q.trim())));
  });
  return (
    <Dialog title={pick ? `Mẫu “${pick.name}”` : 'Bắt đầu từ mẫu'} wide onClose={() => useAccount.setState({ panel: null })}>
      {pick ? <Form t={pick} onBack={() => setPick(null)} /> : <>
        <div className="tpl-bar">
          <input type="search" value={q} onChange={e => setQ(e.target.value)} placeholder="Tìm mẫu…" aria-label="Tìm mẫu sách" />
          <div className="tpl-chips" role="group" aria-label="Lọc theo chủ đề">
            {['', ...chips].map(c => <button key={c} className={'btn' + (c === chip ? ' pri' : '')} aria-pressed={c === chip} onClick={() => setChip(c)}>{c || 'Tất cả'}</button>)}
          </div>
        </div>
        {list.length ? <div className="tpl-grid">{list.map(t => <Card key={t.key} t={t} onPick={() => setPick(t)} />)}</div> : <p className="muted">Không có mẫu nào khớp.</p>}
      </>}
    </Dialog>
  );
}
