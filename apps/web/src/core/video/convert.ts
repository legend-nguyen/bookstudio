// Phase 21a: trim + convert a picked video to a fast-start MP4 (H.264 ≤ 720p ~2 Mbps VBR ≤ 30 fps, AAC-LC 96 kbps stereo)
// with Mediabunny over WebCodecs. Loaded only through import() (its own chunk). The source is read lazily from the File
// (BlobSource), so a 200 MB phone video is never copied into memory; the ≤ 15 MB output is.
// shortcut: runs on the main thread (WebCodecs encodes off-thread already; muxing / canvas scaling stay here), move into a worker if the trimmer UI janks on low-end phones.
import { ALL_FORMATS, BlobSource, BufferTarget, CanvasSink, canEncodeAudio, canEncodeVideo, Conversion, Input, Mp4OutputFormat, Output, Quality, type InputVideoTrack } from 'mediabunny';
import { fitBox, planVideo, type Plan, type SourceInfo } from './plan';

export interface Probe { file: File; input: Input; video: InputVideoTrack; info: SourceInfo; plan: Plan; out: { width: number; height: number } }
export interface Converted { blob: Blob; durationMs: number; width: number; height: number; hasAudio: boolean }

const VIDEO_BPS = 2_000_000, AUDIO_BPS = 96_000;

export async function probeVideo(file: File): Promise<Probe> {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const video = await input.getPrimaryVideoTrack().catch(() => null);
  if (!video) { input.dispose(); throw new Error('Không đọc được tệp này — hãy chọn video mp4, mov hoặc webm.'); }
  const audio = await input.getPrimaryAudioTrack();
  const fps = (await video.computePacketStats(90).catch(() => null))?.averagePacketRate ?? 30;
  const info: SourceInfo = { bytes: file.size, durationMs: Math.round(await input.computeDuration() * 1000), width: video.displayWidth, height: video.displayHeight,
    videoCodec: video.codec, audioCodec: audio?.codec ?? null, fps };
  const out = fitBox(info.width, info.height);
  const [v, a] = await Promise.all([canEncodeVideo('avc', { ...out, bitrate: VIDEO_BPS }).catch(() => false), audio ? canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: 48_000, bitrate: AUDIO_BPS }).catch(() => false) : true]);
  return { file, input, video, info, plan: planVideo(info, { video: v, audio: a }), out };
}

/** `n` small frames across the whole source for the trimmer's filmstrip (JPEG data URLs). */
export async function filmstrip(p: Probe, n: number, h = 56): Promise<string[]> {
  const sink = new CanvasSink(p.video, { height: h, fit: 'contain' }), d = p.info.durationMs / 1000, out: string[] = [];
  for await (const f of sink.canvasesAtTimestamps(Array.from({ length: n }, (_, i) => (i + .5) * d / n))) out.push(f ? jpeg(f.canvas, .6) : '');
  return out;
}

/** The frame at `ms` as a JPEG blob at output size (→ normalizeImage → the poster asset). */
export async function frameAt(p: Probe, ms: number): Promise<Blob> {
  const f = await new CanvasSink(p.video, { ...p.out, fit: 'contain' }).getCanvas(ms / 1000);
  if (!f) throw new Error('Không lấy được khung hình làm ảnh đại diện.');
  const c = toCanvas(f.canvas);
  return new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Không tạo được ảnh đại diện.'))), 'image/jpeg', .9));
}

/** The trimmed clip; 'original' remuxes the whole file without re-encoding (fast-start moov, no encoder needed). */
export async function convertVideo(p: Probe, startMs: number, endMs: number, progress: (f: number) => void, signal: AbortSignal): Promise<Converted> {
  const target = new BufferTarget(), output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target });
  const hasAudio = !!p.info.audioCodec, keep = p.plan.kind === 'original';
  const conv = await Conversion.init(keep ? { input: p.input, output } : {
    input: p.input, output, trim: { start: startMs / 1000, end: endMs / 1000 },
    video: { codec: 'avc', ...p.out, fit: 'contain', allowRotationMetadata: false, bitrate: new Quality({ bitrate: VIDEO_BPS, bitrateMode: 'variable' }), ...(p.info.fps > 30.5 ? { frameRate: 30 } : {}) },
    audio: hasAudio ? { codec: 'aac', numberOfChannels: 2, sampleRate: 48_000, bitrate: AUDIO_BPS } : { discard: true },
  });
  if (!conv.isValid) throw new Error('Không chuyển được video này (' + conv.discardedTracks.map(t => t.reason).join(', ') + '). Hãy thử Chrome hoặc Edge.');
  const lost = conv.discardedTracks.some(t => t.track.isAudioTrack() && t.reason !== 'discarded_by_user');
  conv.onProgress = progress;
  const stop = () => void conv.cancel(); signal.addEventListener('abort', stop, { once: true });
  try { await conv.execute(); } catch (e) { if (signal.aborted) throw new DOMException('Đã huỷ', 'AbortError'); throw e; } finally { signal.removeEventListener('abort', stop); }
  return { blob: new Blob([target.buffer!], { type: 'video/mp4' }), durationMs: keep ? p.info.durationMs : endMs - startMs,
    ...(keep ? { width: p.info.width, height: p.info.height } : p.out), hasAudio: hasAudio && !lost };
}

const toCanvas = (src: HTMLCanvasElement | OffscreenCanvas) => {
  if (src instanceof HTMLCanvasElement) return src;
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d')!.drawImage(src, 0, 0); return c;
};
const jpeg = (c: HTMLCanvasElement | OffscreenCanvas, q: number) => toCanvas(c).toDataURL('image/jpeg', q);
