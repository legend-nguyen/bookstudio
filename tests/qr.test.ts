// Phase 16: every QR variant (PNG per theme × badge, the print card, the SVG) must decode back to exactly the share URL.
import jsQR from 'jsqr';
import { describe, expect, it } from 'vitest';
import { THEMES } from '../apps/web/src/themes';
import type { Theme } from '../apps/web/src/themes/types';
import { CARD, QUIET, badgeBox, contrast, drawCard, drawQr, monogram, qrColors, qrMatrix, qrSvg, slug, type Badge } from '../apps/web/src/ui/qr';
import type { Ctx2D } from '../apps/web/src/core/canvas';

const URL_ = 'https://xuongsach.example/s/AbCdEfGhIjKlMnOpQrStUv';
const themes = Object.values(THEMES).filter((t): t is Theme => !t.comingSoon);
const BADGES: Badge[] = ['none', 'monogram', 'book'];

/** A tiny software ctx: fillRect and roundRect+fill paint solid colour; everything else (text, strokes, arcs) is a no-op. */
function raster(w: number, h: number) {
  const px = new Uint8ClampedArray(w * h * 4).fill(255);
  let rr: number[] | null = null;
  const c: Record<string, unknown> = { fillStyle: '#000000' };
  const paint = (x: number, y: number, rw: number, rh: number) => {
    const v = parseInt(String(c.fillStyle).slice(1), 16), rgb = [(v >> 16) & 255, (v >> 8) & 255, v & 255];
    for (let j = Math.max(0, Math.round(y)); j < Math.min(h, Math.round(y + rh)); j++)
      for (let i = Math.max(0, Math.round(x)); i < Math.min(w, Math.round(x + rw)); i++) px.set(rgb, (j * w + i) * 4);
  };
  const ctx = new Proxy(c, {
    get: (t, k) => k in t ? t[k as string] : k === 'fillRect' ? paint : k === 'roundRect' ? (...a: number[]) => { rr = a; } : k === 'fill' ? () => rr && paint(rr[0]!, rr[1]!, rr[2]!, rr[3]!) : k === 'measureText' ? (s: string) => ({ width: s.length * 40 }) : () => undefined,
    set: (t, k, v) => { t[k as string] = v; return true; },
  }) as unknown as Ctx2D;
  return { ctx, px };
}
const decode = (px: Uint8ClampedArray, w: number, h: number) => jsQR(px, w, h, { inversionAttempts: 'dontInvert' })?.data;

describe('QR', () => {
  const m = qrMatrix(URL_);

  it.each(themes.flatMap(t => BADGES.map(b => [t.key, b, t] as const)))('%s / %s PNG decodes to the URL', (_k, badge, th) => {
    const col = qrColors(th.palette), { ctx, px } = raster(1024, 1024);
    expect(contrast(col.fg, col.bg)).toBeGreaterThanOrEqual(4.5);
    drawQr(ctx, m, 0, 0, 1024, col, badge, 'Chuyến phiêu lưu của Bông');
    expect(decode(px, 1024, 1024)).toBe(URL_);
  });

  it.each(BADGES)('print card with %s decodes', badge => {
    const th = themes[0]!, { ctx, px } = raster(CARD.w, CARD.h);
    drawCard(ctx, m, qrColors(th.palette), th.palette, badge, 'Chuyến phiêu lưu của Bông');
    expect(decode(px, CARD.w, CARD.h)).toBe(URL_);
  });

  it.each(BADGES)('SVG with %s decodes', badge => {
    const svg = qrSvg(m, qrColors(themes[0]!.palette), badge, 'Bông'), k = 8, n = m.length + 2 * QUIET, s = n * k;
    const { ctx, px } = raster(s, s);
    for (const [, x, y] of svg.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) ctx.fillRect(+x! * k, +y! * k, k, k);
    const r = /<rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)"/.exec(svg);
    if (badge !== 'none') { expect(r).not.toBeNull(); ctx.fillRect(+r![1]! * k, +r![1]! * k, +r![2]! * k, +r![2]! * k); }
    expect(decode(px, s, s)).toBe(URL_);
  });

  it('badge stays under 20 % of the code, odd and centred', () => {
    for (const text of [URL_, `${URL_}/${'x'.repeat(200)}`]) {
      const n = qrMatrix(text).length, b = badgeBox(n);
      expect(b.s % 2).toBe(1); expect(b.o * 2 + b.s).toBe(n);
      expect((b.s / n) ** 2).toBeLessThan(.2);
    }
  });

  it('falls back to black on white when the theme ink is too light or inverted', () => {
    expect(qrColors({ ink: '#999999', cream: '#ffffff' })).toEqual({ fg: '#000000', bg: '#ffffff' });
    expect(qrColors({ ink: '#ffffff', cream: '#000000' })).toEqual({ fg: '#000000', bg: '#ffffff' });
    expect(qrColors({ ink: '#3a2a1f', cream: '#fff6e5' })).toEqual({ fg: '#3a2a1f', bg: '#fff6e5' });
  });

  it('names and monograms', () => {
    expect(slug('Chuyến phiêu lưu của Đậu!')).toBe('chuyen-phieu-luu-cua-dau');
    expect(slug('   ')).toBe('sach');
    expect(monogram('chuyến phiêu lưu của bông')).toBe('CB');
    expect(monogram('Ếch')).toBe('Ế');
    expect(monogram('')).toBe('♥');
  });
});
