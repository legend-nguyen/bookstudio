// Phase 17: link previews (Open Graph) of shared books. Chat apps' crawlers read only the first HTML, so GET /s/:token
// returns the built index.html with the meta filled in (Vercel routes /s/* and /og/* to this function). The preview JPEG is
// drawn by the owner's browser and kept in the bucket; GET /og/:token.jpg proxies it. Password, expired, disabled or
// unknown links get only the generic title and image: nothing about the book.
import type { Doc } from '@bs/shared';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { App } from './app';
import { notFound, owned, Params } from './books';
import { bookShares, books } from './db/schema';
import { httpError } from './errors';
import { AUDIO_CACHE } from './storage';

export const GENERIC = { title: 'Một cuốn sách được chia sẻ với bạn', description: 'Mở link để đọc cuốn sách tranh này trên Xưởng sách.' };
export const MAX_OG = 1 << 20; // the browser aims at ≤ 300 KB
const JPEG = 'image/jpeg', TOKEN = /^[\w-]{16,64}$/;
export const ogKey = (ownerId: string, bookId: string, v: number) => `shares/${ownerId}/${bookId}/og-${v}.jpg`;

const clip = (s: string, n: number) => { const c = [...s.replace(/\s+/g, ' ').trim()]; return c.length > n ? c.slice(0, n - 1).join('').trimEnd() + '…' : c.join(''); };
/** Title (≤ 70) and description (≤ 160): the hero subtitle, else the first text of the first page. */
export function docText(doc: Doc) {
  const first = doc.pages[0]?.elements.find(e => (e.type === 'text' || e.type === 'bubble') && e.text.trim());
  const sub = doc.site.sub.trim() || (first && 'text' in first ? first.text : '');
  return { title: clip(doc.cover.title || doc.site.title || 'Cuốn sách tranh', 70), description: clip(sub, 160) || GENERIC.description };
}

export interface Preview { title: string; description: string; image: string; url: string }
/** What a chat app shows for this share; `open` = enabled, published, no password, not expired. */
export const preview = (origin: string, token: string, open: { doc: Doc; ogVersion: number | null } | null): Preview => ({
  url: `${origin}/s/${token}`,
  ...(open ? { ...docText(open.doc), image: `${origin}/og/${token}.jpg?v=${open.ogVersion ?? 0}` } : { ...GENERIC, image: `${origin}/og-default.jpg` }),
});

const esc = (s: string) => s.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
/** The SPA shell with the preview meta: the template's <title> replaced, everything else (root div, scripts) untouched. */
export function injectMeta(html: string, p: Preview) {
  const m = (k: 'property' | 'name', key: string, v: string | number) => `<meta ${k}="${key}" content="${esc(String(v))}" />`;
  const tags = [`<title>${esc(p.title)}</title>`, m('name', 'description', p.description), m('name', 'robots', 'noindex'),
    m('property', 'og:type', 'website'), m('property', 'og:site_name', 'Xưởng sách'), m('property', 'og:title', p.title), m('property', 'og:description', p.description),
    m('property', 'og:url', p.url), m('property', 'og:image', p.image), m('property', 'og:image:width', 1200), m('property', 'og:image:height', 630),
    m('property', 'og:image:type', JPEG), m('name', 'twitter:card', 'summary_large_image')].join('\n');
  // a replacer function: `$'` / `$&` in user text must not expand into the template
  return html.replace(/<title>[\s\S]*?<\/title>\s*/, '').replace('</head>', () => `${tags}\n</head>`);
}

