// Love page templates (Theme.templates), listed after the shared ones. Every photo slot is 'art:photoPlaceholder'.
// Copy is neutral (works for dating or married couples): "chúng mình", the two names, never "anh/em".
import { newElement, type ElementKind, type ElementOverrides, type Template } from '../../core/templates';
import type { Palette } from '../types';
import { L } from './palette';

const PH = 'art:photoPlaceholder';
const el = (p: Palette) => (k: ElementKind, o: ElementOverrides) => newElement(k, p, o);
const hand = (text: string, o: ElementOverrides): ElementOverrides => ({ text, font: 'hand', weight: 400, italic: false, lh: 1.25, ...o });
export const RITUALS = ['Cà phê sáng thứ Bảy, ai dậy trước người đó pha', 'Đi bộ một vòng quanh khu phố sau bữa tối', 'Mỗi tháng thử một quán ăn chưa từng ghé',
  'Chủ nhật tưới cây, cho mèo ăn, rồi ngủ trưa', 'Trước khi ngủ, kể nhau nghe một chuyện vui trong ngày'];

const templates: Template[] = [
  { key: 'daysTogether', label: 'Đã bên nhau … ngày', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Chúng mình', bg: { type: 'preset', name: 'paper' }, elements: [
      E('text', hand('Đã bên nhau', { size: 44, color: p.inkSoft, x: 64, y: 110, w: 440, h: 56 })),
      E('text', { text: '{ngày:2023-02-14}', font: 'display', size: 150, weight: 800, color: L.terracotta, lh: 1, x: 56, y: 170, w: 470, h: 160 }),
      E('text', hand('ngày', { size: 44, color: p.inkSoft, x: 64, y: 334, w: 300, h: 56 })),
      E('text', hand('và vẫn đang đếm tiếp, mỗi sáng một số mới.', { size: 26, color: p.wood, x: 64, y: 420, w: 430, h: 70 })),
      E('image', { src: PH, x: 556, y: 52, w: 410, h: 270, rot: 2, radius: 6, borderW: 10, borderC: '#ffffff' }),
      E('image', { src: PH, x: 600, y: 344, w: 320, h: 240, rot: -3, radius: 6, borderW: 10, borderC: '#ffffff' }),
      E('sticker', { shape: 'washiTape', color: L.sage, x: 720, y: 24, w: 110, h: 60, anim: 'none' }),
      E('sticker', { shape: 'handArrow', color: L.warmGrey, x: 470, y: 250, w: 90, h: 70, rot: 160, anim: 'none' }),
    ] }; } },
  { key: 'twoVoices', label: 'Hai giọng kể', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Hai giọng kể', bg: { type: 'preset', name: 'grid' }, elements: [
      E('text', { text: 'Cùng một ngày, hai trí nhớ', font: 'serif', italic: true, size: 46, weight: 600, color: p.ink, x: 60, y: 44, w: 600, h: 120, lh: 1.15 }),
      E('image', { src: PH, x: 700, y: 30, w: 270, h: 180, rot: 3, radius: 6, borderW: 8, borderC: '#ffffff' }),
      E('text', hand('Tên 1 viết', { size: 36, color: L.terracotta, x: 60, y: 226, w: 420, h: 46 })),
      E('text', hand('Tên 2 viết', { size: 36, color: '#6F7D5C', x: 548, y: 226, w: 420, h: 46 })),
      E('shape', { kind: 'rect', fill: L.warmGrey, radius: 1, strokeW: 0, opacity: .5, x: 511, y: 232, w: 2, h: 360 }),
      E('text', { text: 'Kể lại ngày ấy theo trí nhớ của Tên 1.', font: 'body', size: 20, color: p.inkSoft, lh: 1.5, x: 60, y: 284, w: 420, h: 310 }),
      E('text', { text: 'Kể lại ngày ấy theo trí nhớ của Tên 2.', font: 'body', size: 20, color: p.inkSoft, lh: 1.5, x: 548, y: 284, w: 420, h: 310 }),
    ] }; } },
  { key: 'songCard', label: 'Bài hát của chúng mình', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Bài hát của chúng mình', bg: { type: 'preset', name: 'linen' }, elements: [
      E('text', hand('Bài hát của chúng mình', { size: 40, color: p.inkSoft, align: 'center', x: 212, y: 34, w: 600, h: 50 })),
      E('shape', { kind: 'rect', fill: '#FFFFFF', radius: 28, stroke: 'rgba(46,42,39,.08)', strokeW: 1, x: 212, y: 100, w: 600, h: 470 }),
      E('image', { src: 'art:songCover', x: 252, y: 140, w: 220, h: 220, radius: 18, borderW: 0 }),
      E('text', { text: 'Tên bài hát', font: 'display', size: 38, weight: 700, color: p.ink, lh: 1.1, x: 500, y: 170, w: 280, h: 96 }),
      E('text', hand('Nghệ sĩ', { size: 30, color: p.wood, x: 500, y: 272, w: 280, h: 40 })),
      E('shape', { kind: 'rect', fill: L.oat, radius: 3, strokeW: 0, x: 252, y: 398, w: 520, h: 6 }),
      E('shape', { kind: 'rect', fill: L.terracotta, radius: 3, strokeW: 0, x: 252, y: 398, w: 190, h: 6 }),
      E('text', { text: '1:24 / 3:58', font: 'mono', size: 16, color: p.inkSoft, align: 'right', x: 572, y: 412, w: 200, h: 24 }),
      E('button', { label: '▶ Nghe bài này', font: 'body', size: 20, weight: 600, bg: L.terracotta, fg: L.linen, href: '#', x: 382, y: 470, w: 260, h: 58 }),
      E('sticker', { shape: 'musicNote', color: L.sage, x: 860, y: 120, w: 80, h: 80, anim: 'float' }),
    ] }; } },
  { key: 'filmStrip', label: 'Dải phim', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Những chuyến đi', bg: { type: 'preset', name: 'film' }, elements: [
      E('text', hand('Những chuyến đi', { size: 52, color: p.ink, x: 60, y: 52, w: 600, h: 64 })),
      E('shape', { kind: 'rect', fill: '#1E1C1B', radius: 4, strokeW: 0, x: 24, y: 146, w: 976, h: 300 }),
      ...(['Biển, tháng Tư', 'Đồi chè buổi sớm', 'Phố cũ ngày mưa', 'Về nhà'] as const).flatMap((cap, i) => [
        E('image', { src: PH, x: 44 + i * 240, y: 170, w: 216, h: 252, radius: 4, borderW: 0 }),
        E('text', hand(cap, { size: 26, color: p.inkSoft, align: 'center', x: 44 + i * 240, y: 466, w: 216, h: 36 })),
      ]),
      E('sticker', { shape: 'movieTicket', color: L.terracotta, color2: L.linen, x: 840, y: 40, w: 130, h: 90, rot: 8, anim: 'none' }),
    ] }; } },
  { key: 'littleRituals', label: 'Thói quen nhỏ', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Thói quen nhỏ', bg: { type: 'preset', name: 'grid' }, elements: [
      E('text', hand('Thói quen nhỏ', { size: 58, color: p.ink, x: 64, y: 44, w: 600, h: 70 })),
      ...RITUALS.flatMap((t, i) => [
        E('text', hand('✓', { size: 34, color: L.terracotta, x: 70, y: 150 + i * 80, w: 40, h: 44 })),
        E('text', hand(t, { size: 30, color: p.inkSoft, x: 120, y: 154 + i * 80, w: 620, h: 44 })),
      ]),
      E('sticker', { shape: 'coffeeCup', color: L.terracotta, color2: L.oak, x: 800, y: 150, w: 140, h: 140, anim: 'none' }),
      E('sticker', { shape: 'smallPlant', color: '#6F7D5C', color2: L.terracotta, x: 810, y: 380, w: 130, h: 150, anim: 'wiggle' }),
    ] }; } },
  { key: 'letter', label: 'Lá thư', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Điều muốn nói', bg: { type: 'preset', name: 'kraft' }, elements: [
      E('shape', { kind: 'rect', fill: '#FBF8F2', radius: 4, stroke: 'rgba(46,42,39,.08)', strokeW: 1, x: 150, y: 40, w: 724, h: 560, rot: -1 }),
      E('sticker', { shape: 'washiTape', color: L.terracotta, x: 140, y: 20, w: 120, h: 60, rot: -20, anim: 'none' }),
      E('sticker', { shape: 'washiTape', color: L.sage, x: 770, y: 20, w: 120, h: 60, rot: 20, anim: 'none' }),
      E('text', hand('Điều muốn nói', { size: 54, color: p.ink, x: 200, y: 84, w: 620, h: 66, rot: -1 })),
      E('text', hand('Viết ở đây những điều thường ngày khó nói thành lời: một lời cảm ơn, một điều đã học được từ nhau, một mong muốn cho những năm tới.', { size: 28, color: p.inkSoft, lh: 1.55, x: 200, y: 170, w: 620, h: 300, rot: -1 })),
      E('text', hand('— Tên 1 & Tên 2', { size: 32, color: L.terracotta, align: 'right', x: 420, y: 500, w: 400, h: 44, rot: -1 })),
    ] }; } },
  { key: 'thanks', label: 'Cảm ơn (kết)', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Cảm ơn', bg: { type: 'preset', name: 'dusk' }, elements: [
      E('text', { text: 'Cảm ơn vì đã ở đây', font: 'serif', italic: true, size: 72, weight: 600, color: p.ink, align: 'center', lh: 1.1, x: 112, y: 120, w: 800, h: 100 }),
      E('text', hand('Góc nhà này lúc nào cũng có chỗ cho bạn ngồi.', { size: 32, color: p.inkSoft, align: 'center', x: 162, y: 240, w: 700, h: 46 })),
      E('button', { label: 'Gửi lời nhắn', font: 'body', size: 20, weight: 600, bg: L.ink, fg: L.linen, href: '#chat', x: 412, y: 330, w: 200, h: 56 }),
      E('image', { src: 'art:handsLine', x: 312, y: 420, w: 400, h: 190, radius: 12, borderW: 0, opacity: .9 }),
      E('sticker', { shape: 'paperPlane', color: L.linen, color2: 'rgba(0,0,0,.12)', x: 800, y: 60, w: 120, h: 100, rot: -8, anim: 'float' }),
    ] }; } },
];
export default templates;
