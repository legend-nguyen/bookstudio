// Tết page templates (Theme.templates), listed after the shared ones. Every photo slot is 'art:photoPlaceholder'.
// Copy is original, Quốc ngữ only; names are generic family roles, never real people.
import { newElement, type ElementKind, type ElementOverrides, type Template } from '../../core/templates';
import type { Palette } from '../types';
import { TT } from './palette';

const PH = 'art:photoPlaceholder';
const el = (p: Palette) => (k: ElementKind, o: ElementOverrides) => newElement(k, p, o);
const hand = (text: string, o: ElementOverrides): ElementOverrides => ({ text, font: 'hand', weight: 400, italic: false, lh: 1.25, ...o });
const brush = (text: string, o: ElementOverrides): ElementOverrides => ({ text, font: 'brush', weight: 400, italic: false, lh: 1.15, ...o });
const MONTHS = ['Tháng Giêng', 'Tháng Hai', 'Tháng Ba', 'Tháng Tư', 'Tháng Năm', 'Tháng Sáu', 'Tháng Bảy', 'Tháng Tám', 'Tháng Chín', 'Tháng Mười', 'Tháng Một', 'Tháng Chạp'];
export const GOALS = ['Về quê ăn Tết cùng ông bà', 'Mỗi tuần một bữa cơm đủ cả nhà', 'Học một món bánh truyền thống', 'Đọc mười hai cuốn sách', 'Tiết kiệm cho một chuyến đi xa', 'Gọi điện hỏi thăm họ hàng nhiều hơn'];
export const WISHES: [string, string][] = [['Chúc cả nhà năm mới an khang thịnh vượng, vạn sự như ý!', '— Bà nội'], ['Chúc bố mẹ thật nhiều sức khỏe, cười nhiều hơn năm cũ.', '— Con gái'],
  ['Năm mới học giỏi, ngoan ngoãn và luôn vui nhé các cháu!', '— Cô Út'], ['Chúc nhà mình Tết nào cũng đông đủ như Tết này.', '— Anh cả']];

