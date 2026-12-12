// zod mirror of types.ts. Defaults = the fallbacks legacy applies when reading (render.js `||`/`??`, main.js, book.js),
// so older/hand-made docs parse to the same picture legacy would paint; complete docs round-trip unchanged.
import { z } from 'zod';
import type { Doc, TrackRef } from './types';
import { isTrackRef } from './music';

const num = z.number(), str = z.string();
const font = z.enum(['display', 'body', 'serif', 'mono', 'fun', 'script', 'hand']);
const base = {
  id: str, x: num, y: num, w: num, h: num,
  rot: num.default(0), opacity: num.default(1),
  anim: z.enum(['none', 'float', 'wiggle', 'spin', 'pulse', 'bounce']).default('none'),
  locked: z.boolean().optional(), hidden: z.boolean().optional(), href: str.optional(),
};
const text = { font: font.default('body'), size: num, weight: num.default(400) };

export const ElementSchema = z.discriminatedUnion('type', [
  z.object({ ...base, ...text, type: z.literal('text'), text: str, color: str, align: z.enum(['left', 'center', 'right']).default('left'), italic: z.boolean().default(false), lh: num.default(1.15) }),
  z.object({ ...base, ...text, type: z.literal('button'), label: str, bg: str, fg: str, radius: num.default(999), borderW: num.default(0), href: str.default(''), borderC: str.optional(), italic: z.boolean().optional() }),
  z.object({ ...base, type: z.literal('image'), src: str.default(''), fit: z.enum(['cover', 'contain']).default('cover'), radius: num.default(0), borderW: num.default(0), borderC: str.default('#ffffff'), posX: num.optional(), posY: num.optional() }),
  z.object({ ...base, type: z.literal('sticker'), shape: str, color: str, color2: str.optional() }),
  z.object({ ...base, ...text, type: z.literal('bubble'), text: str, bg: str, fg: str, tail: z.enum(['left', 'right', 'none']).default('left'), italic: z.boolean().optional(), lh: num.optional(), msgRef: str.optional() }),
  z.object({ ...base, type: z.literal('shape'), kind: z.enum(['rect', 'circle', 'blob']).default('rect'), fill: str.default('transparent'), radius: num.default(0), stroke: str.default('#000'), strokeW: num.default(0) }),
  z.object({ ...base, type: z.literal('toc'), font: font.default('display'), size: num, color: str, accent: str }),
]);

export const BackgroundSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('preset'), name: str }),
  z.object({ type: z.literal('color'), color: str }),
  z.object({ type: z.literal('gradient'), from: str, to: str, angle: num.default(90) }),
  z.object({ type: z.literal('image'), src: str.default(''), dim: num.default(0), posX: num.optional(), posY: num.optional() }),
]);

const surface = { id: str, title: str.default(''), bg: BackgroundSchema.default({ type: 'color', color: '#FFF5E0' }), elements: z.array(ElementSchema) };
export const TrackRefSchema = z.custom<TrackRef>(isTrackRef, { message: 'Mã bài nhạc không hợp lệ' });
export const PageSchema = z.object({ ...surface, inToc: z.boolean().default(false), shareHidden: z.boolean().optional(), music: z.union([TrackRefSchema, z.literal('silence')]).optional() });
// volumes are clamped where they are used: an out-of-range number must not make a whole doc unreadable
export const MusicSchema = z.object({
  enabled: z.boolean().default(true), playlist: z.array(TrackRefSchema).default([]), mode: z.enum(['one', 'loop', 'shuffle']).default('loop'),
  volume: num.default(.5), startOnOpen: z.boolean().default(true),
  pageTurn: z.object({ enabled: z.boolean().default(true), style: z.enum(['thin', 'thick']).default('thin'), volume: num.default(.6) }).default({ enabled: true, style: 'thin', volume: .6 }),
});
export const CoverSchema = z.object(surface);

export const ToySchema = z.object({
  id: str, type: str, x: num, z: num, y: num.default(0), ry: num.default(0), s: num.default(1),
  props: z.record(str, z.union([str, num])).default({}),
});

export const DocSchema = z.object({
  version: num.default(1),
  theme: str.default('playroom'),
  site: z.object({ brand: str, title: str, accent: str, sub: str, cta: str, ctaHref: str }),
  book: z.object({ cloth: str.default('#2569c2'), spine: str.default('#E2452C') }).default({ cloth: '#2569c2', spine: '#E2452C' }),
  scene: z.object({ sunAzimuth: num.default(240), sunElevation: num.default(44), sunIntensity: num.default(1), motes: z.boolean().default(true) }),
  chat: z.object({
    enabled: z.boolean(), icon: z.enum(['bubble', 'smile', 'pinwheel', 'heart', 'wave', 'image']), iconImage: str.default(''), color: str,
    title: str, greeting: str, replies: z.array(str).default([]), autoReply: str, side: z.enum(['left', 'right']).default('right'), placeholder: str.optional(),
  }),
  cover: CoverSchema,
  pages: z.array(PageSchema),
  toys: z.array(ToySchema).default([]),
  music: MusicSchema.optional(),
  assets: z.record(str, str).default({}),
});

// compile-time: schema output and hand-written types must stay identical
const toDoc = (d: z.output<typeof DocSchema>): Doc => d, fromDoc = (d: Doc): z.output<typeof DocSchema> => d;
void toDoc; void fromDoc;

/** Validates untrusted JSON (IndexedDB, imported file) and fills legacy fallbacks. Throws ZodError. */
export const parseDoc = (json: unknown): Doc => DocSchema.parse(json);
