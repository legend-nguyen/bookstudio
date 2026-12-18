// Voice notes (phase 20a): microphone → MediaRecorder (opus / aac, 32 kbps mono) with a live AnalyserNode for the meter and
// the scrolling waveform. The pure helpers below (format pick, peaks, silence trim, error text) are what the tests cover.
import { VOICE_LIMITS, type AudioMime } from '@bs/shared';

/** First format this browser records, in order of preference (Safari / iOS only has mp4). */
export const RECORD_MIMES = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'] as const;
export const pickMime = (supported: (m: string) => boolean) => RECORD_MIMES.find(m => supported(m)) ?? null;
/** 'audio/webm;codecs=opus' → 'audio/webm' (what the API and sniffAudio know). */
export const baseMime = (m: string) => m.split(';')[0]!.trim() as AudioMime;
export const PEAKS = 64, SILENCE_DB = -50;

/** `n` peak values 0–1000 over the samples (max |x| per slice, scaled so the loudest slice is 1000). */
export function peaks(data: Float32Array, n = PEAKS): number[] {
  const out = Array<number>(n).fill(0), step = data.length / n;
  for (let i = 0; i < n; i++) { let m = 0; for (let j = Math.floor(i * step), e = Math.floor((i + 1) * step); j < e; j++) { const v = Math.abs(data[j]!); if (v > m) m = v; } out[i] = m; }
  const top = Math.max(...out);
  return out.map(v => (top > 0 ? Math.round(v / top * 1000) : 0));
}
/** Leading / trailing silence (every 10 ms window below `db` dBFS) as play offsets in ms; null when it is silent throughout. */
export function trimBounds(data: Float32Array, rate: number, db = SILENCE_DB): { startMs: number; endMs: number } | null {
  const win = Math.max(1, Math.round(rate / 100)), th = 10 ** (db / 20), n = Math.ceil(data.length / win);
  const loud = (w: number) => { for (let j = w * win, e = Math.min(data.length, j + win); j < e; j++) if (Math.abs(data[j]!) > th) return true; return false; };
  let a = 0; while (a < n && !loud(a)) a++;
  if (a === n) return null;
  let b = n - 1; while (b > a && !loud(b)) b--;
  // keep 100 ms around the voice so the first / last syllable is not clipped
  const ms = (w: number) => Math.round(w * win / rate * 1000);
  return { startMs: Math.max(0, ms(a) - 100), endMs: Math.min(ms(n), ms(b + 1) + 100) };
}

export type MicError = 'insecure' | 'unsupported' | 'denied' | 'nomic' | 'busy';
export const MIC_MESSAGES: Record<MicError, string> = {
  insecure: 'Chỉ ghi âm được trên trang https (hoặc localhost). Hãy mở sách qua địa chỉ https.',
  unsupported: 'Trình duyệt này chưa hỗ trợ ghi âm. Hãy dùng Chrome, Firefox, Edge hoặc Safari mới — hoặc tải tệp ghi âm lên.',
  denied: 'Bạn chưa cho phép dùng micro. Hãy bấm biểu tượng ổ khoá cạnh thanh địa chỉ, cho phép Micro rồi thử lại.',
  nomic: 'Không tìm thấy micro nào. Hãy cắm micro / tai nghe rồi thử lại.',
  busy: 'Micro đang bị ứng dụng khác dùng. Hãy đóng ứng dụng đó rồi thử lại.',
};
export function micError(e: unknown): MicError {
  const n = e instanceof DOMException || e instanceof Error ? e.name : '';
  return n === 'NotAllowedError' || n === 'SecurityError' ? 'denied' : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'nomic' : n === 'NotReadableError' || n === 'AbortError' ? 'busy' : 'unsupported';
}
/** Why recording cannot even start here; null = try it. */
export function micUnavailable(): MicError | null {
  if (!window.isSecureContext) return 'insecure';
  return typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof MediaRecorder !== 'undefined' && pickMime(m => MediaRecorder.isTypeSupported(m)) ? null : 'unsupported';
}

export interface Take { blob: Blob; mime: AudioMime; durationMs: number; peaks: number[]; startMs?: number; endMs?: number }

/** Decoded once on this device: length, 64 peaks, silence trim (skipped when it would cut nearly everything). */
export async function analyse(blob: Blob, mime: AudioMime): Promise<Take> {
  const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new C();
  try {
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer()), data = buf.getChannelData(0), t = trimBounds(data, buf.sampleRate);
    const durationMs = Math.round(buf.duration * 1000), from = t ? Math.floor(t.startMs / 1000 * buf.sampleRate) : 0, to = t ? Math.ceil(t.endMs / 1000 * buf.sampleRate) : data.length;
    const trimmed = t && (t.startMs > 0 || t.endMs < durationMs) && t.endMs - t.startMs > 300;
    return { blob, mime, durationMs, peaks: peaks(data.subarray(from, to)), ...(trimmed ? { startMs: t.startMs, endMs: t.endMs } : {}) };
  } finally { void ctx.close(); }
}

/** One recording session: open() asks for the mic, start() / stop() record, level() and wave() feed the meter each frame. */
export class Recorder {
  private stream: MediaStream | null = null; private ctx: AudioContext | null = null; private an: AnalyserNode | null = null;
  private rec: MediaRecorder | null = null; private chunks: Blob[] = []; private buf = new Float32Array(1024); private t0 = 0;
  constructor(readonly maxMs: number = VOICE_LIMITS.trackMs) {}

  async open() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new C(); this.an = this.ctx.createAnalyser(); this.an.fftSize = 1024;
    this.ctx.createMediaStreamSource(this.stream).connect(this.an);
  }
  start(onStop: (t: { blob: Blob; mime: AudioMime; ms: number }) => void) {
    const type = pickMime(m => MediaRecorder.isTypeSupported(m))!;
    const r = this.rec = new MediaRecorder(this.stream!, { mimeType: type, audioBitsPerSecond: 32_000 }); this.chunks = [];
    r.ondataavailable = e => { if (e.data.size) this.chunks.push(e.data); };
    r.onstop = () => onStop({ blob: new Blob(this.chunks, { type: baseMime(r.mimeType || type) }), mime: baseMime(r.mimeType || type), ms: performance.now() - this.t0 });
    void this.ctx?.resume(); r.start(250); this.t0 = performance.now();
  }
  stop() { if (this.rec?.state === 'recording') this.rec.stop(); }
  get elapsed() { return this.rec?.state === 'recording' ? performance.now() - this.t0 : 0; }
  /** RMS level 0–1 of the latest 1024 samples. */
  level() {
    if (!this.an) return 0;
    this.an.getFloatTimeDomainData(this.buf); let s = 0; for (const x of this.buf) s += x * x;
    return Math.min(1, Math.sqrt(s / this.buf.length) * 4);
  }
  close() { this.stop(); this.stream?.getTracks().forEach(t => t.stop()); void this.ctx?.close(); this.stream = null; this.ctx = null; this.an = null; }
}
