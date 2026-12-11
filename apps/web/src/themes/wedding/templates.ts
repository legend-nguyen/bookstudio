// Wedding page templates (Theme.templates), listed after the shared ones. Every photo slot is 'art:photoPlaceholder'.
import { PX, PY } from '@bs/shared';
import { newElement, type ElementKind, type ElementOverrides, type Template } from '../../core/templates';
import type { Palette } from '../types';
import { W } from './palette';

const PH = 'art:photoPlaceholder';
const el = (p: Palette) => (k: ElementKind, o: ElementOverrides) => newElement(k, p, o);
const script = (text: string, o: ElementOverrides): ElementOverrides => ({ text, font: 'script', weight: 600, italic: false, lh: 1.1, ...o });

const templates: Template[] = [
  { key: 'fullPhoto', label: 'Ảnh toàn trang', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Khoảnh khắc', bg: { type: 'color', color: W.ivory }, elements: [
      E('image', { src: PH, x: 22, y: 22, w: PX - 44, h: PY - 44, radius: 14, borderW: 0 }),
      E('shape', { kind: 'rect', fill: 'rgba(58,46,51,.38)', radius: 0, strokeW: 0, x: 22, y: 452, w: PX - 44, h: 166 }),
      E('text', script('Khoảnh khắc', { size: 76, color: '#ffffff', x: 64, y: 464, w: 700, h: 92 })),
      E('text', { text: 'Một dòng ngắn kể lại khoảnh khắc này.', font: 'serif', italic: true, size: 24, color: '#ffffff', opacity: .9, x: 68, y: 556, w: 760, h: 34 }),
    ] }; } },
  { key: 'polaroids', label: 'Ảnh polaroid', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Album ảnh', bg: { type: 'preset', name: 'paper' }, elements: [
      E('text', script('Album ảnh', { size: 64, color: p.ink, x: 60, y: 30, w: 600, h: 80 })),
      ...(['Lần đầu gặp', 'Chuyến đi đầu tiên', 'Ngày ra mắt', 'Buổi chụp ảnh cưới'] as const).flatMap((cap, i) => {
        const x = 52 + i * 236, y = 150 + (i % 2) * 34, r = [-4, 3, -2, 4][i]!;
        return [
          E('shape', { kind: 'rect', fill: '#ffffff', radius: 4, stroke: 'rgba(0,0,0,.08)', strokeW: 1, x, y, w: 212, h: 290, rot: r }),
          E('image', { src: PH, x: x + 14, y: y + 14, w: 184, h: 200, radius: 2, borderW: 0, rot: r }),
          E('text', script(cap, { size: 26, color: p.inkSoft, align: 'center', x: x + 6, y: y + 226, w: 200, h: 40, rot: r })),
        ];
      }),
      E('sticker', { shape: 'babysBreath', color: '#ffffff', x: 880, y: 470, w: 110, h: 140, anim: 'wiggle' }),
      E('sticker', { shape: 'heart', color: W.rose, color2: '#ffffff', x: 900, y: 34, w: 70, h: 70, anim: 'pulse' }),
    ] }; } },
  { key: 'timeline', label: 'Dòng thời gian', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Chuyện của chúng mình', bg: { type: 'preset', name: 'paper' }, elements: [
      E('text', script('Chuyện của chúng mình', { size: 58, color: p.ink, x: 56, y: 30, w: 620, h: 76 })),
      E('shape', { kind: 'rect', fill: W.champagne, radius: 2, strokeW: 0, x: 186, y: 140, w: 3, h: 450 }),
      ...([['2019', 'Lần đầu gặp nhau', 'Một chiều mưa ở thư viện, chung một chiếc ô.'], ['2021', 'Chuyến đi đầu tiên', 'Đà Lạt se lạnh, lạc đường mà vẫn cười.'],
        ['2025', 'Lời cầu hôn', 'Bên bờ hồ, một chiếc nhẫn và một câu hỏi.'], ['2026', 'Về chung một nhà', 'Ngày 20 tháng 12, cả hai cùng nói “Đồng ý”.']] as const).flatMap(([yr, t, d], i) => {
        const y = 150 + i * 112;
        return [
          E('shape', { kind: 'circle', fill: W.ivory, radius: 0, stroke: W.rose, strokeW: 4, x: 177, y: y + 8, w: 21, h: 21 }),
          E('text', { text: yr, font: 'serif', size: 30, weight: 700, color: p.wood, align: 'right', x: 40, y: y, w: 120, h: 38 }),
          E('text', { text: t, font: 'serif', size: 28, weight: 700, color: p.ink, x: 218, y: y, w: 380, h: 38 }),
          E('text', { text: d, font: 'body', size: 18, color: p.inkSoft, x: 220, y: y + 40, w: 380, h: 50, lh: 1.35 }),
        ];
      }),
      E('image', { src: PH, x: 640, y: 120, w: 330, h: 440, rot: 2, radius: 6, borderW: 12, borderC: '#ffffff' }),
    ] }; } },
  { key: 'saveTheDate', label: 'Save the date', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Save the date', bg: { type: 'preset', name: 'goldFrame' }, elements: [
      E('sticker', { shape: 'rings', color: W.champagne, color2: '#D8B46A', x: 462, y: 70, w: 100, h: 100, anim: 'pulse' }),
      E('text', { text: 'SAVE THE DATE', font: 'serif', size: 22, weight: 600, color: p.wood, align: 'center', x: 212, y: 180, w: 600, h: 30 }),
      E('text', script('Minh & Thư', { size: 116, color: p.ink, align: 'center', x: 112, y: 214, w: 800, h: 140 })),
      E('text', { text: '20 · 12 · 2026', font: 'display', size: 54, weight: 700, color: p.wood, align: 'center', x: 212, y: 370, w: 600, h: 66 }),
      E('text', { text: 'Vườn Ngọc Lan · 17 giờ 30', font: 'serif', italic: true, size: 26, color: p.inkSoft, align: 'center', x: 212, y: 446, w: 600, h: 36 }),
      E('sticker', { shape: 'laurel', color: W.sage, color2: W.rose, x: 452, y: 494, w: 120, h: 90 }),
      E('sticker', { shape: 'rose', color: W.blush, x: 70, y: 470, w: 110, h: 110, rot: -12 }),
      E('sticker', { shape: 'rose', color: W.rose, x: 846, y: 70, w: 100, h: 100, rot: 14 }),
    ] }; } },
  { key: 'wishes', label: 'Lời chúc', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Lời chúc', bg: { type: 'preset', name: 'blush' }, elements: [
      E('text', script('Lời chúc từ mọi người', { size: 60, color: p.ink, x: 60, y: 34, w: 760, h: 80 })),
      E('bubble', { text: 'Chúc hai bạn luôn nắm tay nhau như hôm nay! — Lan', font: 'serif', weight: 400, size: 24, bg: '#ffffff', fg: p.ink, x: 70, y: 150, w: 520, h: 96 }),
      E('bubble', { text: 'Đẹp đôi quá, nhớ mời mình ăn kẹo nhé! — Huy', font: 'serif', weight: 400, size: 24, bg: '#FBF1E1', fg: p.ink, tail: 'right', x: 420, y: 288, w: 520, h: 96 }),
      E('bubble', { text: 'Trăm năm hạnh phúc, sớm có tin vui! — Cô Hạnh', font: 'serif', weight: 400, size: 24, bg: '#ffffff', fg: p.ink, x: 100, y: 426, w: 540, h: 96 }),
      E('sticker', { shape: 'envelope', color: '#FBF1EA', color2: W.rose, x: 820, y: 450, w: 130, h: 110, rot: 8, anim: 'float' }),
      E('sticker', { shape: 'heart', color: W.rose, color2: '#ffffff', x: 880, y: 60, w: 70, h: 70, anim: 'pulse' }),
    ] }; } },
  { key: 'thanks', label: 'Cảm ơn (kết)', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Cảm ơn', bg: { type: 'preset', name: 'petals' }, elements: [
      E('text', script('Cảm ơn', { size: 150, color: W.rose, align: 'center', x: 162, y: 90, w: 700, h: 180 })),
      E('text', { text: 'vì đã là một phần trong câu chuyện của chúng mình', font: 'serif', italic: true, size: 30, color: p.ink, align: 'center', x: 112, y: 290, w: 800, h: 44 }),
      E('button', { label: 'Gửi lời chúc ♥', font: 'serif', size: 22, weight: 600, bg: W.champagne, fg: W.ink, href: '#chat', x: 402, y: 380, w: 220, h: 58 }),
      E('sticker', { shape: 'dove', color: '#ffffff', color2: W.champagne, x: 140, y: 440, w: 120, h: 110, anim: 'float' }),
      E('sticker', { shape: 'dove', color: '#ffffff', color2: W.champagne, x: 770, y: 440, w: 120, h: 110, anim: 'float', rot: 0 }),
      E('sticker', { shape: 'sparkle', color: W.champagne, color2: '#ffffff', x: 470, y: 480, w: 84, h: 84, anim: 'pulse' }),
    ] }; } },
];
export default templates;
