// The copy of a book that share-link viewers get (phase 9d). Pure: used by the API when publishing.
import type { Doc } from './types';
import { clamp, mapStrings } from './util';

/** Pages marked "Ẩn trang này khi chia sẻ" removed; '#page:' links to them fall back to '#next', index links become id links.
 *  The TOC needs nothing: it is drawn from the remaining pages. */
export function publishedDoc(doc: Doc): Doc {
  const pages = doc.pages, n = pages.length;
  if (!pages.some(p => p.shareHidden)) return doc;
  const link = (s: string) => {
    if (!s.startsWith('#page:')) return s;
    const k = s.slice(6), p = pages.find(x => x.id === k) ?? (/^\d+$/.test(k) && n ? pages[clamp(+k, 0, n - 1)] : undefined);
    return !p ? s : p.shareHidden ? '#next' : '#page:' + p.id;
  };
  return mapStrings({ ...doc, pages: pages.filter(p => !p.shareHidden) }, link) as Doc;
}
