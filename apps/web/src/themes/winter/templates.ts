// Winter page templates (Theme.templates), listed after the shared ones. Every photo slot is 'art:photoPlaceholder'.
// Copy is original and neutral ("chúng mình"); no song lyrics.
import { newElement, type ElementKind, type ElementOverrides, type Template } from '../../core/templates';
import type { Palette } from '../types';
import { WN } from './palette';

const PH = 'art:photoPlaceholder';
const el = (p: Palette) => (k: ElementKind, o: ElementOverrides) => newElement(k, p, o);
const hand = (text: string, o: ElementOverrides): ElementOverrides => ({ text, font: 'hand', weight: 400, italic: false, lh: 1.25, ...o });
const MONTHS = ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'];
export const WISHES = ['Một chuyến đi ngắn, chỉ cần có tuyết', 'Học xong cách nướng bánh gừng', 'Gọi điện cho ông bà mỗi Chủ nhật', 'Đọc hết chồng sách còn dang dở', 'Ngủ đủ, đi bộ nhiều hơn một chút', 'Gửi thiệp tay cho những người thân thương'];

const templates: Template[] = [
  { key: 'christmasCard', label: 'Thiệp Giáng sinh', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Lời chúc', bg: { type: 'preset', name: 'velvet' }, elements: [
      E('shape', { kind: 'rect', fill: WN.cream, radius: 18, stroke: WN.gold, strokeW: 3, x: 132, y: 44, w: 760, h: 552 }),
      E('shape', { kind: 'rect', fill: 'rgba(0,0,0,0)', radius: 12, stroke: WN.berry, strokeW: 2, x: 152, y: 64, w: 720, h: 512 }),
      E('sticker', { shape: 'holly', color: WN.pine, color2: WN.berry, x: 156, y: 66, w: 110, h: 110, rot: -14, anim: 'none' }),
      E('sticker', { shape: 'holly', color: WN.pine, color2: WN.berry, x: 758, y: 66, w: 110, h: 110, rot: 100, anim: 'none' }),
      E('text', { text: 'Giáng sinh an lành', font: 'script', size: 84, weight: 400, color: WN.berry, align: 'center', lh: 1.1, x: 182, y: 120, w: 660, h: 110 }),
      E('text', hand('Chúc bạn một mùa đông ấm áp: nhà có ánh đèn vàng, bàn có món ngon, và bên cạnh là những người mình thương.', { size: 32, color: p.inkSoft, align: 'center', lh: 1.45, x: 212, y: 250, w: 600, h: 150 })),
      E('image', { src: 'art:treeLights', x: 402, y: 410, w: 220, h: 134, radius: 12, borderW: 0 }),
      E('text', hand('— Từ chúng mình', { size: 30, color: WN.pine, align: 'right', x: 560, y: 520, w: 290, h: 40 })),
      E('sticker', { shape: 'star', color: WN.gold, x: 470, y: 18, w: 84, h: 84, anim: 'pulse' }),
    ] }; } },
  { key: 'wishList', label: 'Danh sách điều ước', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Danh sách điều ước', bg: { type: 'preset', name: 'paper' }, elements: [
      E('text', hand('Danh sách điều ước', { size: 60, color: p.ink, x: 64, y: 40, w: 640, h: 72 })),
      E('text', hand('cho mùa đông này và cả năm sau', { size: 28, color: WN.berry, x: 68, y: 110, w: 600, h: 40 })),
      ...WISHES.flatMap((t, i) => [
        E('shape', { kind: 'rect', fill: '#FFFFFF', radius: 6, stroke: WN.pine, strokeW: 3, x: 72, y: 178 + i * 70, w: 34, h: 34 }),
        E('text', hand(i < 2 ? '✓' : '', { size: 40, color: WN.berry, x: 74, y: 166 + i * 70, w: 40, h: 50 })),
        E('text', hand(t, { size: 30, color: p.inkSoft, x: 126, y: 174 + i * 70, w: 600, h: 44 })),
      ]),
      E('sticker', { shape: 'gift', color: WN.berry, color2: WN.gold, x: 790, y: 140, w: 150, h: 150, rot: 6, anim: 'none' }),
      E('sticker', { shape: 'candyCane', color: WN.berry, color2: '#FFFFFF', x: 800, y: 360, w: 120, h: 160, rot: -10, anim: 'wiggle' }),
    ] }; } },
  { key: 'yearInReview', label: 'Một năm nhìn lại (12 tháng)', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Một năm nhìn lại', bg: { type: 'preset', name: 'kraftWrap' }, elements: [
      E('text', { text: 'Một năm nhìn lại', font: 'serif', italic: true, size: 54, weight: 600, color: p.ink, x: 60, y: 30, w: 640, h: 70 }),
      E('sticker', { shape: 'snowflake', color: WN.pine, x: 900, y: 26, w: 80, h: 80, anim: 'spin' }),
      ...MONTHS.flatMap((m, i) => { const x = 40 + (i % 6) * 160, y = 132 + Math.floor(i / 6) * 250; return [
        E('image', { src: PH, x, y, w: 144, h: 172, rot: (i % 3 - 1) * 2, radius: 4, borderW: 6, borderC: '#ffffff' }),
        E('text', hand(m, { size: 26, color: WN.berry, align: 'center', x, y: y + 184, w: 144, h: 34 })),
      ]; }),
    ] }; } },
  { key: 'giftTags', label: 'Thẻ quà tặng', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Thẻ quà tặng', bg: { type: 'preset', name: 'kraftWrap' }, elements: [
      E('text', hand('Thẻ quà tặng', { size: 56, color: p.ink, x: 60, y: 30, w: 600, h: 66 })),
      ...([WN.cream, WN.snow, '#E6D3B8', WN.cream, WN.snow, '#E6D3B8'] as const).flatMap((fill, i) => { const x = 60 + (i % 3) * 310, y = 120 + Math.floor(i / 3) * 250, rot = (i % 2 ? 2 : -2); return [
        E('shape', { kind: 'rect', fill, radius: 16, stroke: i % 2 ? WN.pine : WN.berry, strokeW: 2, x, y, w: 280, h: 210, rot }),
        E('shape', { kind: 'circle', fill: 'rgba(0,0,0,0)', stroke: WN.inkSoft, strokeW: 3, x: x + 124, y: y + 14, w: 32, h: 32, rot }),
        E('text', hand('Gửi: …', { size: 32, color: p.ink, x: x + 24, y: y + 66, w: 236, h: 44, rot })),
        E('text', hand('Từ: …', { size: 32, color: p.inkSoft, x: x + 24, y: y + 126, w: 236, h: 44, rot })),
        E('sticker', { shape: (['holly', 'ornament', 'snowflake', 'star', 'bell', 'pineSprig'] as const)[i]!, color: i % 2 ? WN.berry : WN.pine, color2: WN.gold, x: x + 200, y: y + 140, w: 70, h: 70, rot, anim: 'none' }),
      ]; }),
    ] }; } },
  { key: 'polaroids', label: 'Ảnh polaroid', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Khoảnh khắc đáng nhớ', bg: { type: 'preset', name: 'plaid' }, elements: [
      E('shape', { kind: 'rect', fill: WN.cream, radius: 10, strokeW: 0, x: 300, y: 24, w: 424, h: 76, rot: -1 }),
      E('text', hand('Khoảnh khắc đáng nhớ', { size: 44, color: p.ink, align: 'center', x: 300, y: 34, w: 424, h: 56, rot: -1 })),
      ...([[70, 140, -6, 'Bữa tối đầu mùa'], [380, 160, 3, 'Đêm tuyết đầu tiên'], [690, 130, -2, 'Cả nhà bên lò sưởi']] as const).flatMap(([x, y, rot, cap]) => [
        E('shape', { kind: 'rect', fill: '#FFFFFF', radius: 3, stroke: 'rgba(0,0,0,.08)', strokeW: 1, x, y, w: 264, h: 330, rot }),
        E('image', { src: PH, x: x + 16, y: y + 16, w: 232, h: 232, rot, radius: 2, borderW: 0 }),
        E('text', hand(cap, { size: 28, color: p.inkSoft, align: 'center', x: x + 10, y: y + 262, w: 244, h: 44, rot })),
      ]),
      E('sticker', { shape: 'snowflake', color: WN.snow, x: 40, y: 520, w: 90, h: 90, anim: 'spin' }),
      E('sticker', { shape: 'mitten', color: WN.berry, color2: WN.snow, x: 880, y: 500, w: 110, h: 110, rot: 14, anim: 'none' }),
    ] }; } },
  { key: 'seeYou', label: 'Hẹn mùa sau (kết)', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Hẹn mùa sau', bg: { type: 'preset', name: 'starryWinter' }, elements: [
      E('text', { text: 'Hẹn mùa sau', font: 'script', size: 110, weight: 400, color: WN.snow, align: 'center', lh: 1.1, x: 112, y: 120, w: 800, h: 140 }),
      E('text', hand('Tuyết sẽ tan, đèn sẽ cất vào hộp, nhưng chỗ ngồi cạnh lò sưởi vẫn luôn để dành cho bạn.', { size: 32, color: '#DDE5EE', align: 'center', lh: 1.4, x: 162, y: 280, w: 700, h: 100 })),
      E('button', { label: 'Gửi lời chúc', font: 'body', size: 20, weight: 600, bg: WN.berry, fg: '#FFFFFF', href: '#chat', x: 412, y: 410, w: 200, h: 56 }),
      E('sticker', { shape: 'star', color: WN.gold, x: 820, y: 60, w: 90, h: 90, anim: 'pulse' }),
      E('sticker', { shape: 'snowman', color: WN.berry, x: 90, y: 430, w: 130, h: 130, anim: 'bounce' }),
    ] }; } },
];
export default templates;