/** `site`: the built index.html and og-default.jpg (bundled next to the Vercel function); without them /s/:token is the static SPA. */
export function previewRoutes(app: App, state: (userId: string, id: string) => Promise<unknown>, site: { indexHtml?: string; ogDefault?: Uint8Array }) {
  const { db, config } = app, origin = config.APP_ORIGIN;
  const bucket = () => { if (!app.storage) throw httpError(503, 'storage_off', 'Máy chủ chưa được cấu hình kho lưu ảnh.'); return app.storage; };

  /** The rules of the /api/s gate, minus the owner bypass: enabled, published, no password, not expired, book not deleted. */
  const open = (token: string) => and(eq(bookShares.token, token), eq(bookShares.enabled, true), isNull(books.deletedAt), isNull(bookShares.passwordHash),
    sql`${bookShares.publishedDoc} is not null and coalesce(${bookShares.expiresAt} > now(), true)`);
  /** The share behind a public token, when it may show its book. */
  async function openShare(token: string) {
    if (!TOKEN.test(token)) return null;
    const [s] = await db.select({ doc: bookShares.publishedDoc, ogVersion: bookShares.ogVersion }).from(bookShares)
      .innerJoin(books, eq(books.id, bookShares.bookId)).where(open(token));
    return s?.doc ? { ...s, doc: s.doc } : null;
  }

  const { indexHtml } = site;
  if (indexHtml) app.get('/s/:token', { config: { rateLimit: { max: 120, timeWindow: '1 minute' } }, schema: { params: z.object({ token: z.string() }) } }, async (req, reply) => {
    // a database hiccup still serves the app (generic meta): people open these links, not only crawlers
    const s = await openShare(req.params.token).catch((e: unknown) => { req.log.error(e); return null; });
    return reply.type('text/html; charset=utf-8').header('Cache-Control', 'public, max-age=300, s-maxage=300').header('X-Robots-Tag', 'noindex')
      .send(injectMeta(indexHtml, preview(origin, req.params.token, s)));
  });

  app.get('/og/:file', { config: { rateLimit: { max: 60, timeWindow: '1 minute' } }, schema: { params: z.object({ file: z.string() }) } }, async (req, reply) => {
    // only og_key: the published doc (up to 2 MB of JSONB) stays in Postgres
    const token = /^(.+)\.jpg$/.exec(req.params.file)?.[1] ?? '';
    const [s] = TOKEN.test(token) ? await db.select({ ogKey: bookShares.ogKey }).from(bookShares).innerJoin(books, eq(books.id, bookShares.bookId)).where(open(token)) : [];
    const bytes = s?.ogKey && app.storage ? await app.storage.read(s.ogKey, MAX_OG).catch((e: unknown) => { req.log.error(e); return null; }) : null;
    if (bytes?.length) return reply.type(JPEG).header('Cache-Control', 'public, max-age=86400, s-maxage=86400').send(Buffer.from(bytes));
    reply.header('Cache-Control', 'public, max-age=300, s-maxage=300'); // a lock may come off later
    return site.ogDefault ? reply.type(JPEG).send(Buffer.from(site.ogDefault)) : reply.redirect('/og-default.jpg', 302);
  });

  /* ---------- owner: presigned PUT of the JPEG, then a check of what landed ---------- */
  const auth = { onRequest: app.requireUser };
  const share = async (userId: string, id: string) => {
    const [r] = await db.select({ bookId: books.id, ownerId: books.ownerId, ogKey: bookShares.ogKey, ogVersion: bookShares.ogVersion }).from(books)
      .innerJoin(bookShares, eq(bookShares.bookId, books.id)).where(owned(userId, id));
    if (!r) throw notFound();
    return { ...r, next: ogKey(r.ownerId, r.bookId, (r.ogVersion ?? 0) + 1) };
  };
  const Hash = z.string().regex(/^[0-9a-f]{64}$/);

  app.post('/api/books/:id/share/og-upload', { ...auth, config: { rateLimit: { max: 20, timeWindow: '1 minute' } }, schema: { params: Params, body: z.object({ bytes: z.number().int().min(100).max(MAX_OG) }) } }, async req => {
    const s = await share(req.user!.id, req.params.id);
    return { url: await bucket().presignPut(s.next, { type: JPEG, bytes: req.body.bytes }), headers: { 'Content-Type': JPEG, 'Cache-Control': AUDIO_CACHE } };
  });

  app.post('/api/books/:id/share/og-complete', { ...auth, schema: { params: Params, body: z.object({ hash: Hash }) } }, async req => {
    const s = await share(req.user!.id, req.params.id), b = bucket(), h = await b.head(s.next);
    const head = h && h.type === JPEG && h.bytes <= MAX_OG ? await b.read(s.next, 3) : null;
    if (!head || head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff) {
      if (h) await b.delete([s.next]);
      throw httpError(422, 'bad_upload', h ? 'Ảnh xem trước không phải JPEG hợp lệ.' : 'Máy chủ chưa nhận được ảnh, hãy thử lại.');
    }
    await db.update(bookShares).set({ ogKey: s.next, ogVersion: (s.ogVersion ?? 0) + 1, ogHash: req.body.hash }).where(eq(bookShares.bookId, s.bookId));
    if (s.ogKey && s.ogKey !== s.next) await b.delete([s.ogKey]).catch((e: unknown) => req.log.error(e)); // a leftover is swept by gc
    return state(req.user!.id, req.params.id);
  });
}

