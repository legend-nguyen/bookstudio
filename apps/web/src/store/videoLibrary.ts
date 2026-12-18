// Phase 21a: the account's video clips (signed in only). The converted MP4 goes straight to the bucket through a presigned
// PUT; the API signs, checks the first 512 KB on complete() and keeps metadata. The poster is a normal phase 15 image.
import type { UserVideo } from '@bs/shared';
import { hex, normalizeImage } from '../core/images/normalize';
import { api } from './api';
import { putFile } from './audioLibrary';
import { uploadImage } from './CloudDocStore';

export interface VideoUsage { count: number; bytes: number }
export interface NewClip { blob: Blob; durationMs: number; width: number; height: number; hasAudio: boolean; poster: Blob; source: File; startMs: number; endMs: number }
interface Started { id: string; existing?: true; uploadUrl?: string; headers?: Record<string, string> }

const sha = async (b: BufferSource) => hex(await crypto.subtle.digest('SHA-256', b));
// shortcut: fingerprint of the first 4 MB + size + trim window, not a hash of the whole (≤ 200 MB) source — reading it all would spike phone memory; hash in chunks (worker) if the server ever dedupes on it.
const fingerprint = async (c: NewClip) => sha(await new Blob([c.source.slice(0, 4 << 20), `${c.source.size}:${c.startMs}-${c.endMs}`]).arrayBuffer());

export const videoLib = {
  list: () => api<{ clips: UserVideo[]; used: VideoUsage; limits: VideoUsage }>('/api/videos'),
  /** poster → start (quota, dedupe) → PUT to the bucket → complete (the server checks the MP4). Returns the 'video:' ref. */
  async upload(c: NewClip, progress: (f: number) => void, signal: AbortSignal): Promise<string> {
    const poster = await uploadImage(await normalizeImage(c.poster), { signal });
    const r = await api<Started>('/api/videos/uploads', { method: 'POST', body: {
      sha256: await sha(await c.blob.arrayBuffer()), sourceSha256: await fingerprint(c), bytes: c.blob.size, durationMs: c.durationMs, hasAudio: c.hasAudio,
      posterAssetId: poster.id, width: c.width, height: c.height } });
    if (r.existing) { progress(1); return `video:${r.id}`; }
    try { await putFile(r.uploadUrl!, r.headers!, c.blob, progress, signal); }
    catch (e) { void api(`/api/videos/${r.id}`, { method: 'DELETE' }).catch(() => undefined); throw e; } // the pending row would count against the quota for an hour
    await api(`/api/videos/${r.id}/complete`, { method: 'POST' });
    return `video:${r.id}`;
  },
  patch: (id: string, rightsConfirmed: boolean) => api<UserVideo>(`/api/videos/${id}`, { method: 'PATCH', body: { rightsConfirmed } }),
  remove: (id: string) => api(`/api/videos/${id}`, { method: 'DELETE' }),
};
