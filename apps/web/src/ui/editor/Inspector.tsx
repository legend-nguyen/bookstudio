// Right panel of the Pages tab (legacy rElement / rPagePanel), same sections, labels and option lists.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { DAY_TOKEN, PX, PY, expandTokens, type Element, type Page, type PageMusic, type Surface } from '@bs/shared';
import { allTracks } from '../../core/audio/tracks';
import { ANIMS, FONT_OPTIONS } from '../../core/render';
import { useDoc, useEngine } from '../engineContext';
import { useUi } from '../store';
import { surfH } from '../../core/editing/controller';
import { bind, clickable, ColorField, CropField, NumberField, SelectField, TextField, ToggleField, useCtl, type Binding } from './fields';
import { useUserTracks } from './SoundPanels';
import { stickerThumb, thumb } from './Toolbox';

const GEO = new Set(['x', 'y', 'w', 'h', 'rot']);
const TYPE_INFO: Record<Element['type'], [string, string]> = { text: ['Chữ', 'T'], button: ['Nút bấm', '◉'], image: ['Ảnh', '🖼'], sticker: ['Hình dán', '★'], bubble: ['Bong bóng chat', '💬'], shape: ['Khối hình', '▢'], toc: ['Mục lục', '☰'] };
const elName = (el: Element) => el.type === 'text' ? (el.text || '').split('\n')[0]!.slice(0, 26) || 'Chữ' : el.type === 'button' ? 'Nút: ' + el.label : el.type === 'bubble' ? '💬 ' + (el.text || '').slice(0, 22)
  : el.type === 'image' ? (el.src?.startsWith('art:') ? 'Tranh động · ' + el.src.slice(4) : el.src ? 'Ảnh' : 'Khung ảnh trống') : el.type === 'sticker' ? 'Hình dán · ' + el.shape : TYPE_INFO[el.type][0];
const W = [[400, 'Thường'], [600, 'Vừa'], [800, 'Đậm']] as const;
const pageMusic = (p: Page, done: () => void): Binding<PageMusic | ''> => ({ get: () => p.music ?? '', set: v => { if (v) p.music = v; else delete p.music; done(); } });

export function Inspector() {
  useDoc(); useUi(s => s.selection);
  const ctl = useCtl(), el = ctl.selEl();
  return <aside className="panel right" id="right">{el ? <ElementPanel key={el.id} el={el} /> : <PagePanel />}</aside>;
}

