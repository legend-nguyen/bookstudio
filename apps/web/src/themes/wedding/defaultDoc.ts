// "Khôi phục mẫu" for the wedding theme: album of the fictional couple Minh & Thư (all copy original).
import { PY } from '@bs/shared';
import type { Doc, Page } from '@bs/shared';
import { newElement, newPage, type ElementKind, type ElementOverrides } from '../../core/templates';
import type { Theme } from '../types';
import { P, W } from './palette';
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
    retext(newPage(theme, 'toc'), 'Mục lục', { 'Những câu chuyện đã kể, 2019 – 2026': 'Hành trình của Minh & Thư, 2019 – 2026' }),
    retext(newPage(theme, 'timeline'), 'Chuyện của chúng mình'),
    retext(newPage(theme, 'fullPhoto'), 'Ngày cầu hôn', { 'Khoảnh khắc': 'Ngày cầu hôn', 'Một dòng ngắn kể lại khoảnh khắc này.': 'Chiều cuối thu bên hồ, anh hỏi và em gật đầu.' }),
    retext(newPage(theme, 'polaroids'), 'Album ảnh cưới', { 'Album ảnh': 'Album ảnh cưới' }),
    Object.assign(newPage(theme), { title: 'Lễ đường', bg: { type: 'preset', name: 'linen' }, elements: [
      X('image', { src: 'art:floralCloud', x: 22, y: 22, w: 560, h: PY - 44, radius: 14, borderW: 0 }),
      X('text', { text: 'Lễ đường', font: 'script', size: 72, weight: 600, color: p.ink, x: 630, y: 90, w: 360, h: 90, lh: 1.1 }),
      X('text', { text: '“Giữa trăm nghìn ngã rẽ, chúng mình chọn cùng một lối đi — và đi thật chậm, để kịp nắm tay nhau.”', font: 'serif', italic: true, size: 28, color: p.inkSoft, x: 632, y: 200, w: 350, h: 200, lh: 1.4 }),
      X('text', { text: '— Minh & Thư', font: 'script', size: 34, weight: 500, color: p.wood, x: 632, y: 420, w: 350, h: 44 }),
      X('sticker', { shape: 'candle', color: W.ivory, color2: '#FFD27A', x: 640, y: 500, w: 70, h: 100, anim: 'pulse' }),
      X('sticker', { shape: 'babysBreath', color: '#ffffff', x: 880, y: 470, w: 100, h: 130, anim: 'wiggle' }),
    ] }),
    retext(newPage(theme, 'wishes'), 'Lời chúc từ mọi người'),
    retext(newPage(theme, 'thanks'), 'Cảm ơn'),
  ];
  pages[0]!.inToc = false;
  return {
    version: 1, theme: 'wedding',
    site: { brand: 'Minh & Thư', title: 'Chuyện tình của', accent: 'chúng mình', sub: 'Album cưới · 20.12.2026', cta: 'Gửi lời chúc', ctaHref: '#chat' },
    chat: { enabled: true, icon: 'bubble', iconImage: '', color: W.rose, title: 'Gửi lời chúc', greeting: 'Cảm ơn bạn đã ghé thăm album của chúng mình!', replies: ['Chúc mừng hạnh phúc!', 'Trăm năm hạnh phúc', 'Đẹp đôi quá!'], autoReply: 'Minh & Thư cảm ơn lời chúc của bạn ♥', side: 'right' },
    scene: { sunAzimuth: 320, sunElevation: 50, sunIntensity: 1, motes: true }, // warm stage light from the front-left
    book: { cloth: W.cloth, spine: W.champagne },
    cover: { id: 'cover', title: 'Bìa sách', bg: { type: 'preset', name: 'goldFrame' }, elements: [
      X('shape', { kind: 'circle', fill: 'transparent', radius: 0, stroke: W.champagne, strokeW: 3, x: 452, y: 70, w: 120, h: 120 }),
      X('text', { text: 'M & T', font: 'serif', size: 40, weight: 600, color: p.wood, align: 'center', x: 452, y: 106, w: 120, h: 50 }),
      X('text', { text: 'Minh & Thư', font: 'script', size: 124, weight: 600, color: p.ink, align: 'center', x: 112, y: 214, w: 800, h: 150, lh: 1.1 }),
      X('text', { text: 'Lễ cưới · Trăm năm hạnh phúc', font: 'serif', italic: true, size: 30, color: p.inkSoft, align: 'center', x: 162, y: 380, w: 700, h: 42 }),
      X('text', { text: '20 · 12 · 2026', font: 'display', size: 36, weight: 700, color: p.wood, align: 'center', x: 312, y: 440, w: 400, h: 46 }),
      X('sticker', { shape: 'laurel', color: W.sage, color2: W.rose, x: 457, y: 500, w: 110, h: 84 }),
      X('sticker', { shape: 'rose', color: W.blush, x: 70, y: 70, w: 110, h: 110, rot: -14, anim: 'wiggle' }),
      X('sticker', { shape: 'rose', color: W.rose, x: 846, y: 460, w: 110, h: 110, rot: 12, anim: 'wiggle' }),
    ] },
    pages, toys: defaultToys(), assets: {},
  };
}
