// Phase 14b: the user's own songs. Guest: blobs in this device's IndexedDB ('audio' store, refs 'local:<uuid>'), never in
// the doc. Signed in: the account's private bucket, uploaded and played through presigned URLs (refs 'audio:<uuid>');
// the API only signs and keeps metadata. Both libraries feed the track registry the player and the editor read.
import { AUDIO_LIMITS, CONVERT_MSG, limitsOf, quotaError, sniffAudio, trackLimitError, type AudioKind, type AudioMime, type AudioUsage, type TrackRef, type TrackSource, type UserTrack } from '@bs/shared';
import { setUserTracks } from '../core/audio/tracks';
import { ApiError, api } from './api';
import { tx } from './IndexedDbDocStore';

/** A file checked on this device, ready for either library. */
export interface Prepared { file: Blob; mime: AudioMime; sha256: string; bytes: number; durationMs: number; title: string; artist: string | null; kind?: AudioKind; peaks?: number[]; /** voice: the recorder's rights checkbox */ rightsConfirmed?: boolean }
export interface Library { cloud: boolean; limits: AudioUsage; list(): Promise<AudioUsage>;
  /** Voice notes (phase 20a), newest first; kept out of the music registry. */
  voices(): Promise<{ clips: UserTrack[]; used: AudioUsage }>; upload(p: Prepared, progress: (f: number) => void, signal: AbortSignal): Promise<TrackRef>;
  patch(ref: TrackRef, o: { title?: string; artist?: string | null; rightsConfirmed?: boolean }): Promise<void>; remove(ref: TrackRef): Promise<void> }

const EXT = /\.(mp3|m4a|ogg|oga|opus|webm)$/i;
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const duration = (f: Blob) => new Promise<number>((res, rej) => {
  const a = new Audio(), url = URL.createObjectURL(f);
  a.preload = 'metadata';
  a.onloadedmetadata = () => { URL.revokeObjectURL(url); if (Number.isFinite(a.duration) && a.duration > 0) res(Math.max(1, Math.round(a.duration * 1000))); else rej(new Error('Không đọc được độ dài bài nhạc. ' + CONVERT_MSG)); };
  a.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Trình duyệt không phát được tệp này. ' + CONVERT_MSG)); };
  a.src = url;
});