function ElementPanel({ el }: { el: Element }) {
  const engine = useEngine(), ctl = useCtl(), th = engine.theme, sw = th.swatches, d = engine.doc, sel = ctl.sel;
  const onSet = (k: string, live: boolean) => { ctl.changed(); if (GEO.has(k)) ctl.syncBox(); if (!live) engine.commit(); };
  // typed per element variant: `f(el)('size')` is a Binding of that field's type
  const f = <T extends Element>(o: T) => <P extends keyof T & string>(p: P): Binding<T[P]> => ({ get: () => o[p], set: (v, live) => { o[p] = v; onSet(p, live); } });
  const [lab, ic] = TYPE_INFO[el.type];
  const txt = (o: Extract<Element, { type: 'text' | 'button' | 'bubble' | 'toc' }>, min = 8, max = 180) => <>
    <SelectField label="Phông chữ" b={f(o)('font')} opts={FONT_OPTIONS} />
    <NumberField label="Cỡ chữ" b={f(o)('size')} min={min} max={max} />
    {o.type !== 'toc' && <SelectField label="Độ đậm" b={f(o)('weight')} opts={W} seg />}
  </>;
  let body: React.ReactNode = null;
  if (el.type === 'text') body = <>
    <TokenText label={<>Nội dung <small>(nhấp đúp lên trang để sửa trực tiếp)</small></>} b={f(el)('text')} rows={3} />{txt(el)}
    <ColorField label="Màu chữ" b={f(el)('color')} sw={sw} />
    <SelectField label="Căn lề" b={f(el)('align')} opts={[['left', '⇤'], ['center', '↔'], ['right', '⇥']]} seg />
    <NumberField label="Giãn dòng" b={f(el)('lh')} min={.8} max={2.2} step={.05} def={1.15} />
    <ToggleField label="Chữ nghiêng" b={f(el)('italic')} />
  </>;
  if (el.type === 'button') {
    const opts: [string, string][] = [['#next', 'Lật sang trang sau'], ['#prev', 'Lật về trang trước'], ['#cover', 'Gấp về bìa'], ['#chat', 'Mở khung chat'],
      ...d.pages.map((p, i): [string, string] => ['#page:' + p.id, `→ Trang ${i + 1}: ${p.title}`]), ['custom', '🔗 Liên kết ngoài / email…']];
    const cur = opts.some(o => o[0] === el.href) ? el.href : 'custom';
    const href: Binding<string> = { get: () => cur, set: (v, live) => f(el)('href').set(v === 'custom' ? (el.href?.startsWith('#') ? 'https://' : el.href) : v, live) };
    body = <>
      <TokenText label="Chữ trên nút" b={f(el)('label')} />
      <SelectField label="Khi bấm" b={href} opts={opts} />
      {cur === 'custom' && <TextField label="Địa chỉ" b={f(el)('href')} ph="https://… hoặc mailto:…" />}
      {txt(el)}
      <ColorField label="Màu nền" b={f(el)('bg')} sw={sw} /><ColorField label="Màu chữ" b={f(el)('fg')} sw={sw} />
      <NumberField label="Bo góc" b={{ get: () => Math.min(el.radius ?? 999, 100), set: f(el)('radius').set }} min={0} max={100} />
      <NumberField label="Viền" b={f(el)('borderW')} min={0} max={12} />
      {!!el.borderW && <ColorField label="Màu viền" b={{ get: () => el.borderC || el.fg, set: f(el)('borderC').set }} sw={sw} />}
    </>;
  }
  if (el.type === 'image') {
    const isArt = el.src?.startsWith('art:'), real = isArt || !el.src ? '' : engine.store.assetUrl(el.src, 'thumb'); // previews ≤ 232 px
    const art: Binding<string> = { get: () => isArt ? el.src.slice(4) : '', set: (v, live) => f(el)('src').set(v ? 'art:' + v : '', live) };
    body = <>
      <div className="row">{real && <img src={real} crossOrigin="anonymous" style={{ width: 72, height: 52, objectFit: 'cover', borderRadius: 8 }} />}
        <div className="btns" style={{ flex: 1 }}><button className="btn pri" onClick={() => ctl.act('img')}>⬆ {el.src && !isArt ? 'Thay ảnh' : 'Tải ảnh lên'}</button></div></div>
      <SelectField label="Tranh động" b={art} opts={[['', isArt ? '— bỏ tranh —' : '— (đang dùng ảnh) —'], ...Object.entries(th.arts).map(([k, v]): [string, string] => [k, v.label])]} />
      <SelectField label="Cách vừa khung" b={f(el)('fit')} opts={[['cover', 'Lấp đầy'], ['contain', 'Vừa khít']]} seg />
      {real && el.fit !== 'contain' && <CropField src={real} ar={el.w / el.h} bx={f(el)('posX')} by={f(el)('posY')} />}
      <NumberField label="Bo góc" b={f(el)('radius')} min={0} max={160} />
      <NumberField label="Viền" b={f(el)('borderW')} min={0} max={30} />
      {!!el.borderW && <ColorField label="Màu viền" b={{ get: () => el.borderC || '#ffffff', set: f(el)('borderC').set }} sw={sw} />}
      <p className="note">Mẹo: kéo ảnh từ máy (hoặc từ “Ảnh của bạn”) thả thẳng lên khung này để thay.</p>
    </>;
  }
  if (el.type === 'sticker') body = <>
    <div className="row col"><label>Hình</label><div className="grid g4">{Object.entries(th.stickers).map(([k, v]) =>
      <div key={k} className={'tile mini' + (k === el.shape ? ' sel' : '')} title={v.label} {...clickable(() => f(el)('shape').set(k, false))}><img src={stickerThumb(th, k)} style={{ height: 34, objectFit: 'contain' }} /></div>)}</div></div>
    <ColorField label="Màu chính" b={f(el)('color')} sw={sw} />
    <ColorField label="Màu phụ" b={{ get: () => el.color2 || th.palette.yellow, set: f(el)('color2').set }} sw={sw} />
  </>;
  if (el.type === 'bubble') body = <>
    <TokenText label="Lời thoại" b={f(el)('text')} rows={3} />{txt(el)}
    <ColorField label="Màu bong bóng" b={f(el)('bg')} sw={sw} /><ColorField label="Màu chữ" b={f(el)('fg')} sw={sw} />
    <SelectField label="Đuôi" b={f(el)('tail')} opts={[['left', '◣ Trái'], ['none', 'Không'], ['right', 'Phải ◢']]} seg />
    <ToggleField label="Chữ nghiêng" b={f(el)('italic')} />
  </>;
  if (el.type === 'shape') body = <>
    <SelectField label="Dạng" b={f(el)('kind')} opts={[['rect', '▢ Chữ nhật'], ['circle', '◯ Tròn'], ['blob', '☁ Mềm']]} seg />
    <ColorField label="Màu nền" b={f(el)('fill')} sw={['transparent', ...sw]} />
    {el.kind === 'rect' && <NumberField label="Bo góc" b={f(el)('radius')} min={0} max={200} />}
    <NumberField label="Viền" b={f(el)('strokeW')} min={0} max={20} />
    {!!el.strokeW && <ColorField label="Màu viền" b={f(el)('stroke')} sw={sw} />}
  </>;
  // titles show on every TOC and in button labels, so a row edit repaints all pages (as PagePanel does)
  const onPage = (_: string, live: boolean) => { engine.book.markAll(); if (!live) engine.commit(); };
  if (el.type === 'toc') body = <>
    <p className="note">Tick trang nào thì trang đó hiện trong mục lục; sửa chữ ở ô bên cạnh (đó là tên trang). Khách bấm vào dòng nào sẽ lật tới trang đó.</p>
    {d.pages.map((p, i) => <TextField key={p.id} ph="Tên trang" b={bind(p, 'title', onPage)}
      label={<><input type="checkbox" checked={!!p.inToc} onChange={e => bind(p, 'inToc', onPage).set(e.target.checked, false)} /> tr.{String(i + 1).padStart(2, '0')}</>} />)}
    {txt(el, 14, 44)}
    <ColorField label="Màu chữ" b={f(el)('color')} sw={sw} /><ColorField label="Màu số trang" b={f(el)('accent')} sw={sw} />
  </>;
  const g = f<Element>(el);
  return <>
    <div className="sec"><h3>{ic} {lab} <button className="back" title="Về cài đặt trang (Esc)" onClick={() => ctl.select(sel.surf, null)}>← {sel.surf === 'cover' ? 'Bìa sách' : 'Trang ' + (engine.book.pageIndex(sel.surf!) + 1)}</button></h3>{body}</div>
    <div className="sec"><h3>Vị trí & chuyển động</h3>
      <div className="xy">{([['x', 'X'], ['y', 'Y'], ['w', 'Rộng'], ['h', 'Cao']] as const).map(([k, l]) => <NumberField key={k} kind="number" label={l} b={g(k)} />)}</div>
      <NumberField label="Xoay" b={g('rot')} min={-180} max={180} />
      <NumberField label="Độ rõ" b={g('opacity')} min={.05} max={1} step={.05} def={1} />
      <SelectField label="Hiệu ứng" b={g('anim')} opts={ANIMS} />
      <ToggleField label="Khoá (không kéo nhầm)" b={g('locked')} /><ToggleField label="Ẩn tạm thời" b={g('hidden')} />
      <div className="btns" style={{ marginTop: 10 }}><button className="btn" onClick={() => ctl.act('dup')}>⧉ Nhân bản</button><button className="btn" onClick={() => ctl.act('up')}>⬆ Lên</button><button className="btn" onClick={() => ctl.act('down')}>⬇ Xuống</button></div>
      <div className="btns" style={{ marginTop: 6 }}><button className="btn warn full" onClick={() => ctl.act('del')}>🗑 Xoá thành phần</button></div>
    </div>
    <div className="sec"><p className="note">⌨ Mũi tên: dịch 1px (Shift: 10px) · Ctrl+D: nhân bản · Enter: sửa chữ · Esc: bỏ chọn</p></div>
  </>;
}

