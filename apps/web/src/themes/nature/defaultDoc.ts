// "Khôi phục mẫu" for the nature theme: playroom's 7-page structure, outdoor-journal copy, nature assets only (via Theme.alias).
import type { Doc, Page } from '@bs/shared';
import { newElement, newPage, type ElementKind, type ElementOverrides } from '../../core/templates';
import type { Theme } from '../types';
import { defaultToys } from './toys';
import { NAT, P } from './palette';

/** Swaps the template's playroom copy for outdoor copy (exact-string match; unknown strings stay). */
const retext = (pg: Page, m: Record<string, string>) => {
  for (const e of pg.elements) {
    if ((e.type === 'text' || e.type === 'bubble') && m[e.text]) e.text = m[e.text]!;
    if (e.type === 'button') { e.label = m[e.label] ?? e.label; e.href = m[e.href] ?? e.href; }
  }
  return pg;
};
const MAIL = 'mailto:hello@reuxanh.example';

export function defaultDoc(theme: Theme): Doc {
  const p = P, X = (k: ElementKind, o: ElementOverrides) => newElement(k, p, o, theme.alias);
  const pages = [
    retext(newPage(theme, 'toc'), { 'Những câu chuyện đã kể, 2019 – 2026': 'Những cung đường đã đi, 2019 – 2026' }),
    retext(newPage(theme, 'intro'), { 'Chúng tôi là LLStudio — một xưởng thiết kế nhỏ, vẽ website như vẽ tranh cho thiếu nhi: nhiều màu, nhiều nắng và thật dễ dùng.': 'Chúng tôi là rêu xanh — một nhóm thiết kế mê rừng, viết website như viết nhật ký dã ngoại: nhiều nắng, nhiều gió và thật dễ dùng.' }),
    newPage(theme, 'project', { art: 'sunrise', brand: 'Đồi Thông', title: 'Đồi Thông Glamping', cat: 'Website khu cắm trại · 2026', h1: 'Thức dậy giữa rừng,', h2: 'ngủ dưới sao trời', body: 'Mười chiếc lều gỗ bên dòng suối nhỏ trên cao nguyên.', fg: '#ffffff', accent: NAT.sun, accFg: NAT.ink }),
    newPage(theme, 'project', { art: 'campfire', brand: 'Lửa Hồng', title: 'Lửa Hồng Trekking', cat: 'Đặt tour · 2025', h1: 'Ba ngày băng rừng,', h2: 'một đêm bên lửa', body: 'Những tour leo núi nhỏ cho người mê đi bộ.', fg: '#fff7e8', accent: NAT.berry, accFg: '#ffffff' }),
    retext(newPage(theme, 'gallery'), { 'Gốm thủ công': 'Mùa lá đổ', 'Ứng dụng biển lặng': 'Suối Pù Luông' }),
    retext(newPage(theme, 'story'), {
      'Cuốn sách website này dễ thương quá, khách nào vào cũng lật thử! 😍': 'Khách đặt lều xong vẫn lật thêm vài trang cho vui! 😍',
      'Đội ngũ làm việc nhanh và vui như đi chơi.': 'Làm việc với nhóm mà cứ như đi dã ngoại.',
      '— Mai, chủ tiệm Lumen ☕': '— Hùng, Đồi Thông Glamping 🌲',
    }),
    retext(newPage(theme, 'contact'), {
      'Kể cho chúng tôi câu chuyện bạn muốn kể. Chúng tôi sẽ vẽ tranh.': 'Kể cho chúng tôi cung đường bạn muốn kể. Chúng tôi sẽ vẽ rừng.',
      'mailto:hello@llstudio.example': MAIL, 'hello@llstudio.example': 'hello@reuxanh.example',
    }),
  ];
  pages[0]!.inToc = false;
  // the intro button jumps to the contents page
  pages[1]!.elements.find(e => e.type === 'button')!.href = '#page:' + pages[0]!.id;
  return {
    version: 1, theme: 'nature',
    site: { brand: 'rêu xanh', title: 'Mỗi chuyến đi là', accent: 'một trang nhật ký rừng', sub: 'Nhấn vào sách để mở · di chuột lên trang để xem', cta: 'Liên hệ', ctaHref: MAIL },
    chat: { enabled: true, icon: 'bubble', iconImage: '', color: NAT.moss, title: 'Trò chuyện với rêu xanh', greeting: 'Xin chào! 🌿 Bạn muốn làm một cuốn sách-website cho khu cắm trại hay chuyến đi rừng của mình?', replies: ['Báo giá', 'Xem dự án', 'Gặp nhóm thiết kế'], autoReply: 'Cảm ơn bạn! Nhóm rêu xanh sẽ trả lời trong vòng 24 giờ 🏕️', side: 'right' },
    scene: { sunAzimuth: 230, sunElevation: 48, sunIntensity: 1, motes: true },
    book: { cloth: NAT.moss, spine: NAT.berry },
    cover: { id: 'cover', title: 'Bìa sách', bg: { type: 'preset', name: 'forest' }, elements: [
      X('sticker', { shape: 'sun', color: NAT.sun, color2: '#fff1c4', x: 110, y: 70, w: 100, h: 100, anim: 'pulse' }),
      X('sticker', { shape: 'leaf', color: NAT.leaf, x: 470, y: 330, w: 150, h: 150, anim: 'wiggle' }),
      X('shape', { kind: 'rect', fill: p.cream, radius: 16, x: 70, y: 448, w: 360, h: 128, strokeW: 0 }),
      X('shape', { kind: 'rect', fill: 'transparent', radius: 10, stroke: NAT.moss, strokeW: 4, x: 82, y: 460, w: 336, h: 104 }),
      X('text', { text: 'rêu xanh', font: 'display', size: 50, weight: 800, color: p.ink, x: 108, y: 470, w: 300, h: 58 }),
      X('text', { text: 'nhật ký dã ngoại', font: 'serif', italic: true, size: 26, weight: 400, color: p.wood, x: 110, y: 524, w: 300, h: 32 }),
      X('sticker', { shape: 'mushroom', color: NAT.berry, color2: '#fff7e8', x: 380, y: 420, w: 90, h: 90, rot: 10, anim: 'wiggle' }),
    ] },
    pages, toys: defaultToys(), assets: {},
  };
}
