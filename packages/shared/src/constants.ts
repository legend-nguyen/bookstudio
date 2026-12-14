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
/** Renderer (legacy main.js): max pixel ratio, ACES filmic exposure; PCF soft shadows on. */
export const MAX_PIXEL_RATIO = 2, TONE_MAPPING_EXPOSURE = 1.05;
/** Adaptive quality: the pixel-ratio cap after a window whose mean frame time was `frameSec` (2 → 1.5 → 1 below ~45 fps; never under 1×, never back up).
 *  shortcut: a device capped at 30 fps (iOS Low Power) also ends at 1×; add a step-up probe if that matters. */
export const nextPixelRatioCap = (cap: number, dpr: number, frameSec: number) => frameSec > 1 / 45 && Math.min(dpr, cap) > 1 ? Math.max(1, Math.min(dpr, cap) - .5) : cap;
/** The website's own brand (nav logo, tab title). Fixed in code: doc.site.brand is ignored so no edit, import,
 *  template or theme switch can change it. */
export const SITE_BRAND = 'LLStudio';
/** Default doc.chat.placeholder (the visitor's empty letter box). */
export const CHAT_PLACEHOLDER = 'Viết lời nhắn…';