/** Name, container (magic bytes, not the extension), length, sha256 and limits; "Ca sĩ - Tên bài.mp3" prefills both fields. */
export async function prepareAudio(file: File, as: AudioKind = 'music'): Promise<Prepared> {
  const kind = sniffAudio(new Uint8Array(await file.slice(0, 64).arrayBuffer()));
  if (kind === 'wav' || kind === 'flac' || /\.(wav|flac)$/i.test(file.name)) throw new Error(CONVERT_MSG);
  if (!kind || !EXT.test(file.name)) throw new Error('Chỉ nhận bài nhạc mp3, m4a, ogg hoặc webm.');
  const big = trackLimitError(file.size, 0, as); if (big) throw new Error(big);
  const durationMs = await duration(file), long = trackLimitError(file.size, durationMs, as); if (long) throw new Error(long);
  const sha256 = hex(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
  const base = file.name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim(), m = /^(.+?)\s+-\s+(.+)$/.exec(base);
  return { file, mime: kind, sha256, bytes: file.size, durationMs, title: (m ? m[2]! : base).slice(0, 120) || 'Bài nhạc', artist: m ? m[1]!.slice(0, 120) : null, kind: as };
}

/* ---------- guest: IndexedDB ---------- */
interface LocalRec { id: string; blob: Blob; mime: AudioMime; title: string; artist: string | null; durationMs: number; gainDb: number | null; sha256: string; bytes: number; kind?: AudioKind; peaks?: number[]; rightsConfirmed?: boolean }
const AUDIO = 'audio';
const recs = () => tx<LocalRec[]>('readonly', s => s.getAll(), AUDIO).catch(() => [] as LocalRec[]);
const rec = (ref: string) => tx<LocalRec | undefined>('readonly', s => s.get(ref.slice(6)), AUDIO);
const put = (r: LocalRec) => tx('readwrite', s => s.put(r, r.id), AUDIO);
const used = (rs: { bytes: number }[]): AudioUsage => ({ count: rs.length, bytes: rs.reduce((a, r) => a + r.bytes, 0) });
const kindOf = (r: { kind?: AudioKind }) => r.kind ?? 'music';
const track = (r: LocalRec): UserTrack => ({ ref: `local:${r.id}`, title: r.title, artist: r.artist, durationMs: r.durationMs, bytes: r.bytes, gainDb: r.gainDb, rightsConfirmed: false, kind: kindOf(r), peaks: r.peaks ?? null });

export const localAudio: Library = {
  cloud: false, limits: AUDIO_LIMITS.guest,
  async list() {
    const rs = (await recs()).filter(r => kindOf(r) === 'music');
    setUserTracks(rs.map(track));
    return used(rs);
  },
  async voices() { const rs = (await recs()).filter(r => kindOf(r) === 'voice'); return { clips: rs.map(track).reverse(), used: used(rs) }; },
  async upload(p, progress) {
    const rs = await recs(), kind = p.kind ?? 'music';
    const dup = rs.find(r => r.sha256 === p.sha256); progress(1);
    if (dup) return `local:${dup.id}`;
    const q = quotaError(used(rs.filter(r => kindOf(r) === kind)), p.bytes, limitsOf(kind).guest, kind === 'voice' ? 'lời nhắn' : 'bài'); if (q) throw new Error(q);
    if (!rs.length) void navigator.storage?.persist?.().catch(() => false); // ask once: keep the songs when the browser cleans up
    const id = crypto.randomUUID();
    await put({ id, blob: p.file, mime: p.mime, title: p.title, artist: p.artist, durationMs: p.durationMs, gainDb: null, sha256: p.sha256, bytes: p.bytes, kind, ...(p.peaks ? { peaks: p.peaks } : {}), rightsConfirmed: !!p.rightsConfirmed });
    return `local:${id}`;
  },
  async patch(ref, o) { const r = await rec(ref); if (r) await put({ ...r, ...(o.title ? { title: o.title } : {}), ...(o.artist !== undefined ? { artist: o.artist || null } : {}) }); },
  async remove(ref) { await tx('readwrite', s => s.delete(ref.slice(6)), AUDIO); },
};
/** Played through an object URL, revoked when the deck lets go of it. */
export async function localSource(ref: TrackRef): Promise<TrackSource | null> {
  const r = await rec(ref).catch(() => undefined); if (!r) return null;
  const url = URL.createObjectURL(r.blob);
  return { url, title: r.title, artist: r.artist, gainDb: r.gainDb, release: () => URL.revokeObjectURL(url) };
}
export async function saveLocalGain(ref: TrackRef, db: number) { const r = await rec(ref).catch(() => undefined); if (r && r.gainDb === null) await put({ ...r, gainDb: db }); }

/* ---------- signed in: the bucket ---------- */
interface Upload { id: string; existing?: true; uploadUrl?: string; headers?: Record<string, string> }
/** The PUT goes straight to the bucket (XHR for upload progress); the signed headers must be sent exactly. */
export const putFile = (url: string, headers: Record<string, string>, body: Blob, progress: (f: number) => void, signal: AbortSignal) => new Promise<void>((res, rej) => {
  const x = new XMLHttpRequest(); x.open('PUT', url);
  for (const [k, v] of Object.entries(headers)) x.setRequestHeader(k, v);
  x.upload.onprogress = e => { if (e.lengthComputable) progress(e.loaded / e.total); };
  x.onload = () => (x.status < 300 ? res() : rej(new Error(`Kho lưu trữ từ chối tệp (HTTP ${x.status}).`)));
  x.onerror = () => rej(new Error('Mất kết nối khi tải lên, thử lại nhé.'));
  x.onabort = () => rej(new DOMException('Đã huỷ', 'AbortError'));
  if (signal.aborted) { x.abort(); return; }
  signal.addEventListener('abort', () => x.abort(), { once: true });
  x.send(body);
});

export const cloudAudio: Library & { usage(ref: TrackRef): Promise<{ bookId: string; title: string; where: string[] }[]> } = {
  cloud: true, limits: AUDIO_LIMITS.account,
  async list() { const r = await api<{ tracks: UserTrack[]; used: AudioUsage }>('/api/audio'); setUserTracks(r.tracks); return r.used; },
  async voices() { const r = await api<{ tracks: UserTrack[]; used: AudioUsage }>('/api/audio?kind=voice'); return { clips: r.tracks, used: r.used }; },
  async upload(p, progress, signal) {
    const r = await api<Upload>('/api/audio/uploads', { method: 'POST', body: { sha256: p.sha256, bytes: p.bytes, mime: p.mime, durationMs: p.durationMs, title: p.title, artist: p.artist, kind: p.kind, peaks: p.peaks, rightsConfirmed: p.rightsConfirmed } });
    if (r.existing) { progress(1); return `audio:${r.id}`; }
    try { await putFile(r.uploadUrl!, r.headers!, p.file, progress, signal); }
    catch (e) { void api(`/api/audio/${r.id}`, { method: 'DELETE' }).catch(() => undefined); throw e; } // the pending row would count against the quota for an hour
    await api(`/api/audio/${r.id}/complete`, { method: 'POST' });
    return `audio:${r.id}`;
  },
  async patch(ref, o) { await api(`/api/audio/${ref.slice(6)}`, { method: 'PATCH', body: o }); },
  async remove(ref) { await api(`/api/audio/${ref.slice(6)}`, { method: 'DELETE' }); },
  usage: ref => api(`/api/audio/${ref.slice(6)}/usage`),
};

/** Presigned GETs are the same all hour (server side), so a cached URL also reuses the browser's HTTP cache; kept until 5 min before expiry. */
const urls = new Map<string, { s: TrackSource; until: number }>();
export async function signedSource(path: string): Promise<TrackSource | null> {
  const c = urls.get(path); if (c && c.until > Date.now()) return c.s;
  const r = await api<{ url: string; expiresAt: string; title: string; artist: string | null; gainDb: number | null }>(path)
    .catch((e: unknown) => { if (e instanceof ApiError && e.status === 404) return null; throw e; });
  if (!r) { urls.delete(path); return null; }
  const s = { url: r.url, title: r.title, artist: r.artist, gainDb: r.gainDb };
  urls.set(path, { s, until: Date.parse(r.expiresAt) - 5 * 60_000 }); return s;
}
const gained = new Set<string>();
/** The player's 20 s loudness measurement, stored once per track. */
export function saveCloudGain(ref: TrackRef, db: number) {
  if (gained.has(ref)) return; gained.add(ref);
  void api(`/api/audio/${ref.slice(6)}`, { method: 'PATCH', body: { gainDb: Math.round(db * 10) / 10 } }).catch(() => gained.delete(ref));
}

/** Guest → account: every local song and voice note through the bucket flow. Returns local ref → audio ref for the ones that made it
 *  (those blobs are removed by `forgetLocal` once the book is on the server); the rest stay on this device. */
export async function moveLocalToCloud(): Promise<Map<TrackRef, TrackRef>> {
  const moved = new Map<TrackRef, TrackRef>(), ctrl = new AbortController();
  for (const r of await recs()) {
    try {
      moved.set(`local:${r.id}`, await cloudAudio.upload({ file: r.blob, mime: r.mime, sha256: r.sha256, bytes: r.bytes, durationMs: r.durationMs, title: r.title, artist: r.artist, kind: kindOf(r), ...(r.peaks ? { peaks: r.peaks } : {}),
        rightsConfirmed: kindOf(r) === 'voice' && r.rightsConfirmed !== false }, () => {}, ctrl.signal)); // guest voice notes from before the checkbox: confirmed, as server migration 0011
    } catch (e) { console.warn('[book-studio] bài nhạc chưa đưa lên được, vẫn giữ trên máy này', r.title, e); }
  }
  return moved;
}
export const forgetLocal = (refs: TrackRef[]) => Promise.all(refs.map(r => localAudio.remove(r)));
