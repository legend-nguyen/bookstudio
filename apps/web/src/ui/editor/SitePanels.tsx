// 🌐 Website & chủ đề tab panels (legacy renderLeft 'site' / rSite): themes, cover colours, data; hero, CTA and chat.
import type { ChatIcon } from '@bs/shared';
import { THEMES } from '../../themes';
import { CHAT_ICON_LABELS, ICONS } from '../ChatWidget';
import { useDoc, useEngine } from '../engineContext';
import { bind, clickable, ColorField, SelectField, TextField, ToggleField, useCtl, type Binding } from './fields';

export function SiteToolbox() {
  const engine = useEngine(), ctl = useCtl(), d = useDoc(), sw = engine.theme.swatches.slice(0, 8);
  const onBook = (_k: string, live: boolean) => { ctl.rebuildBookSoon(); if (!live) engine.commit(); };
  return (
    <aside className="panel left" id="left">
      <div className="sec"><h3>Chủ đề · bối cảnh</h3>
        {Object.values(THEMES).map(x => <div key={x.key} className={'theme-card' + (x.key === d.theme ? ' on' : '') + (x.comingSoon ? ' soon' : '')} {...clickable(() => ctl.setTheme(x.key))}>
          <div className="pv">{x.preview.map(c => <i key={c} style={{ background: c }} />)}</div>
          <div><b>{x.name}</b><small>{x.tagline}</small></div>
          <span className="tag">{x.key === d.theme ? 'Đang dùng' : x.comingSoon ? 'Sắp có' : 'Chọn'}</span>
        </div>)}
        <p className="note">Mỗi chủ đề mang theo sàn/nền 3D, ánh sáng, bộ đồ chơi, nền trang, tranh động và hình dán riêng — nội dung trang của bạn được giữ nguyên.</p>
      </div>
      <div className="sec"><h3>Bìa sách 3D</h3>
        <ColorField label="Vải bìa" b={bind(d.book, 'cloth', onBook)} sw={sw} />
        <ColorField label="Gáy sách" b={bind(d.book, 'spine', onBook)} sw={sw} />
      </div>
      <div className="sec"><h3>Dữ liệu</h3>
        <div className="btns"><button className="btn" onClick={() => ctl.exportJSON()}>⬇ Xuất JSON</button><button className="btn" onClick={() => ctl.importJSON()}>⬆ Nhập JSON</button></div>
        <div className="btns" style={{ marginTop: 6 }}><button className="btn warn" onClick={() => ctl.resetTemplate()}>↺ Khôi phục mẫu</button></div>
        <p className="note">Mọi thay đổi tự lưu trong trình duyệt (IndexedDB). Xuất JSON để sao lưu hoặc chuyển máy.</p>
      </div>
    </aside>
  );
}

export function SiteInspector() {
  const engine = useEngine(), ctl = useCtl(), d = useDoc(), s = d.site, c = d.chat, sw = engine.theme.swatches;
  // hero / nav / chat follow every keystroke (applySite); a commit makes the undo point
  const onSet = (_k: string, live: boolean) => { engine.applySite(); if (!live) engine.commit(); };
  const replies: Binding<string> = { get: () => c.replies.join(', '), set: (v, live) => bind(c, 'replies', onSet).set(v.split(',').map(x => x.trim()).filter(Boolean), live) };
  const icon = (k: ChatIcon) => { if (k === 'image' && !c.iconImage) { ctl.chatIcon(); return; } bind(c, 'icon', onSet).set(k, false); };
  const iconImg = c.iconImage && engine.store.assetUrl(c.iconImage);
  return (
    <aside className="panel right" id="right">
      <div className="sec"><h3>🏠 Trang chủ</h3>
        <TextField label="Tiêu đề" b={bind(s, 'title', onSet)} />
        <TextField label="Chữ nghiêng" b={bind(s, 'accent', onSet)} />
        <TextField label="Dòng phụ" b={bind(s, 'sub', onSet)} />
      </div>
      <div className="sec"><h3>💬 Nút chat</h3>
        <ToggleField label="Hiện nút chat" b={bind(c, 'enabled', onSet)} />
        {c.enabled && <>
          <div className="row col"><label>Biểu tượng</label><div className="ico-pick">
            {(Object.keys(ICONS) as Exclude<ChatIcon, 'image'>[]).map(k => <button key={k} className={c.icon === k ? 'on' : ''} title={CHAT_ICON_LABELS[k]} aria-label={CHAT_ICON_LABELS[k]}
              style={{ background: c.color, color: '#2a1606' }} onClick={() => icon(k)}>{ICONS[k]}</button>)}
            <button className={c.icon === 'image' ? 'on' : ''} title={CHAT_ICON_LABELS.image} aria-label={CHAT_ICON_LABELS.image} style={{ background: c.color }} onClick={() => icon('image')}>
              {iconImg ? <img src={iconImg} alt="" /> : '⬆'}</button>
          </div></div>
          {c.icon === 'image' && <div className="btns" style={{ marginTop: 6 }}><button className="btn" onClick={() => ctl.chatIcon()}>⬆ Đổi ảnh biểu tượng</button></div>}
          <ColorField label="Màu nút" b={bind(c, 'color', onSet)} sw={sw} />
          <SelectField label="Vị trí" b={bind(c, 'side', onSet)} opts={[['left', '◧ Trái'], ['right', 'Phải ◨']]} seg />
          <TextField label="Tiêu đề khung" b={bind(c, 'title', onSet)} />
          <TextField label="Lời chào" b={bind(c, 'greeting', onSet)} rows={3} />
          <TextField label="Gợi ý nhanh" b={replies} ph="cách nhau bằng dấu phẩy" />
          <TextField label="Trả lời tự động" b={bind(c, 'autoReply', onSet)} rows={2} />
          <div className="btns" style={{ marginTop: 10 }}><button className="btn pri" onClick={() => engine.followHref('#chat')}>💬 Mở thử khung chat</button></div>
        </>}
      </div>
    </aside>
  );
}
