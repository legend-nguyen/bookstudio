// The copy of a book that share-link viewers get (phase 9d). Pure: used by the API when publishing.
import type { Doc, Element } from './types';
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

/** Likes of a shared book as GET /api/s/:token returns them; the owner only sees the count. */
export interface LikeState { count: number; liked: boolean; canToggle: boolean; reason: null | 'owner' | 'liked-with-account' }

const surfaces = (doc: Doc) => [doc.cover, ...doc.pages];
const ref = (e: Element) => (e.type === 'bubble' || e.type === 'voice' ? e.msgRef : undefined);

/** Ids of the letters the doc shows (bubble / voice msgRef). */
export const letterRefs = (doc: Doc) => new Set(surfaces(doc).flatMap(s => s.elements.map(ref).filter(r => r !== undefined)));

/** The doc without the bubbles of these letters, or null when it shows none of them. */
export function withoutLetters(doc: Doc, ids: ReadonlySet<string>): Doc | null {
  const drop = (e: Element) => { const r = ref(e); return r !== undefined && ids.has(r); };
  if (!surfaces(doc).some(s => s.elements.some(drop))) return null;
  const keep = <S extends { elements: Element[] }>(s: S): S => ({ ...s, elements: s.elements.filter(e => !drop(e)) });
  return { ...doc, cover: keep(doc.cover), pages: doc.pages.map(keep) };
}