const templates: Template[] = [
  { key: 'tetCard', label: 'Thiệp chúc Tết', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Thiệp chúc Tết', bg: { type: 'preset', name: 'redGold' }, elements: [
      E('shape', { kind: 'rect', fill: TT.cream, radius: 18, stroke: TT.gold, strokeW: 4, x: 172, y: 70, w: 680, h: 500 }),
      E('sticker', { shape: 'maiFlower', color: TT.mai, color2: TT.maiDeep, x: 180, y: 78, w: 100, h: 100, rot: -12, anim: 'none' }),
      E('sticker', { shape: 'daoFlower', color: TT.dao, color2: TT.daoDeep, x: 744, y: 78, w: 100, h: 100, rot: 16, anim: 'none' }),
      E('text', brush('Chúc mừng năm mới', { size: 84, color: TT.red, align: 'center', x: 212, y: 120, w: 600, h: 110 })),
      E('text', hand('Chúc nhà mình một năm an khang, thịnh vượng: ra ngõ gặp may, về nhà gặp tiếng cười.', { size: 32, color: p.inkSoft, align: 'center', lh: 1.45, x: 242, y: 250, w: 540, h: 140 })),
      E('sticker', { shape: 'wordPhuc', color: TT.red, color2: TT.gold, x: 452, y: 410, w: 120, h: 120, anim: 'pulse' }),
      E('text', hand('— Từ cả nhà', { size: 30, color: TT.red, align: 'right', x: 560, y: 506, w: 270, h: 40 })),
    ] }; } },
  { key: 'newYearWishes', label: 'Lời chúc năm mới (bong bóng)', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Lời chúc từ mọi người', bg: { type: 'preset', name: 'redPaper' }, elements: [
      E('text', brush('Lời chúc từ mọi người', { size: 64, color: TT.cream, x: 64, y: 34, w: 700, h: 84 })),
      ...WISHES.flatMap(([t, who], i) => { const right = i % 2 === 1, x = right ? 430 : 70, y = 140 + i * 118; return [
        E('bubble', { text: `${t} ${who}`, font: 'hand', size: 25, weight: 400, bg: right ? TT.cream : '#FFE9A8', fg: TT.ink, tail: right ? 'right' : 'left', x, y, w: 520, h: 96 }),
      ]; }),
      E('sticker', { shape: 'lixi', color: TT.red, color2: TT.gold, x: 860, y: 30, w: 110, h: 110, rot: 10, anim: 'wiggle' }),
    ] }; } },
  { key: 'familyPhoto', label: 'Ảnh gia đình (ảnh lớn + chú thích)', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Ảnh gia đình', bg: { type: 'preset', name: 'silk' }, elements: [
      E('image', { src: PH, x: 92, y: 48, w: 840, h: 440, rot: 0, radius: 10, borderW: 12, borderC: TT.cream }),
      E('shape', { kind: 'rect', fill: TT.red, radius: 10, stroke: TT.gold, strokeW: 3, x: 262, y: 500, w: 500, h: 92 }),
      E('text', brush('Cả nhà mình, Tết này', { size: 46, color: TT.cream, align: 'center', x: 272, y: 512, w: 480, h: 66 })),
      E('sticker', { shape: 'lantern', x: 20, y: 20, w: 100, h: 130, anim: 'none' }),
      E('sticker', { shape: 'lantern', x: 904, y: 20, w: 100, h: 130, anim: 'none' }),
    ] }; } },
  { key: 'newYearGoals', label: 'Mục tiêu năm mới (danh sách)', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Điều ước năm mới', bg: { type: 'preset', name: 'paper' }, elements: [
      E('text', brush('Điều ước năm mới', { size: 66, color: TT.red, x: 64, y: 34, w: 640, h: 84 })),
      E('text', hand('mỗi người một điều, cùng nhau làm cho bằng được', { size: 28, color: p.inkSoft, x: 68, y: 112, w: 640, h: 40 })),
      ...GOALS.flatMap((t, i) => [
        E('shape', { kind: 'rect', fill: '#FFFFFF', radius: 6, stroke: TT.red, strokeW: 3, x: 72, y: 178 + i * 70, w: 34, h: 34 }),
        E('text', hand(i < 1 ? '✓' : '', { size: 40, color: TT.leaf, x: 74, y: 166 + i * 70, w: 40, h: 50 })),
        E('text', hand(t, { size: 30, color: p.ink, x: 126, y: 174 + i * 70, w: 600, h: 44 })),
      ]),
      E('sticker', { shape: 'kumquat', color: '#F28C1B', color2: TT.leaf, x: 790, y: 150, w: 140, h: 140, rot: 6, anim: 'none' }),
      E('sticker', { shape: 'paperFirecracker', color: TT.red, color2: TT.gold, x: 810, y: 330, w: 120, h: 220, anim: 'wiggle' }),
    ] }; } },
  { key: 'yearInReview', label: 'Một năm nhìn lại (12 tháng)', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Một năm nhìn lại', bg: { type: 'preset', name: 'courtyard' }, elements: [
      E('shape', { kind: 'rect', fill: TT.red, radius: 10, stroke: TT.gold, strokeW: 3, x: 50, y: 24, w: 560, h: 84 }),
      E('text', brush('Một năm nhìn lại', { size: 54, color: TT.cream, x: 70, y: 32, w: 540, h: 70 })),
      E('sticker', { shape: 'wordAn', color: TT.red, color2: TT.gold, x: 892, y: 20, w: 96, h: 96, anim: 'pulse' }),
      ...MONTHS.flatMap((m, i) => { const x = 40 + (i % 6) * 160, y = 132 + Math.floor(i / 6) * 250; return [
        E('image', { src: PH, x, y, w: 144, h: 172, rot: (i % 3 - 1) * 2, radius: 4, borderW: 6, borderC: TT.cream }),
        E('shape', { kind: 'rect', fill: TT.cream, radius: 8, strokeW: 0, x: x + 8, y: y + 180, w: 128, h: 38 }),
        E('text', hand(m, { size: 24, color: TT.red, align: 'center', x, y: y + 184, w: 144, h: 34 })),
      ]; }),
    ] }; } },
  { key: 'tetMoments', label: 'Ba khoảnh khắc ngày Tết', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Chuẩn bị đón Tết', bg: { type: 'preset', name: 'paper' }, elements: [
      E('text', brush('Những ngày giáp Tết', { size: 60, color: TT.red, align: 'center', x: 212, y: 30, w: 600, h: 80 })),
      ...([[70, 140, -5, 'Gói bánh chưng'], [380, 160, 3, 'Dọn nhà đón Tết'], [690, 130, -2, 'Đi chợ hoa']] as const).flatMap(([x, y, rot, cap]) => [
        E('shape', { kind: 'rect', fill: '#FFFFFF', radius: 3, stroke: 'rgba(0,0,0,.08)', strokeW: 1, x, y, w: 264, h: 330, rot }),
        E('image', { src: PH, x: x + 16, y: y + 16, w: 232, h: 232, rot, radius: 2, borderW: 0 }),
        E('text', hand(cap, { size: 28, color: p.inkSoft, align: 'center', x: x + 10, y: y + 262, w: 244, h: 44, rot })),
      ]),
      E('sticker', { shape: 'banhChung', color: '#4A7A30', color2: '#CDB57A', x: 40, y: 510, w: 90, h: 90, rot: -8, anim: 'none' }),
      E('sticker', { shape: 'maiFlower', color: TT.mai, color2: TT.maiDeep, x: 900, y: 500, w: 90, h: 90, anim: 'spin' }),
    ] }; } },
  { key: 'seeYouTet', label: 'Hẹn Tết sau (kết)', make: ({ palette: p }) => { const E = el(p); return {
    title: 'Hẹn Tết sau', bg: { type: 'preset', name: 'springSky' }, elements: [
      E('text', brush('Hẹn Tết sau', { size: 110, color: TT.red, align: 'center', lh: 1.1, x: 112, y: 120, w: 800, h: 140 })),
      E('text', hand('Hoa rồi sẽ rụng, câu đối sẽ cất đi, nhưng mâm cơm ngày Tết vẫn luôn chừa một chỗ cho bạn.', { size: 32, color: p.ink, align: 'center', lh: 1.4, x: 162, y: 280, w: 700, h: 100 })),
      E('button', { label: 'Gửi lời chúc Tết', font: 'body', size: 20, weight: 600, bg: TT.red, fg: '#FFFFFF', href: '#chat', x: 402, y: 410, w: 220, h: 56 }),
      E('sticker', { shape: 'wordLoc', color: TT.red, color2: TT.gold, x: 820, y: 440, w: 110, h: 110, anim: 'pulse' }),
      E('sticker', { shape: 'lantern', x: 90, y: 400, w: 110, h: 150, anim: 'none' }),
    ] }; } },
];
export default templates;
