// "Khôi phục mẫu" for the sea theme: playroom's 7-page structure, travel copy, sea assets only (via Theme.alias).
import type { Doc, Page } from '@bs/shared';
import { newElement, newPage, type ElementKind, type ElementOverrides } from '../../core/templates';
import type { Theme } from '../types';
import { defaultToys } from './toys';
import { P, SEA } from './palette';

/** Swaps the template's playroom copy for travel copy (exact-string match; unknown strings stay). */
const retext = (pg: Page, m: Record<string, string>) => {
  for (const e of pg.elements) {
    if ((e.type === 'text' || e.type === 'bubble') && m[e.text]) e.text = m[e.text]!;
    if (e.type === 'button') { e.label = m[e.label] ?? e.label; e.href = m[e.href] ?? e.href; }
  }
  return pg;
};
const MAIL = 'mailto:hello@songnho.example';

export function defaultDoc(theme: Theme): Doc {
  const p = P, X = (k: ElementKind, o: ElementOverrides) => newElement(k, p, o, theme.alias);
  const pages = [
    retext(newPage(theme, 'toc'), { 'Những câu chuyện đã kể, 2019 – 2026': 'Những chuyến đi đã kể, 2019 – 2026' }),
    retext(newPage(theme, 'intro'), { 'Chúng tôi là LLStudio — một xưởng thiết kế nhỏ, vẽ website như vẽ tranh cho thiếu nhi: nhiều màu, nhiều nắng và thật dễ dùng.': 'Chúng tôi là sóng nhỏ — một nhóm thiết kế mê biển, làm website du lịch như gửi bưu thiếp: nhiều nắng, nhiều gió và thật dễ dùng.' }),
    newPage(theme, 'project', { art: 'boat', brand: 'Hải Đảo', title: 'Hải Đảo Tours', cat: 'Website du lịch · 2026', h1: 'Ra khơi thật sớm,', h2: 'về khi nắng tắt', body: 'Tour thuyền buồm quanh những hòn đảo nhỏ miền Trung.', fg: '#ffffff', accent: SEA.sun, accFg: SEA.ink }),
    newPage(theme, 'project', { art: 'lighthouse', brand: 'Đèn Biển', title: 'Đèn Biển Homestay', cat: 'Đặt phòng · 2025', h1: 'Ngủ cạnh hải đăng,', h2: 'thức cùng sóng', body: 'Ba căn phòng nhỏ nhìn thẳng ra biển đêm.', fg: '#fff7e8', accent: SEA.coral, accFg: '#ffffff' }),
    retext(newPage(theme, 'gallery'), { 'Gốm thủ công': 'Cua đá Lý Sơn', 'Ứng dụng biển lặng': 'Sóng Quy Nhơn' }),
    retext(newPage(theme, 'story'), {
      'Cuốn sách website này dễ thương quá, khách nào vào cũng lật thử! 😍': 'Khách đặt tour xong vẫn lật thêm vài trang cho vui! 😍',
      'Đội ngũ làm việc nhanh và vui như đi chơi.': 'Làm việc với nhóm mà cứ như đi nghỉ mát.',
      '— Mai, chủ tiệm Lumen ☕': '— Lan, Hải Đảo Tours ⛵',
    }),
    retext(newPage(theme, 'contact'), {
      'Kể cho chúng tôi câu chuyện bạn muốn kể. Chúng tôi sẽ vẽ tranh.': 'Kể cho chúng tôi chuyến đi bạn muốn kể. Chúng tôi sẽ vẽ biển.',
      'mailto:hello@llstudio.example': MAIL, 'hello@llstudio.example': 'hello@songnho.example',
    }),
  ];
  pages[0]!.inToc = false;
  // the intro button jumps to the contents page
  pages[1]!.elements.find(e => e.type === 'button')!.href = '#page:' + pages[0]!.id;
  return {
    version: 1, theme: 'sea',
    site: { brand: 'sóng nhỏ', title: 'Mỗi chuyến đi là', accent: 'một tấm bưu thiếp', sub: 'Nhấn vào sách để mở · di chuột lên trang để xem', cta: 'Liên hệ', ctaHref: MAIL },
    chat: { enabled: true, icon: 'bubble', iconImage: '', color: SEA.coral, title: 'Trò chuyện với sóng nhỏ', greeting: 'Xin chào! 🌊 Bạn muốn làm một cuốn sách-website cho chuyến đi hay khu nghỉ của mình?', replies: ['Báo giá', 'Xem dự án', 'Gặp nhóm thiết kế'], autoReply: 'Cảm ơn bạn! Nhóm sóng nhỏ sẽ trả lời trong vòng 24 giờ ⛱️', side: 'right' },
    scene: { sunAzimuth: 220, sunElevation: 62, sunIntensity: 1, motes: true },
    book: { cloth: SEA.ocean, spine: SEA.coral },
    cover: { id: 'cover', title: 'Bìa sách', bg: { type: 'preset', name: 'horizon' }, elements: [
      X('sticker', { shape: 'gull', color: '#ffffff', x: 120, y: 90, w: 90, h: 60, anim: 'float' }),
      X('sticker', { shape: 'wave', color: '#ffffff', color2: SEA.sun, x: 470, y: 330, w: 150, h: 150, anim: 'wiggle' }),
      X('shape', { kind: 'rect', fill: p.cream, radius: 16, x: 70, y: 448, w: 360, h: 128, strokeW: 0 }),
      X('shape', { kind: 'rect', fill: 'transparent', radius: 10, stroke: SEA.coral, strokeW: 4, x: 82, y: 460, w: 336, h: 104 }),
      X('text', { text: 'sóng nhỏ', font: 'display', size: 50, weight: 800, color: p.ink, x: 108, y: 470, w: 300, h: 58 }),
      X('text', { text: 'sổ tay những chuyến đi', font: 'serif', italic: true, size: 26, weight: 400, color: p.wood, x: 110, y: 524, w: 300, h: 32 }),
      X('sticker', { shape: 'starfish', color: SEA.coral, color2: SEA.sun, x: 380, y: 420, w: 90, h: 90, rot: 14, anim: 'wiggle' }),
    ] },
    pages, toys: defaultToys(), assets: {},
  };
}
