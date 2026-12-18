// Decorative page fonts are left out of index.html's render-blocking stylesheet: each is fetched once the open book uses
// it (an element's font, a voice cassette label, or the theme's mailbox fonts, which its arts draw with too).
// The engine already repaints every page on document.fonts 'loadingdone'.
import type { Doc, FontKey } from '@bs/shared';
import { FONTS } from '../core/render';
import type { Engine } from '../core/engine';

const LAZY: Partial<Record<FontKey, string>> = { script: 'Dancing+Script:wght@400;500;600;700', hand: 'Patrick+Hand', brush: 'Water+Brush' };
const added = new Set<string>();

/** Font keys a doc draws with ('hand' for any voice element: the cassette label). */
export function usedFonts(v: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(v)) v.forEach(x => usedFonts(x, out));
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) {
    if (k === 'font' && typeof x === 'string') out.add(x); else if (k === 'type' && x === 'voice') out.add('hand'); else usedFonts(x, out);
  }
  return out;
}

export function loadDocFonts(engine: Engine, doc: Doc = engine.doc) {
  if (added.size === Object.keys(LAZY).length) return;
  const used = usedFonts(doc), m = engine.theme.ui.mailbox;
  if (m) used.add(m.nameFont).add(m.bodyFont);
  for (const k of used) {
    const q = LAZY[k as FontKey]; if (!q || added.has(k)) continue;
    added.add(k);
    const th = engine.theme, art = k === m?.nameFont || k === m?.bodyFont;
    // canvas text alone may not start the download; toys draw their lettering once (Tết couplets), so they are redrawn
    const loaded = () => { if (art && engine.theme === th) engine.toys.build(engine.doc.toys, th); };
    document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: `https://fonts.googleapis.com/css2?family=${q}&display=swap`,
      onload: () => void document.fonts.load(`400 30px ${FONTS[k as FontKey]}`, 'Aă').then(loaded, () => undefined) }));
  }
}
