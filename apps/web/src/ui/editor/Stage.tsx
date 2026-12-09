// HTML overlay glued to each visible 3D page (legacy buildStages/draw). React renders the stage DOM when the
// visible surfaces or the doc version change; the engine frame loop positions it (registerStage), the controller
// paints hover / drag previews / guides into it directly.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { PX, type Element } from '@bs/shared';
import { boxStyle, chipStyle, surfH, TEXTY } from '../../core/editing/controller';
import { HANDLES } from '../../core/editing/math';
import { fontCss } from '../../core/render';
import { useDoc, useEngine } from '../engineContext';
import { useUi } from '../store';
import { useCtl } from './fields';

export function StageLayer() {
  const { book } = useEngine();
  useDoc(); useUi(s => s.spread);
  return <div id="stages">{book.visibleSurfaces().map(v => <Stage key={v.id} id={v.id} />)}</div>;
}

function Stage({ id }: { id: string }) {
  const engine = useEngine(), ctl = useCtl(), { book } = engine;
  const sel = useUi(s => s.selection), inline = useUi(s => s.inline);
  const el = useRef<HTMLDivElement>(null), hov = useRef<HTMLDivElement>(null), guides = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const offE = engine.registerStage(id, el.current!), offC = ctl.registerStage(id, { el: el.current!, hov: hov.current!, guides: guides.current! });
    return () => { offE(); offC(); };
  }, [engine, ctl, id]);
  const data = book.data(id), idx = book.pageIndex(id);
  const selEl = sel.surf === id ? data?.elements.find(e => e.id === sel.id) : undefined;
  const ed = inline ? data?.elements.find(e => e.id === inline) : undefined;
  return (
    <div ref={el} className={'stage' + (sel.surf === id ? ' active' : '')} data-surf={id}
      onPointerDown={e => ctl.down(e.nativeEvent, id)} onPointerMove={e => ctl.move(e.nativeEvent, id)} onPointerUp={() => ctl.up(id)}
      onPointerLeave={() => ctl.leave(id)} onDoubleClick={e => ctl.dbl(e.nativeEvent, id)}
      onDragOver={e => { e.preventDefault(); e.stopPropagation(); el.current!.classList.add('drop'); e.dataTransfer.dropEffect = 'copy'; }}
      onDragLeave={() => el.current!.classList.remove('drop')}
      onDrop={e => { e.preventDefault(); e.stopPropagation(); el.current!.classList.remove('drop'); void ctl.drop(e.nativeEvent, id); }}>
      <div className="tag">{id === 'cover' ? '📕 Bìa sách' : `Trang ${idx + 1} · ${data?.title || ''}`}</div>
      <div className="surf" style={{ width: PX, height: surfH(id) }}>
        {/* class "layer" as in legacy (it also picks up the layer-list styles, harmless for absolute children) */}
        <div className="layer">
          <div ref={hov} className="box hov" style={{ display: 'none' }} />
          {selEl && <SelectionBox el={selEl} inline={!!inline} />}
          {selEl && !inline && <FloatingChip el={selEl} />}
          <SnapGuides ref={guides} />
        </div>
        {ed && <InlineTextEditor key={ed.id} el={ed} />}
      </div>
    </div>
  );
}

export function SelectionBox({ el, inline }: { el: Element; inline: boolean }) {
  return (
    <div className={'box sel' + (el.locked ? ' locked' : '')} style={boxStyle(el)}>
      {!el.locked && !inline && HANDLES.map(h => <div key={h} className={'h ' + h} data-h={h} />)}
    </div>
  );
}

/** Filled by the controller while a move snaps (div.guide.v / .hz). */
export function SnapGuides({ ref }: { ref: React.Ref<HTMLDivElement> }) { return <div ref={ref} style={{ display: 'contents' }} />; }

export function FloatingChip({ el }: { el: Element }) {
  const ctl = useCtl();
  const b = (act: Parameters<typeof ctl.act>[0], title: string, ic: string) => <button data-act={act} title={title} aria-label={title} onClick={() => ctl.act(act)}>{ic}</button>;
  return (
    <div className="chip" style={chipStyle(el)}>
      {TEXTY.has(el.type) && b('edit', 'Sửa chữ (nhấp đúp)', '✎')}
      {el.type === 'image' && b('img', 'Thay ảnh', '🖼')}
      {b('dup', 'Nhân bản (Ctrl+D)', '⧉')}{b('up', 'Đưa lên trên', '⬆')}{b('down', 'Đưa xuống dưới', '⬇')}
      {b('lock', 'Khoá / mở khoá', el.locked ? '🔒' : '🔓')}{b('del', 'Xoá (Delete)', '🗑')}
    </div>
  );
}

/** Textarea over a text / button / bubble; the canvas skips drawing that element meanwhile (opts.skipId). */
export function InlineTextEditor({ el }: { el: Element }) {
  const ctl = useCtl(), ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { const t = setTimeout(() => { ref.current?.focus(); ref.current?.select(); }, 0); return () => clearTimeout(t); }, []);
  if (el.type !== 'text' && el.type !== 'button' && el.type !== 'bubble') return null;
  const bubble = el.type === 'bubble';
  const pad = bubble ? Math.max(16, el.size * .7) : 0, lh = el.size * ((el.type !== 'button' && el.lh) || (bubble ? 1.25 : 1.15));
  return (
    <textarea ref={ref} className="ed" defaultValue={el.type === 'button' ? el.label : el.text}
      style={{
        ...boxStyle(el), font: fontCss(el), lineHeight: (el.type === 'button' ? el.h : lh) + 'px',
        color: el.type === 'text' ? el.color : el.fg, textAlign: el.type === 'button' ? 'center' : el.type === 'text' ? el.align || 'left' : 'left',
        padding: `${pad * .7}px ${pad}px`, background: el.type === 'text' ? 'rgba(255,255,255,.18)' : el.bg,
        borderRadius: el.type === 'button' ? Math.min(el.radius ?? 999, el.h / 2) + 'px' : bubble ? '24px' : '0',
      }}
      onInput={e => { const ta = e.currentTarget, h = ctl.inlineInput(el, ta.value, Math.max(lh, Math.round(ta.scrollHeight))); if (h) ta.style.height = h + 'px'; }}
      onKeyDown={e => { if (e.key === 'Escape' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey || el.type === 'button'))) { e.preventDefault(); e.currentTarget.blur(); } e.stopPropagation(); }}
      onBlur={() => ctl.finishInline()} onPointerDown={e => e.stopPropagation()} />
  );
}
