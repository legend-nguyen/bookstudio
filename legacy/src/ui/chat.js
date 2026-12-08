// Floating chat launcher + panel, fully driven by doc.chat.
import { esc } from '../core/util.js';
import { resolveSrc } from '../core/render.js';

export const CHAT_ICONS = {
  bubble: '<svg viewBox="0 0 24 24"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 4v-4h0A2.5 2.5 0 0 1 3 13.5z" fill="currentColor"/></svg>',
  smile: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" fill="currentColor"/><circle cx="9" cy="10" r="1.3" fill="var(--chat-bg)"/><circle cx="15" cy="10" r="1.3" fill="var(--chat-bg)"/><path d="M8 14c2 2.4 6 2.4 8 0" stroke="var(--chat-bg)" stroke-width="1.8" fill="none" stroke-linecap="round"/></svg>',
  pinwheel: '<svg viewBox="0 0 24 24"><path d="M12 12V2l8 6z" fill="#E2452C"/><path d="M12 12h10l-6 8z" fill="#2B7CDC"/><path d="M12 12v10l-8-6z" fill="#3aa65a"/><path d="M12 12H2l6-8z" fill="#fff"/></svg>',
  heart: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="currentColor"/></svg>',
  wave: '<span style="font-size:26px;line-height:1">👋</span>',
};
export const CHAT_ICON_LABELS = { bubble: 'Bong bóng', smile: 'Mặt cười', pinwheel: 'Chong chóng', heart: 'Trái tim', wave: 'Vẫy tay', image: 'Ảnh tải lên' };

const ink = hex => { const n = parseInt((hex || '#000').slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return (r * 299 + g * 587 + b * 114) / 1000 > 150 ? '#2a1606' : '#ffffff'; };

export class Chat {
  constructor(root) {
    this.root = root; this.open = false; this.log = [];
    root.innerHTML = `<div class="chat-panel"><header><b></b><button class="x" aria-label="Đóng">×</button></header><div class="msgs"></div><div class="quick"></div><form><input placeholder="Nhập tin nhắn…" /><button>Gửi</button></form></div><button class="chat-launch" aria-label="Mở chat"></button>`;
    this.panel = root.querySelector('.chat-panel'); this.launch = root.querySelector('.chat-launch');
    this.msgs = root.querySelector('.msgs'); this.quick = root.querySelector('.quick');
    this.launch.onclick = () => this.toggle(); root.querySelector('.x').onclick = () => this.toggle(false);
    root.querySelector('form').onsubmit = e => { e.preventDefault(); const i = e.target.querySelector('input'); if (i.value.trim()) this.send(i.value.trim()); i.value = ''; };
  }
  toggle(v = !this.open) { this.open = v; this.root.classList.toggle('open', v); }
  update(cfg, doc) {
    this.cfg = cfg; this.doc = doc;
    this.root.style.display = cfg.enabled ? '' : 'none';
    this.root.classList.toggle('left', cfg.side === 'left');
    this.root.style.setProperty('--chat-bg', cfg.color); this.root.style.setProperty('--chat-fg', ink(cfg.color));
    const img = cfg.icon === 'image' && resolveSrc(cfg.iconImage, doc);
    this.launch.innerHTML = img ? `<img src="${img}" alt="">` : (CHAT_ICONS[cfg.icon] || CHAT_ICONS.bubble);
    this.root.querySelector('header b').textContent = cfg.title;
    this.quick.innerHTML = (cfg.replies || []).filter(Boolean).map(r => `<button type="button">${esc(r)}</button>`).join('');
    this.quick.querySelectorAll('button').forEach(b => b.onclick = () => this.send(b.textContent));
    this.renderMsgs();
  }
  send(text) {
    this.log.push({ me: true, text }); this.renderMsgs();
    setTimeout(() => { this.log.push({ me: false, text: this.cfg.autoReply }); this.renderMsgs(); }, 700);
  }
  renderMsgs() {
    const all = [{ me: false, text: this.cfg.greeting }, ...this.log];
    this.msgs.innerHTML = all.map(m => `<div class="m ${m.me ? 'me' : ''}">${esc(m.text)}</div>`).join('');
    this.msgs.scrollTop = 1e6;
  }
}
