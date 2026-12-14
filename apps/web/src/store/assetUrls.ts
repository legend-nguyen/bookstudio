// Phase 15a: signed bucket URLs of the book's images. The server sends them as one map with the book (GET /api/books/:id,
// GET /api/s/:token); the map is refreshed in one batch call 5 min before it expires, so assetUrl() stays synchronous.
// Images not in the map (pre-15a ones, or one asked for before its URL arrives) use the same-origin fallback route.
import type { ImageSize } from '@bs/shared';

export type UrlMap = Record<string, { full: string; thumb: string; expiresAt: string }>;
const EARLY = 5 * 60_000;

export class AssetUrls {
  private map = new Map<string, { full: string; thumb: string; until: number }>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  constructor(private fallback: (id: string, size: ImageSize) => string, private refresh: (ids: string[]) => Promise<UrlMap>) {}

  set(m: UrlMap | undefined) {
    for (const [id, u] of Object.entries(m ?? {})) this.map.set(id, { full: u.full, thumb: u.thumb, until: Date.parse(u.expiresAt) - EARLY });
    clearTimeout(this.timer);
    const next = Math.min(...[...this.map.values()].map(u => u.until));
    // one call for every URL: they were all signed in the same hour bucket, so they expire together
    if (Number.isFinite(next)) this.timer = setTimeout(() => {
      const ids = [...this.map.keys()];
      // ids the server no longer signs (deleted images) leave the map, or they would re-trigger this at once
      void this.refresh(ids).then(r => { ids.forEach(id => { if (!r[id]) this.map.delete(id); }); this.set(r); }, () => undefined);
    }, Math.max(0, next - Date.now()));
  }
  url(id: string, size: ImageSize) { const u = this.map.get(id); return u && u.until > Date.now() ? u[size] : this.fallback(id, size); }
  close() { clearTimeout(this.timer); }
}
