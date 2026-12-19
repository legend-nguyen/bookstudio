// Phase 17: Open Graph meta in the SPA shell for /s/:token, the preview JPEG upload, /og/:token.jpg, cleanup.
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { buildApp } from '../src/app';
import { gcAssets } from '../src/assets';
import { docText, GENERIC, injectMeta, MAX_OG } from '../src/sharePreview';
import { config, ORIGIN, signIn, truncate, type TestApp } from './helpers';
import { memoryStorage } from './memStorage';

const SHELL = readFileSync(new URL('../../web/index.html', import.meta.url), 'utf8');
const DEFAULT = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xdb, ...new Array(500).fill(7)]);
const TITLE = 'Bống & "Bang" <script>alert(1)</script>';
const H = 'a'.repeat(64);
type Doc = { cover: { title: string }; site: { sub: string } };
const defaultDoc = () => JSON.parse(readFileSync(new URL('../../../fixtures/playroom-default.json', import.meta.url), 'utf8')) as Doc;

let app: TestApp, mem: ReturnType<typeof memoryStorage>;
beforeAll(async () => { mem = memoryStorage(); app = await buildApp(config, { storage: mem.storage, site: { indexHtml: SHELL, ogDefault: DEFAULT } }); });
afterAll(() => app.close());
beforeEach(async () => { mem.objects.clear(); await truncate(app); });

async function sharedBook(share: object = {}) {
  const owner = await signIn(app, 'owner'), doc = defaultDoc();
  doc.cover.title = TITLE; doc.site.sub = 'Chuyện   nhỏ\n<b>vui</b>';
  const id = (await owner.call({ method: 'POST', url: '/api/books', payload: { doc } })).json().id as string;
  const put = (body: object) => owner.call({ method: 'PUT', url: `/api/books/${id}/share`, payload: body });
  const st = (await put({ enabled: true, ...share })).json();
  const upload = async (bytes = JPG) => {
    const r = (await owner.call({ method: 'POST', url: `/api/books/${id}/share/og-upload`, payload: { bytes: bytes.length } })).json();
    mem.put(r.url, bytes, r.headers['Content-Type']);
    return owner.call({ method: 'POST', url: `/api/books/${id}/share/og-complete`, payload: { hash: H } });
  };
  return { id, owner, put, upload, token: (st.url as string).split('/s/')[1]!, st };
}
const page = (t: string) => app.inject({ url: `/s/${t}` });
const og = (t: string) => app.inject({ url: `/og/${t}.jpg` });
const metas = (html: string) => Object.fromEntries([...html.matchAll(/<meta (?:property|name)="([^"]+)" content="([^"]*)" \/>/g)].map(m => [m[1], m[2]]));

