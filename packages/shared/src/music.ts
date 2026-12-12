// Pure rules behind the music player (phase 14a): which track a spread plays, playlist order, theme switches.
import type { Doc, MusicMode, MusicSettings, PageMusic, TrackRef } from './types';

const NAME = '[a-z0-9][a-z0-9_-]*', UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const TRACK = new RegExp(`^(gen:${NAME}|theme:${NAME}/${NAME}|(audio|local):${UUID})$`, 'i');
export const isTrackRef = (v: unknown): v is TrackRef => typeof v === 'string' && TRACK.test(v);

export const defaultMusic = (playlist: readonly TrackRef[], style: 'thin' | 'thick' = 'thin'): MusicSettings =>
  ({ enabled: true, playlist: [...playlist], mode: 'loop', volume: .5, startOnOpen: true, pageTurn: { enabled: true, style, volume: .6 } });

/** Track of an open spread: right page's own music, else the left page's, else the playlist item; 'silence' / nothing → null. */
export function resolveTrack(left: { music?: PageMusic } | undefined, right: { music?: PageMusic } | undefined, item: TrackRef | undefined): TrackRef | null {
  const r = right?.music ?? left?.music ?? item;
  return !r || r === 'silence' ? null : r;
}

/** Next playlist index (`step` −1 = previous). Shuffle never picks the current one again when there is another. */
export function nextIndex(mode: MusicMode, i: number, n: number, step = 1, rnd = Math.random): number {
  if (n < 2) return 0;
  if (mode === 'shuffle') { const j = Math.floor(rnd() * (n - 1)); return j >= i ? j + 1 : j; }
  return (((i + step) % n) + n) % n;
}

/** Theme switch: the old theme's refs (its gen: names, theme:<old>/…) give way to the new theme's defaults; uploads stay. Mutates. */
export function swapThemeMusic(music: MusicSettings, pages: { music?: PageMusic }[], old: { key: string; gen: readonly string[] }, defaults: readonly TrackRef[]) {
  const mine = (r: string) => r.startsWith(`theme:${old.key}/`) || (r.startsWith('gen:') && old.gen.includes(r.slice(4)));
  let put = false;
  music.playlist = [...new Set(music.playlist.flatMap(r => !mine(r) ? [r] : put ? [] : (put = true, defaults)))];
  for (const p of pages) if (p.music && mine(p.music)) { if (defaults[0]) p.music = defaults[0]; else delete p.music; }
}

/* ---------- uploads (phase 14b) ---------- */
export const isUpload = (r: string) => r.startsWith('audio:') || r.startsWith('local:');
const MB = 1024 * 1024;
export interface AudioUsage { count: number; bytes: number }
export const AUDIO_LIMITS = { trackBytes: 15 * MB, trackMs: 10 * 60_000, account: { count: 10, bytes: 100 * MB }, guest: { count: 3, bytes: 50 * MB } } as const;
export const AUDIO_EXT = { 'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/webm': 'webm' } as const;
export type AudioMime = keyof typeof AUDIO_EXT;
export const AUDIO_MIMES = Object.keys(AUDIO_EXT) as AudioMime[];
export const CONVERT_MSG = 'Hãy đổi sang mp3 trước khi tải lên';
export const RIGHTS_LABEL = 'Tôi có quyền sử dụng và chia sẻ bản nhạc này';
export const mb = (bytes: number) => Math.round(bytes / MB * 10) / 10;

/** Container from the first bytes, never from the name or Content-Type: ID3 / MPEG frame, ftyp, OggS, EBML. WAV and FLAC
 *  are recognised only so they get CONVERT_MSG. The MPEG check needs layer ≠ 0, which keeps raw AAC (ADTS) out. */
export function sniffAudio(b: Uint8Array): AudioMime | 'wav' | 'flac' | null {
  const at = (i: number, t: string) => [...t].every((c, k) => b[i + k] === c.charCodeAt(0));
  if (at(0, 'ID3') || (b[0] === 0xff && ((b[1] ?? 0) & 0xe0) === 0xe0 && ((b[1] ?? 0) & 0x06) !== 0)) return 'audio/mpeg';
  if (at(4, 'ftyp')) return 'audio/mp4';
  if (at(0, 'OggS')) return 'audio/ogg';
  if (b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3) return 'audio/webm';
  if (at(0, 'RIFF') && at(8, 'WAVE')) return 'wav';
  return at(0, 'fLaC') ? 'flac' : null;
}
/** Per-track limits; null = fine. */
export const trackLimitError = (bytes: number, durationMs: number) =>
  bytes > AUDIO_LIMITS.trackBytes ? 'Bài lớn hơn 15 MB.' : durationMs > AUDIO_LIMITS.trackMs ? 'Bài dài hơn 10 phút.' : null;
/** Why one more track of `bytes` does not fit in `lim`; null = it fits. */
export const quotaError = (used: AudioUsage, bytes: number, lim: AudioUsage) =>
  used.count + 1 > lim.count ? `Đã đủ ${lim.count} bài – hãy xoá bớt bài cũ.` : used.bytes + bytes > lim.bytes ? `Vượt quá ${mb(lim.bytes)} MB – hãy xoá bớt bài cũ.` : null;

/** Every track the doc plays: playlist and pages' own music. */
export const trackRefs = (doc: Doc) => new Set<TrackRef>([...(doc.music?.playlist ?? []), ...doc.pages.flatMap(p => (p.music && p.music !== 'silence' ? [p.music] : []))]);
/** The doc with its track refs mapped; null removes one (the playlist loses it, its page falls back to the playlist).
 *  Returns the same object when nothing changes. */
export function mapTracks(doc: Doc, f: (r: TrackRef) => TrackRef | null): Doc {
  let changed = false;
  const g = (r: TrackRef) => { const x = f(r); if (x !== r) changed = true; return x; };
  const playlist = doc.music && [...new Set(doc.music.playlist.map(g).filter(r => r !== null))];
  const pages = doc.pages.map(p => {
    if (!p.music || p.music === 'silence') return p;
    const x = g(p.music); if (x === p.music) return p;
    const q = { ...p }; if (x) q.music = x; else delete q.music; return q;
  });
  return !changed ? doc : { ...doc, pages, ...(doc.music && playlist ? { music: { ...doc.music, playlist } } : {}) };
}
/** Where a doc plays a track, for the delete confirmation ("danh sách phát", "trang 3"). */
export const trackUsage = (doc: Doc, ref: TrackRef) =>
  [...(doc.music?.playlist.includes(ref) ? ['danh sách phát'] : []), ...doc.pages.flatMap((p, i) => (p.music === ref ? [`trang ${i + 1}`] : []))];
