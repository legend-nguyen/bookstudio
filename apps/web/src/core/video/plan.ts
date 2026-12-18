// Phase 21a: what to do with a picked video — pure (no Mediabunny), so the fallback table is unit-tested.
import { VIDEO_LIMITS as L, mb } from '@bs/shared';

export interface SourceInfo { bytes: number; durationMs: number; width: number; height: number; videoCodec: string | null; audioCodec: string | null; fps: number }
/** Can this browser encode H.264 at the target size / AAC (WebCodecs)? */
export interface Caps { video: boolean; audio: boolean }
export type Plan = { kind: 'convert' } | { kind: 'original' } | { kind: 'unsupported'; reason: string };

export const NO_ENCODER = 'Trình duyệt này chưa nén được video. Hãy mở bằng Chrome hoặc Edge bản mới, hoặc chọn video MP4 (H.264) ≤ 720p, ≤ 30 giây, ≤ 15 MB.';
const ORIGINAL_AUDIO = new Set([null, 'aac', 'mp3']);

/** Output size: long edge ≤ 1280, short edge ≤ 720, aspect kept, never upscaled, even numbers (H.264). */
export function fitBox(w: number, h: number) {
  const k = Math.min(1, L.longEdge / Math.max(w, h), L.shortEdge / Math.min(w, h)), even = (n: number) => Math.max(2, Math.floor(n * k / 2) * 2);
  return { width: even(w), height: even(h) };
}

/** Convert when the encoders exist; otherwise keep (remux, no re-encode) an original that already fits every limit untrimmed. */
export function planVideo(s: SourceInfo, caps: Caps): Plan {
  if (s.bytes > L.sourceBytes) return { kind: 'unsupported', reason: `Video lớn hơn ${mb(L.sourceBytes)} MB.` };
  if (s.durationMs < L.minMs) return { kind: 'unsupported', reason: 'Video ngắn hơn 1 giây.' };
  if (!s.videoCodec) return { kind: 'unsupported', reason: 'Trình duyệt không đọc được hình của video này. Hãy thử Chrome hoặc Edge.' };
  if (caps.video && (caps.audio || !s.audioCodec)) return { kind: 'convert' };
  const fits = s.videoCodec === 'avc' && ORIGINAL_AUDIO.has(s.audioCodec) && Math.max(s.width, s.height) <= L.longEdge && Math.min(s.width, s.height) <= L.shortEdge
    && s.durationMs <= L.clipMs && s.bytes <= L.clipBytes;
  return fits ? { kind: 'original' } : { kind: 'unsupported', reason: NO_ENCODER };
}

/** ~2 Mbps video + 96 kbps audio + ~2 % container. */
export const estimateBytes = (ms: number, audio: boolean) => Math.round(ms / 1000 * (2_000_000 + (audio ? 96_000 : 0)) / 8 * 1.02);
