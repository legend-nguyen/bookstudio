// "Khôi phục mẫu" for the love theme: the shared notebook of the fictional couple Nam & Linh (all copy original).
import type { Doc, Page } from '@bs/shared';
import { newElement, newPage, type ElementKind, type ElementOverrides } from '../../core/templates';
import type { Theme } from '../types';
import { L, P } from './palette';
import { defaultToys } from './toys';

/** Swaps template copy (exact-string match) and the page title. */
const retext = (pg: Page, title: string, m: Record<string, string> = {}) => {
  pg.title = title;
  for (const e of pg.elements) if ((e.type === 'text' || e.type === 'bubble') && m[e.text]) e.text = m[e.text]!;
  return pg;
};

export function defaultDoc(theme: Theme): Doc {
  const p = P, X = (k: ElementKind, o: ElementOverrides) => newElement(k, p, o, theme.alias);
  const pages = [
    retext(newPage(theme, 'toc'), 'Mục lục', { 'Những câu chuyện đã kể, 2019 – 2026': 'Sổ chung của Nam & Linh, từ 2023' }),
    retext(newPage(theme, 'daysTogether'), 'Chúng mình'),
    retext(newPage(theme, 'twoVoices'), 'Lần đầu gặp', {
      'Cùng một ngày, hai trí nhớ': 'Lần đầu gặp',
      'Tên 1 viết': 'Nam viết', 'Tên 2 viết': 'Linh viết',
      'Kể lại ngày ấy theo trí nhớ của Tên 1.': 'Hôm đó là thứ Năm, quán cà phê đông nghịt. Linh ngồi nhầm vào bàn mình đã đặt, rồi mượn luôn cái sạc điện thoại. Linh gọi trà đào và nói về mèo suốt hai tiếng. Mình nhớ rất rõ.',
      'Kể lại ngày ấy theo trí nhớ của Tên 2.': 'Thứ Sáu chứ, và quán vắng tanh. Nam mới là người ngồi nhầm bàn, cái sạc cũng là của mình. Có nói về mèo thật, nhưng chỉ một tiếng thôi. Còn trà đào thì… ừ, đoạn đó đúng.',
    }),
    retext(newPage(theme, 'filmStrip'), 'Những chuyến đi'),
    retext(newPage(theme, 'littleRituals'), 'Thói quen nhỏ'),
    retext(newPage(theme, 'songCard'), 'Bài hát của chúng mình'),
    retext(newPage(theme, 'letter'), 'Điều muốn nói', {
      'Viết ở đây những điều thường ngày khó nói thành lời: một lời cảm ơn, một điều đã học được từ nhau, một mong muốn cho những năm tới.':
        'Gửi chúng mình của sau này,\nNếu có hôm bận quá, hãy nhớ buổi chiều đầu tiên dọn về đây: hai cái cốc, một chồng sách chưa kịp xếp, và vệt nắng xiên qua cửa sổ. Không cần gì lớn lao, chỉ cần vẫn ngồi chung một tấm thảm và kể nhau nghe chuyện trong ngày.',
      '— Tên 1 & Tên 2': '— Nam & Linh',
    }),
    retext(newPage(theme, 'thanks'), 'Cảm ơn vì đã ở đây'),
  ];
  pages[0]!.inToc = false;
  return {
    version: 1, theme: 'love',
    site: { brand: 'Nam & Linh', title: 'Góc nhà', accent: 'của chúng mình', sub: 'Sổ chung · bắt đầu từ 14.02.2023', cta: 'Gửi lời nhắn', ctaHref: '#chat' },
    chat: { enabled: true, icon: 'bubble', iconImage: '', color: L.terracotta, title: 'Gửi lời nhắn', greeting: 'Chào bạn, cảm ơn đã ghé góc nhà của chúng mình!',
      replies: ['Hai bạn dễ thương quá!', 'Chúc hai bạn luôn vui', 'Kể thêm đi!'], autoReply: 'Nam & Linh đã nhận được lời nhắn, cảm ơn bạn nhiều!', side: 'right' },
    scene: { sunAzimuth: 250, sunElevation: 26, sunIntensity: 1, motes: true }, // low sun through the left glass door
    book: { cloth: L.cloth, spine: L.terracotta },
    cover: { id: 'cover', title: 'Bìa sách', bg: { type: 'preset', name: 'linen' }, elements: [
      X('text', { text: 'Sổ chung', font: 'hand', size: 34, weight: 400, color: p.wood, align: 'center', x: 312, y: 70, w: 400, h: 44 }),
      X('text', { text: 'Nam & Linh', font: 'serif', italic: true, size: 112, weight: 600, color: p.ink, align: 'center', lh: 1.1, x: 112, y: 120, w: 800, h: 136 }),
      X('text', { text: '{ngày:2023-02-14} ngày', font: 'hand', size: 40, weight: 400, color: L.terracotta, align: 'center', x: 262, y: 262, w: 500, h: 52 }),
      X('image', { src: 'art:handsLine', x: 262, y: 340, w: 500, h: 236, radius: 12, borderW: 0 }),
    ] },
    pages, toys: defaultToys(), assets: {},
  };
}
