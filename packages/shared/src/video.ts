// Phase 21a: short video clips (signed-in accounts only). Bytes in the bucket (video/<ownerId>/<id>.mp4), converted in the
// browser to fast-start MP4 H.264 ≤ 720p; refs 'video:<uuid>' on video elements, the poster an 'asset:' image (phase 15).
import type { Doc, Surface } from './types';

const MB = 1024 * 1024;
export const VIDEO_LIMITS = {
  sourceBytes: 200 * MB, clipMs: 30_000, minMs: 1000, /** what complete() accepts: rounding of the muxed length */ maxMs: 30_500,
  /** ~2 Mbps + 96 kbps × 30 s ≈ 8 MB; VBR peaks and the pass-through path get room */ clipBytes: 15 * MB,
  longEdge: 1280, shortEdge: 720, account: { count: 10, bytes: 150 * MB },
} as const;
export const VIDEO_RIGHTS_LABEL = 'Tôi có quyền sử dụng video này';
export const VIDEO_REF = /^video:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** A clip in the account's library, as GET /api/videos lists it. */
export interface UserVideo { ref: string; id: string; bytes: number; durationMs: number; width: number; height: number; hasAudio: boolean; poster: string | null; rightsConfirmed: boolean }

/** 'video:' refs of video elements on a surface. */
const refsOf = (s: Surface) => s.elements.flatMap(e => (e.type === 'video' && VIDEO_REF.test(e.src) ? [e.src] : []));
/** Ids of the doc's video clips (cover included). */
export const videoIds = (doc: Doc) => [...new Set([doc.cover, ...doc.pages].flatMap(refsOf))].map(r => r.slice(6));
/** The doc without the video elements whose clip id `keep` rejects (deleted, foreign, not shareable). Same object when nothing goes. */
export function keepVideos(doc: Doc, keep: (id: string) => boolean): Doc {
  const drop = (s: Surface) => refsOf(s).some(r => !keep(r.slice(6)));
  if (![doc.cover, ...doc.pages].some(drop)) return doc;
  const f = <S extends Surface>(s: S): S => (drop(s) ? { ...s, elements: s.elements.filter(e => !(e.type === 'video' && VIDEO_REF.test(e.src) && !keep(e.src.slice(6)))) } : s);
  return { ...doc, cover: f(doc.cover), pages: doc.pages.map(f) };
}

/* ---------- MP4 boxes: the server checks what the browser uploaded from its first 512 KB ---------- */
const box = (b: Uint8Array, at: number) => {
  if (at + 8 > b.length) return null;
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), type = String.fromCharCode(...b.subarray(at + 4, at + 8));
  let size = v.getUint32(at), head = 8;
  if (size === 1) { if (at + 16 > b.length) return null; size = Number(v.getBigUint64(at + 8)); head = 16; } else if (size === 0) size = b.length - at;
  return size < head ? null : { type, size, body: at + head, end: at + size, v };
};
/** 'ftyp' first: an ISO-BMFF file (mp4/mov), never trusted from the name or Content-Type. */
export const isMp4 = (b: Uint8Array) => box(b, 0)?.type === 'ftyp';
/** Duration from moov/mvhd, or null when moov is not within `b` (not fast-start, or not an MP4). */
export function mp4DurationMs(b: Uint8Array): number | null {
  for (let x = box(b, 0); x; x = box(b, x.end)) {
    if (x.type !== 'moov') continue;
    for (let y = box(b, x.body); y && y.end <= Math.min(x.end, b.length); y = box(b, y.end)) {
      if (y.type !== 'mvhd') continue;
      const v1 = b[y.body] === 1, o = y.body + 4 + (v1 ? 16 : 8);
      if (o + (v1 ? 12 : 8) > b.length) return null;
      const scale = y.v.getUint32(o), dur = v1 ? Number(y.v.getBigUint64(o + 4)) : y.v.getUint32(o + 4);
      return scale ? Math.round(dur / scale * 1000) : null;
    }
    return null;
  }
  return null;
}