/** Content field + day counter: inserts {ngày:<date>} at the field's caret and previews the token values ("→ 1.395"). */
function TokenText({ label, b, rows }: { label: React.ReactNode; b: Binding<string>; rows?: number }) {
  const ctl = useCtl(), box = useRef<HTMLDivElement>(null), out = useRef<HTMLElement>(null), date = useRef<HTMLInputElement>(null), [pick, setPick] = useState(false);
  const show = () => { if (out.current) out.current.textContent = (b.get().match(DAY_TOKEN) ?? []).map(t => '→ ' + expandTokens(t, new Date())).join('  '); };
  useLayoutEffect(show); useEffect(() => ctl.onLive(show));
  const insert = () => {
    const d = date.current?.value; if (!d) return;
    const f = box.current!.querySelector<HTMLInputElement | HTMLTextAreaElement>('textarea,input'), v = b.get(), a = f?.selectionStart ?? v.length;
    b.set(v.slice(0, a) + `{ngày:${d}}` + v.slice(f?.selectionEnd ?? a), false); setPick(false);
  };
  return <div ref={box} onInput={show}>
    <TextField label={label} b={b} rows={rows} />
    <div className="btns" style={{ marginTop: 4, alignItems: 'center' }}>
      {pick ? <><input ref={date} type="date" defaultValue={new Date().toLocaleDateString('sv')} aria-label="Ngày bắt đầu đếm" />
        <button className="btn pri" onClick={insert}>Chèn</button><button className="btn" onClick={() => setPick(false)}>Huỷ</button></>
        : <button className="btn" onClick={() => setPick(true)} title="Đếm số ngày kể từ (hoặc còn tới) một ngày">＋ Bộ đếm ngày</button>}
      <small ref={out} />
    </div>
  </div>;
}

