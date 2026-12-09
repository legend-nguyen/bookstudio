"""Build the LLStudio logo masters (symbol, wordmark, lockups) as pure-path SVGs.

usage: python brand/tools/build_logo.py <Baloo2[wght].ttf> <out-dir>
"""
import math, sys
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

INK, RED, CREAM, YELLOW = '#2A1606', '#E2452C', '#FFF5E0', '#F6BD22'
R_OUT, R_IN = 8, 4            # "bo góc nhẹ": convex / concave corner radius on the 256 grid
VP = (472.4, 128)             # vanishing point of the turning page (top/bottom edges at exactly 15°)


def f(v):
    return f'{v:.2f}'.rstrip('0').rstrip('.')


def rounded(pts, r_out=R_OUT, r_in=R_IN):
    """Closed polygon -> path with circular fillets (convex r_out, concave r_in)."""
    n, area = len(pts), 0
    for i in range(n):
        (x1, y1), (x2, y2) = pts[i], pts[(i + 1) % n]
        area += x1 * y2 - x2 * y1
    orient = 1 if area > 0 else -1
    segs = []
    for i in range(n):
        p, a, b = pts[i], pts[i - 1], pts[(i + 1) % n]
        u = (a[0] - p[0], a[1] - p[1]); lu = math.hypot(*u); u = (u[0] / lu, u[1] / lu)
        v = (b[0] - p[0], b[1] - p[1]); lv = math.hypot(*v); v = (v[0] / lv, v[1] / lv)
        cross = (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])
        convex = cross * orient > 0
        r = r_out if convex else r_in
        half = math.acos(max(-1, min(1, u[0] * v[0] + u[1] * v[1]))) / 2
        t = min(r / math.tan(half), lu / 2, lv / 2)
        r = t * math.tan(half)
        p1, p2 = (p[0] + u[0] * t, p[1] + u[1] * t), (p[0] + v[0] * t, p[1] + v[1] * t)
        sweep = 1 if cross > 0 else 0
        segs.append((p1, p2, r, sweep))
    d = f'M{f(segs[0][1][0])} {f(segs[0][1][1])}'
    for p1, p2, r, sweep in segs[1:] + segs[:1]:
        d += f'L{f(p1[0])} {f(p1[1])}A{f(r)} {f(r)} 0 0 {sweep} {f(p2[0])} {f(p2[1])}'
    return d + 'Z'


def toward_vp(x0, y0, x):
    return y0 + (VP[1] - y0) * (x - x0) / (VP[0] - x0)


def symbol_paths(stem=40, foot=38, page_stem=24):
    """L1 upright; L2 = the same L seen in perspective as a page turning on its left (spine) edge."""
    l1 = [(48, 40), (48 + stem, 40), (48 + stem, 216 - foot), (128, 216 - foot), (128, 216), (48, 216)]
    sx, fx = 152, 208                      # spine edge, far edge of the page
    top = lambda x: 40 + (x - sx) * math.tan(math.radians(15))
    bot = lambda x: 216 - (x - sx) * math.tan(math.radians(15))
    ft = lambda x: toward_vp(sx, 216 - foot, x)
    l2 = [(sx, top(sx)), (sx + page_stem, top(sx + page_stem)), (sx + page_stem, ft(sx + page_stem)),
          (fx, ft(fx)), (fx, bot(fx)), (sx, bot(sx))]
    return rounded(l1), rounded(l2)


def svg(w, h, body, title='LLStudio logo'):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" role="img">'
            f'<title>{title}</title>\n{body}\n</svg>\n')


def wordmark(font_path, text='LLStudio', cap=104, tracking=-10):
    """Outline `text` from Baloo 2 ExtraBold; returns (path d, width) with baseline at y=0, cap height = cap."""
    font = instantiateVariableFont(TTFont(font_path), {'wght': 800})
    gs, cmap, hmtx = font.getGlyphSet(), font.getBestCmap(), font['hmtx']
    s = cap / font['OS/2'].sCapHeight
    pen, x = SVGPathPen(gs), 0.0
    for ch in text:
        g = cmap[ord(ch)]
        gs[g].draw(TransformPen(pen, (s, 0, 0, -s, x, 0)))
        x += hmtx[g][0] * s + tracking
    bp = BoundsPen(gs); x2 = 0.0
    for ch in text:
        g = cmap[ord(ch)]; gs[g].draw(TransformPen(bp, (s, 0, 0, -s, x2, 0))); x2 += hmtx[g][0] * s + tracking
    xmin, _, xmax, _ = bp.bounds
    return pen.getCommands(), xmin, xmax


def main(font_path, out):
    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    l1, l2 = symbol_paths()
    s1, s2 = symbol_paths(stem=46, foot=44, page_stem=32)       # small-size cut: heavier strokes for 16–32 px
    wm, wx0, wx1 = wordmark(font_path)
    ww = wx1 - wx0

    def sym(c1, c2, a=l1, b=l2):
        return f'<path fill="{c1}" d="{a}"/>\n<path fill="{c2}" d="{b}"/>'

    def lockups(tag, c1, c2, cw):
        # horizontal: symbol 256, wordmark cap height 104 centred on the symbol's optical middle
        gap, x0 = 24, 256 + 24
        W = math.ceil(x0 + ww + 40)
        (out / f'llstudio-horizontal-{tag}.svg').write_text(svg(W, 256,
            sym(c1, c2) + f'\n<path fill="{cw}" transform="translate({f(x0 - wx0)} 180)" d="{wm}"/>'))
        # stacked: symbol on top, wordmark (cap 64) centred below so the symbol stays dominant
        k = 64 / 104; W = math.ceil(max(256, ww * k + 64)); sx = (W - 256) / 2
        (out / f'llstudio-stacked-{tag}.svg').write_text(svg(W, 344,
            f'<g transform="translate({f(sx)} 0)">{sym(c1, c2)}</g>'
            f'\n<path fill="{cw}" transform="translate({f((W - ww * k) / 2 - wx0 * k)} 316) scale({f(k)})" d="{wm}"/>'))

    (out / 'llstudio-symbol.svg').write_text(svg(256, 256, sym(INK, RED)))
    (out / 'llstudio-symbol-dark.svg').write_text(svg(256, 256, sym(CREAM, YELLOW)))
    (out / 'llstudio-symbol-small.svg').write_text(svg(256, 256, sym(INK, RED, s1, s2)))
    (out / 'llstudio-symbol-small-dark.svg').write_text(svg(256, 256, sym(CREAM, YELLOW, s1, s2)))
    W = math.ceil(ww + 48)
    (out / 'llstudio-wordmark.svg').write_text(svg(W, 160, f'<path fill="{INK}" transform="translate({f(24 - wx0)} 132)" d="{wm}"/>'))
    lockups('color', INK, RED, INK)
    lockups('dark', CREAM, YELLOW, CREAM)
    print('wrote', *sorted(p.name for p in out.glob('*.svg')))


if __name__ == '__main__':
    main(*sys.argv[1:3])
