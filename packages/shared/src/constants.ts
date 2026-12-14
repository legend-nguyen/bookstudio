// Book, camera and renderer constants. PX/PY are document coordinates: changing them breaks every saved doc.
/** Page canvas size in page units (document coordinates). */
export const PX = 1024, PY = 640;
/** Book geometry (world units): page width/height, curl segments, leaf gap, cover thickness, cover board size. */
export const PW = 1.6, PH = 1.0, SEG = 40, E = 0.0035, CT = 0.035, CW = PW + 0.05, CH = PH + 0.08;
/** Cover canvas height — keeps the board's aspect. */
export const COVER_H = Math.round(PX * CH / CW);
/** Camera (legacy main.js): fov, near, far; up = (0,0,−1) in every view. */
export const CAMERA_FOV = 35, CAMERA_NEAR = 0.05, CAMERA_FAR = 60;
export const CAMERA_UP = [0, 0, -1] as const;
/** Renderer (legacy main.js): ACES filmic exposure; PCF soft shadows on. */
export const TONE_MAPPING_EXPOSURE = 1.05;
/** Adaptive quality, stepped down by the render loop while frames are slow (< ~45 fps): `book` caps the screen pixel ratio
 *  (the book is drawn at it), `env` = resolution scale of the low-res pass for scenery/theme/toys (1 = single full-res pass). */
export const QUALITY_LEVELS = [
  { book: 2, env: 1, label: 'Nét nhất' }, { book: 2, env: .6, label: 'Cân bằng' }, { book: 1.5, env: .5, label: 'Mượt' }, { book: 1, env: .5, label: 'Mượt nhất' },
] as const;
/** The visitor's choice, kept per device in localStorage: 'auto' or a QUALITY_LEVELS index; anything else → 'auto'. */
export type Quality = 'auto' | number;
export const parseQuality = (s: string | null): Quality => s !== null && /^\d$/.test(s) && +s < QUALITY_LEVELS.length ? +s : 'auto';
/** The website's own brand (nav logo, tab title). Fixed in code: doc.site.brand is ignored so no edit, import,
 *  template or theme switch can change it. */
export const SITE_BRAND = 'LLStudio';
/** Default doc.chat.placeholder (the visitor's empty letter box). */
export const CHAT_PLACEHOLDER = 'Viết lời nhắn…';