function PagePanel() {
  const engine = useEngine(), ctl = useCtl(), th = engine.theme, d = engine.doc, id = ctl.sel.surf, data = ctl.data();
  useUserTracks(); // the page-music list offers the user's own songs
  if (!data || !id) return <div className="empty"><span className="big">📖</span>Mở sách tới một trang để chỉnh sửa.<br />Dùng thanh ← → ở dưới.</div>;
  const isCover = id === 'cover', idx = engine.book.pageIndex(id), bg = data.bg;
  const onSet = (k: string, live: boolean) => { if (k === 'title' || k === 'inToc') engine.book.markAll(); else ctl.changed(); if (!live) engine.commit(); };
  const bgType: Binding<Surface['bg']['type']> = {
    get: () => bg.type,
    set: v => {
      const cur = data.bg, color = 'color' in cur ? cur.color : th.palette.cream, src = 'src' in cur ? cur.src : '';
      data.bg = v === 'preset' ? { type: 'preset', name: 'paper' } : v === 'color' ? { type: 'color', color } : v === 'gradient' ? { type: 'gradient', from: th.palette.yellow, to: th.palette.red, angle: 90 } : { type: 'image', src, dim: 0 };
      onSet('bg', false); if (v === 'image' && !src) ctl.bgImage();
    },
  };
  const p = d.pages[idx], els = [...data.elements].reverse();
  return <>
    <div className="sec"><h3>{isCover ? '📕 Bìa sách' : `📄 Trang ${idx + 1}`} <small>bấm vào thành phần để sửa</small></h3>
      {p && <><TextField label="Tên trang" b={bind(p, 'title', onSet)} /><ToggleField label="Hiện trong mục lục" b={bind(p, 'inToc', onSet)} /><ToggleField label="Ẩn trang này khi chia sẻ" b={bind(p, 'shareHidden', onSet)} />
        <SelectField label="Nhạc của trang này" b={pageMusic(p, () => engine.commit())} opts={[['', 'Theo danh sách chung'], ['silence', 'Im lặng'], ...allTracks().map(t => [t.ref, t.title + (t.artist ? ' — ' + t.artist : '')] as const)]} /></>}
      <SelectField label="Nền trang" b={bgType} opts={[['preset', 'Mẫu'], ['color', 'Màu'], ['gradient', 'Chuyển'], ['image', 'Ảnh']]} seg />
      {bg.type === 'preset' && <div className="grid" style={{ marginTop: 8 }}>{Object.entries(th.backgrounds).filter(([k]) => k !== 'endpaper').map(([k, v]) =>
        <div key={k} className={'tile mini' + (k === bg.name ? ' sel' : '')} title={v.label} {...clickable(() => bind(bg, 'name', onSet).set(k, false))}>
          <img src={thumb(th.key + ':bg:' + k, 120, 75, x => { x.scale(120 / PX, 75 / PY); v.draw(x, PX, PY, 1); })} alt="" /><span>{v.label}</span></div>)}</div>}
      {bg.type === 'color' && <ColorField label="Màu nền" b={bind(bg, 'color', onSet)} sw={th.swatches} />}
      {bg.type === 'gradient' && <>
        <ColorField label="Từ màu" b={bind(bg, 'from', onSet)} sw={th.swatches} /><ColorField label="Đến màu" b={bind(bg, 'to', onSet)} sw={th.swatches} />
        <NumberField label="Hướng" b={bind(bg, 'angle', onSet)} min={0} max={360} step={5} def={90} />
      </>}
      {bg.type === 'image' && <>
        <div className="btns" style={{ marginTop: 8 }}><button className="btn pri" onClick={() => ctl.bgImage()}>⬆ {bg.src ? 'Đổi ảnh nền' : 'Chọn ảnh nền'}</button></div>
        {bg.src && <CropField src={engine.store.assetUrl(bg.src, 'thumb')} ar={PX / surfH(id)} bx={bind(bg, 'posX', onSet)} by={bind(bg, 'posY', onSet)} />}
        <NumberField label="Làm tối" b={bind(bg, 'dim', onSet)} min={0} max={.8} step={.05} />
      </>}
    </div>
    <div className="sec"><h3>Các lớp <small>{els.length} thành phần · trên cùng ở đầu</small></h3><div className="layers">
      {els.map(e => <div key={e.id} className="layer" {...clickable(() => ctl.select(id, e.id))}><b className="t">{TYPE_INFO[e.type][1]}</b>
        <span style={e.hidden ? { opacity: .4 } : undefined}>{elName(e)}</span>
        <i title="Ẩn/hiện" aria-label="Ẩn/hiện" role="button" onClick={ev => { ev.stopPropagation(); ctl.toggleLayer(e.id, 'hidden'); }}>{e.hidden ? '◌' : '👁'}</i>
        <i title="Khoá" aria-label="Khoá" role="button" onClick={ev => { ev.stopPropagation(); ctl.toggleLayer(e.id, 'locked'); }}>{e.locked ? '🔒' : '·'}</i></div>)}
      {!els.length && <div className="empty">Trang trống — kéo thành phần từ bên trái vào.</div>}
    </div></div>
    {!isCover && <div className="sec"><h3>Thao tác trang</h3>
      <div className="btns"><button className="btn" onClick={() => ctl.pageOp('left')}>← Dời</button><button className="btn" onClick={() => ctl.pageOp('dup')}>⧉ Nhân đôi</button><button className="btn" onClick={() => ctl.pageOp('right')}>Dời →</button></div>
      <div className="btns" style={{ marginTop: 6 }}><button className="btn warn full" onClick={() => ctl.pageOp('del')}>🗑 Xoá trang này</button></div></div>}
    <div className="sec"><h3>Mục lục sách <small>{d.pages.length} trang</small></h3><div className="pagelist">
      <div className={'pg' + (isCover ? ' on' : '')} {...clickable(() => ctl.gotoPage(-1))}><b>bìa</b><span>Bìa sách</span></div>
      {d.pages.map((pg, i) => <div key={pg.id} className={'pg' + (pg.id === id ? ' on' : '')} {...clickable(() => ctl.gotoPage(i))}><b>tr.{String(i + 1).padStart(2, '0')}</b><span>{pg.title}</span>{!pg.inToc && <small title="không hiện trong mục lục">◌</small>}{pg.shareHidden && <small title="ẩn khi chia sẻ">🔒</small>}{pg.music && <small title={pg.music === 'silence' ? 'trang im lặng' : 'có nhạc riêng'}>♪</small>}</div>)}
    </div></div>
  </>;
}