describe('SPA shell with Open Graph meta', () => {
  it('public share: escaped book meta, the app shell untouched', async () => {
    const { token } = await sharedBook();
    const res = await page(token), html = res.body, m = metas(html);
    expect([res.statusCode, res.headers['content-type'], res.headers['cache-control']]).toEqual([200, 'text/html; charset=utf-8', 'public, max-age=300, s-maxage=300']);
    expect(m['og:title']).toBe('Bống &#38; &#34;Bang&#34; &#60;script&#62;alert(1)&#60;/script&#62;');
    expect(html).not.toContain('<script>alert');
    expect(m['og:description']).toBe('Chuyện nhỏ &#60;b&#62;vui&#60;/b&#62;');
    expect(m).toMatchObject({ 'og:type': 'website', 'og:site_name': 'Xưởng sách', 'og:url': `${ORIGIN}/s/${token}`, 'og:image': `${ORIGIN}/og/${token}.jpg?v=0`,
      'og:image:width': '1200', 'og:image:height': '630', 'og:image:type': 'image/jpeg', 'twitter:card': 'summary_large_image', robots: 'noindex' });
    // one title, the boot script and the empty root as in the template: the SPA boots exactly as on the static host
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(html).toContain('<div id="root"></div>');
    expect(html.replace(/<title>[\s\S]*?<\/title>\n?|<meta (?:property|name)="(?:og:|twitter:|robots|description)[^>]*>\n?/g, ''))
      .toBe(SHELL.replace(/<title>[\s\S]*?<\/title>\s*/, ''));
  });

  it.each([
    ['password', { password: 'bí mật' }],
    ['expired', { expiresAt: '2001-01-01T00:00:00Z' }],
    ['disabled', { enabled: false }],
  ])('%s share: generic title and image only', async (_k, share) => {
    const { token, put, upload } = await sharedBook();
    await upload(); await put(share);
    for (const res of [await page(token), await page('x'.repeat(22)), await page('bad token!')]) {
      const m = metas(res.body);
      expect([res.statusCode, m['og:title'], m['og:description'], m['og:image']]).toEqual([200, GENERIC.title, GENERIC.description, `${ORIGIN}/og-default.jpg`]);
      expect(res.body).not.toContain('Bống');
    }
  });

  it('description falls back to the first text of the first page; titles clip at 70', () => {
    const d = defaultDoc() as Doc & { pages: { elements: { type: string; text?: string }[] }[] };
    d.site.sub = ' '; d.cover.title = 'x'.repeat(80);
    const t = docText(d as never), first = d.pages[0]!.elements.find(e => e.type === 'text' || e.type === 'bubble')!.text!;
    expect(t.title).toHaveLength(70); expect(t.title.endsWith('…')).toBe(true);
    expect(t.description).toBe(first.replace(/\s+/g, ' ').trim().slice(0, 160));
    expect(injectMeta('<head><title>a</title></head>', { title: '"', description: '', image: '', url: '' })).toContain('<title>&#34;</title>');
    const h = injectMeta("<head><title>a</title></head><body><div id=\"root\"></div></body>", { title: "Bé $' $& $` yêu", description: '', image: '', url: '' });
    expect(h.match(/id="root"/g)).toHaveLength(1); expect(h).toContain('<title>Bé $&#39; $&#38; $` yêu</title>');
  });
});

describe('preview image', () => {
  it('upload → check → served with a new ?v; the previous object goes', async () => {
    const { token, upload, owner, id } = await sharedBook();
    expect((await og(token)).rawPayload).toEqual(Buffer.from(DEFAULT)); // none yet
    const st = (await upload()).json();
    expect(st).toMatchObject({ ogHash: H, og: { image: `${ORIGIN}/og/${token}.jpg?v=1`, title: expect.stringContaining('Bống') } });
    const res = await og(token);
    expect([res.statusCode, res.headers['content-type'], res.headers['cache-control']]).toEqual([200, 'image/jpeg', 'public, max-age=86400, s-maxage=86400']);
    expect(res.rawPayload).toEqual(Buffer.from(JPG));
    expect(metas((await page(token)).body)['og:image']).toBe(`${ORIGIN}/og/${token}.jpg?v=1`);
    await upload(new Uint8Array([...JPG, 9]));
    expect([...mem.objects.keys()]).toEqual([`shares/${owner.id}/${id}/og-2.jpg`]);
  });

  it('rejects what is not a JPEG, and oversize requests', async () => {
    const { upload, owner, id } = await sharedBook();
    const res = await upload(new Uint8Array([0x89, 0x50, 0x4e, 0x47, ...new Array(200).fill(0)]));
    expect([res.statusCode, res.json().error.code, mem.objects.size]).toEqual([422, 'bad_upload', 0]);
    expect((await owner.call({ method: 'POST', url: `/api/books/${id}/share/og-upload`, payload: { bytes: MAX_OG + 1 } })).statusCode).toBe(400);
    const other = await signIn(app, 'other');
    expect((await other.call({ method: 'POST', url: `/api/books/${id}/share/og-upload`, payload: { bytes: 500 } })).statusCode).toBe(404);
  });

  it('503 storage_off and ogUpload: false without a bucket', async () => {
    const bare = await buildApp(config, { storage: null });
    try {
      const owner = await signIn(bare, 'owner');
      const id = (await owner.call({ method: 'POST', url: '/api/books', payload: { doc: defaultDoc() } })).json().id as string;
      const st = (await owner.call({ method: 'PUT', url: `/api/books/${id}/share`, payload: { enabled: true } })).json();
      expect(st.ogUpload).toBe(false);
      const res = await owner.call({ method: 'POST', url: `/api/books/${id}/share/og-upload`, payload: { bytes: 500 } });
      expect([res.statusCode, res.json().error]).toEqual([503, { code: 'storage_off', message: 'Máy chủ chưa được cấu hình kho lưu ảnh.' }]);
    } finally { await bare.close(); }
  });

  it.each([
    ['password', { password: 'bí mật' }],
    ['expired', { expiresAt: '2001-01-01T00:00:00Z' }],
    ['disabled', { enabled: false }],
  ])('never serves the image of a %s share', async (_k, share) => {
    const { token, put, upload } = await sharedBook();
    await upload(); await put(share);
    const res = await og(token);
    expect([res.statusCode, res.headers['cache-control']]).toEqual([200, 'public, max-age=300, s-maxage=300']);
    expect(res.rawPayload).toEqual(Buffer.from(DEFAULT));
    expect((await og('nope')).rawPayload).toEqual(Buffer.from(DEFAULT));
  });

  it('book deletion and gc remove preview objects', async () => {
    const a = await sharedBook();
    await a.upload();
    const stray = `shares/${a.owner.id}/${a.id}/og-99.jpg`;
    mem.objects.set(stray, { bytes: JPG, type: 'image/jpeg', at: Date.now() - 2 * 3_600_000 });
    await gcAssets(app.db, mem.storage);
    expect([...mem.objects.keys()]).toEqual([`shares/${a.owner.id}/${a.id}/og-1.jpg`]);
    expect((await a.owner.call({ method: 'DELETE', url: `/api/books/${a.id}` })).statusCode).toBe(204);
    expect(mem.objects.size).toBe(0);
  });

  it('account deletion removes preview objects', async () => {
    const a = await sharedBook();
    await a.upload();
    expect((await a.owner.call({ method: 'DELETE', url: '/api/me' })).statusCode).toBeLessThan(300);
    expect(mem.objects.size).toBe(0);
  });
});
