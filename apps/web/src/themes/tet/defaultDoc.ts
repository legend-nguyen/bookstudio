// "Khôi phục mẫu" for the Tết theme: "Tết nhà mình · Xuân Đinh Mùi 2027" (all copy original, Quốc ngữ only).
import type { Doc, Page } from '@bs/shared';
import { newElement, newPage, type ElementKind, type ElementOverrides } from '../../core/templates';
import type { Theme } from '../types';
import { P, TT } from './palette';
import { defaultToys } from './toys';

/** Swaps template copy (exact-string match) and the page title. */
const retext = (pg: Page, title: string, m: Record<string, string> = {}) => {
  pg.title = title;
  for (const e of pg.elements) if ((e.type === 'text' || e.type === 'bubble') && m[e.text]) e.text = m[e.text]!;
  return pg;
};

export function defaultDoc(theme: Theme): Doc {
  const X = (k: ElementKind, o: ElementOverrides) => newElement(k, P, o, theme.alias);
  const pages = [
    retext(newPage(theme, 'toc'), 'Mục lục', { 'Những câu chuyện đã kể, 2019 – 2026': 'Tết nhà mình, Xuân Đinh Mùi 2027' }),
    retext(newPage(theme, 'tetMoments'), 'Chuẩn bị đón Tết'),
    retext(newPage(theme, 'familyPhoto'), 'Đêm Giao thừa', { 'Cả nhà mình, Tết này': 'Quây quần đón Giao thừa' }),
    retext(newPage(theme, 'tetMoments'), 'Mùng Một', { 'Những ngày giáp Tết': 'Sáng mùng Một', 'Gói bánh chưng': 'Xông đất đầu năm', 'Dọn nhà đón Tết': 'Mừng tuổi ông bà', 'Đi chợ hoa': 'Đi lễ đầu năm' }),
    retext(newPage(theme, 'newYearWishes'), 'Lời chúc từ mọi người'),
    retext(newPage(theme, 'newYearGoals'), 'Điều ước năm mới'),
    retext(newPage(theme, 'seeYouTet'), 'Hẹn Tết sau'),
  ];
  pages[0]!.inToc = false;
  return {
    version: 1, theme: 'tet',
    site: { brand: 'Tết nhà mình', title: 'Tết nhà mình', accent: 'Xuân Đinh Mùi 2027', sub: 'Cuốn album nhỏ cho những ngày cả nhà sum vầy bên mâm cơm ngày Tết', cta: 'Gửi lời chúc Tết', ctaHref: '#chat' },
    chat: { enabled: true, icon: 'bubble', iconImage: '', color: TT.red, title: 'Gửi lời chúc Tết', greeting: 'Chúc mừng năm mới! Cảm ơn bạn đã ghé nhà mình ngày Tết. Để lại một lời chúc nhé!',
      replies: ['Chúc mừng năm mới!', 'An khang thịnh vượng', 'Vạn sự như ý'], autoReply: 'Nhà mình đã nhận được lời chúc. Chúc bạn năm mới an khang, vạn sự như ý!', side: 'right' },
    scene: { sunAzimuth: 145, sunElevation: 38, sunIntensity: 1, motes: true, variant: 'mai' }, // spring morning
    book: { cloth: TT.red, spine: TT.gold },
    cover: { id: 'cover', title: 'Bìa sách', bg: { type: 'preset', name: 'redGold' }, elements: [
      X('shape', { kind: 'rect', fill: TT.cream, radius: 18, stroke: TT.gold, strokeW: 4, x: 162, y: 70, w: 700, h: 500 }),
      X('text', { text: 'Xuân Đinh Mùi 2027', font: 'hand', size: 36, weight: 400, color: TT.red, align: 'center', x: 312, y: 96, w: 400, h: 48 }),
      X('text', { text: 'Tết nhà mình', font: 'brush', size: 110, weight: 400, color: TT.red, align: 'center', lh: 1.1, x: 182, y: 146, w: 660, h: 150 }),
      X('image', { src: 'art:courtyardMorning', x: 322, y: 320, w: 380, h: 230, radius: 12, borderW: 0 }),
      X('sticker', { shape: 'maiFlower', color: TT.mai, color2: TT.maiDeep, x: 170, y: 78, w: 100, h: 100, rot: -12, anim: 'none' }),
      X('sticker', { shape: 'wordPhuc', color: TT.red, color2: TT.gold, x: 750, y: 450, w: 100, h: 100, anim: 'pulse' }),
    ] },
    pages, toys: defaultToys(), assets: {},
  };
}
