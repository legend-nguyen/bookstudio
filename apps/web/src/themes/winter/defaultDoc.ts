// "Khôi phục mẫu" for the winter theme: a family winter album (all copy original, no song lyrics).
import type { Doc, Page } from '@bs/shared';
import { newElement, newPage, type ElementKind, type ElementOverrides } from '../../core/templates';
import type { Theme } from '../types';
import { P, WN } from './palette';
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
    retext(newPage(theme, 'toc'), 'Mục lục', { 'Những câu chuyện đã kể, 2019 – 2026': 'Album mùa đông của cả nhà' }),
    retext(newPage(theme, 'yearInReview'), 'Một năm nhìn lại'),
    retext(newPage(theme, 'polaroids'), 'Khoảnh khắc đáng nhớ'),
    retext(newPage(theme, 'wishList'), 'Danh sách điều ước'),
    retext(newPage(theme, 'christmasCard'), 'Lời chúc'),
    retext(newPage(theme, 'seeYou'), 'Hẹn mùa sau'),
  ];
  pages[0]!.inToc = false;
  return {
    version: 1, theme: 'winter',
    site: { brand: 'Mùa đông', title: 'Mùa đông', accent: 'của chúng mình', sub: 'Album nhỏ cho những ngày lạnh, đèn vàng và tuyết rơi', cta: 'Gửi lời chúc', ctaHref: '#chat' },
    chat: { enabled: true, icon: 'bubble', iconImage: '', color: WN.berry, title: 'Gửi lời chúc', greeting: 'Giáng sinh an lành! Cảm ơn bạn đã ghé qua góc mùa đông của chúng mình.',
      replies: ['Giáng sinh an lành!', 'Chúc mùa đông ấm áp', 'Năm mới thật nhiều niềm vui'], autoReply: 'Đã nhận được lời chúc của bạn, chúc bạn mùa đông ấm áp!', side: 'right' },
    scene: { sunAzimuth: 200, sunElevation: 18, sunIntensity: 1, motes: true, variant: 'christmas' }, // low sun: evening, fire and tree lights lead
    book: { cloth: WN.pine, spine: WN.berry },
    cover: { id: 'cover', title: 'Bìa sách', bg: { type: 'preset', name: 'plaid' }, elements: [
      X('shape', { kind: 'rect', fill: WN.cream, radius: 18, stroke: WN.gold, strokeW: 3, x: 132, y: 70, w: 760, h: 500 }),
      X('text', { text: 'Album', font: 'hand', size: 38, weight: 400, color: WN.berry, align: 'center', x: 312, y: 100, w: 400, h: 48 }),
      X('text', { text: 'Mùa đông của chúng mình', font: 'script', size: 84, weight: 400, color: WN.pine, align: 'center', lh: 1.1, x: 162, y: 150, w: 700, h: 200 }),
      X('image', { src: 'art:snowWindow', x: 322, y: 360, w: 380, h: 190, radius: 12, borderW: 0 }),
      X('sticker', { shape: 'holly', color: WN.pine, color2: WN.berry, x: 140, y: 74, w: 110, h: 110, rot: -14, anim: 'none' }),
      X('sticker', { shape: 'snowflake', color: WN.pine, x: 790, y: 470, w: 80, h: 80, anim: 'spin' }),
    ] },
    pages, toys: defaultToys(), assets: {},
  };
}
