// Phase 21a video clips: MP4 box checks (what complete() trusts), doc refs, the convert / original / unsupported decision, rendering.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { autoplayVideo, isMp4, keepVideos, mp4DurationMs, parseDoc, videoIds, videoTarget, VIDEO_LIMITS, type VideoElement } from '@bs/shared';
import { VideoUrls } from '../apps/web/src/store/assetUrls';
import { lowData } from '../apps/web/src/core/video/player';
import { renderPage } from '../apps/web/src/core/render';
import { fitBox, NO_ENCODER, planVideo, type SourceInfo } from '../apps/web/src/core/video/plan';
import { getTheme } from '../apps/web/src/themes';
import { stubCtx } from './stubCtx';

const box = (type: string, body: Uint8Array, size?: number) => { const b = new Uint8Array(8 + body.length); new DataView(b.buffer).setUint32(0, size ?? b.length); b.set([...type].map(c => c.charCodeAt(0)), 4); b.set(body, 8); return b; };
const cat = (...p: Uint8Array[]) => { const o = new Uint8Array(p.reduce((a, x) => a + x.length, 0)); p.reduce((at, x) => (o.set(x, at), at + x.length), 0); return o; };
const mvhd = (scale: number, dur: number, v1 = false) => {
  const b = new Uint8Array(v1 ? 112 : 100), v = new DataView(b.buffer); b[0] = v1 ? 1 : 0;
  if (v1) { v.setUint32(20, scale); v.setBigUint64(24, BigInt(dur)); } else { v.setUint32(12, scale); v.setUint32(16, dur); }
  return box('mvhd', b);
};
const ftyp = box('ftyp', new TextEncoder().encode('isom\0\0\x02\0'));

describe('mp4 boxes', () => {
  it('ftyp first, duration from moov/mvhd (v0 and v1, other boxes skipped)', () => {
    expect(isMp4(cat(ftyp, box('moov', mvhd(1000, 20_000))))).toBe(true);
    expect(isMp4(cat(box('free', new Uint8Array(4)), ftyp))).toBe(false);
    expect(isMp4(new Uint8Array(4))).toBe(false);
    expect(mp4DurationMs(cat(ftyp, box('free', new Uint8Array(30)), box('moov', cat(box('trak', new Uint8Array(8)), mvhd(90_000, 90_000 * 12)))))).toBe(12_000);
    expect(mp4DurationMs(cat(ftyp, box('moov', mvhd(48_000, 48_000 * 31, true))))).toBe(31_000);
  });
  it('null when moov is not in the bytes read (moov at the end) or is cut short', () => {
    const tail = cat(ftyp, box('mdat', new Uint8Array(0), 1 << 20)); // mdat claims 1 MB the sniff does not have
    expect(mp4DurationMs(tail)).toBeNull();
    expect(mp4DurationMs(cat(ftyp, box('moov', mvhd(1000, 5000)).slice(0, 40)))).toBeNull();
    expect(mp4DurationMs(cat(ftyp, box('moov', mvhd(0, 5000))))).toBeNull(); // timescale 0
  });
});

describe('doc refs', () => {
  const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
  const el = (id: string, src: string): VideoElement => ({ id, type: 'video', src, poster: '', fit: 'cover', radius: 16, borderW: 0, borderC: '#fff', autoplay: 'visible', loop: true, x: 0, y: 0, w: 400, h: 225, rot: 0, opacity: 1, anim: 'none' });
  const doc = () => { const d = parseDoc(JSON.parse(readFileSync(new URL('../fixtures/playroom-default.json', import.meta.url), 'utf8'))); d.pages[0]!.elements.push(el('a', `video:${A}`), el('e', '')); d.cover.elements.push(el('b', `video:${B}`)); return d; };
  it('videoIds / keepVideos (the same object when nothing goes; empty frames stay)', () => {
    const d = doc();
    expect(videoIds(d).sort()).toEqual([A, B]);
    expect(keepVideos(d, () => true)).toBe(d);
    const k = keepVideos(d, id => id === A);
    expect(videoIds(k)).toEqual([A]);
    expect(k.pages[0]!.elements.some(e => e.id === 'e')).toBe(true);
    expect(d.cover.elements.some(e => e.id === 'b')).toBe(true); // input untouched
  });
  it('old docs parse unchanged; a video element round-trips through the schema', () => {
    const d = doc(), p = parseDoc(JSON.parse(JSON.stringify(d)));
    expect(p.pages[0]!.elements.find(e => e.id === 'a')).toMatchObject({ type: 'video', src: `video:${A}`, radius: 16 });
    // a 21a element (no framing / playback fields) gets the 21b defaults
    const old = parseDoc({ ...JSON.parse(JSON.stringify(d)), cover: { ...d.cover, elements: [{ id: 'o', type: 'video', src: `video:${A}`, poster: '', radius: 4, x: 0, y: 0, w: 10, h: 10 }] } });
    expect(old.cover.elements[0]).toMatchObject({ fit: 'cover', borderW: 0, autoplay: 'visible', loop: true });
  });
  it('autoplay: the first visible clip in reading order, left page first; click-only, empty and hidden clips never autoplay', () => {
    const at = (id: string, x: number, y: number, o: Partial<VideoElement> = {}) => ({ ...el(id, `video:${A}`), x, y, ...o });
    const L = { id: 'L', title: '', bg: { type: 'color' as const, color: '#fff' }, elements: [at('click', 0, 0, { autoplay: 'click' }), at('hid', 0, 0, { hidden: true }), at('empty', 0, 0, { src: '' })] };
    const R = { id: 'R', title: '', bg: L.bg, elements: [at('low', 0, 400), at('right', 500, 0), at('left', 0, 5)] };
    expect(autoplayVideo([L, R])).toMatchObject({ surf: 'R', el: { id: 'left' } });
    expect(autoplayVideo([{ ...R, elements: [at('first', 0, 0)] }, R])?.el.id).toBe('first');
    expect(autoplayVideo([L, undefined])).toBeNull();
    expect(videoTarget({ ...L, elements: [L.elements[0]!] }, 5, 5)?.id).toBe('click'); // a click-only clip still opens on click
    expect(videoTarget(L, 5, 5)).toBeNull(); // the topmost element decides: here the empty frame
    expect(videoTarget({ ...L, elements: [at('e', 0, 0, { src: '' })] }, 5, 5)).toBeNull();
  });
  it('renders the play badge on a frame without a poster, the length badge, and the empty placeholder', () => {
    const d = doc(), surf = { ...d.pages[0]!, elements: [{ ...el('x', `video:${A}`), poster: '', durationMs: 20_000, borderW: 6 }, el('y', '')] };
    expect(() => renderPage(stubCtx(), surf, { theme: getTheme('playroom'), doc: d, assetUrl: r => r, t: 1, playing: false, hint: false, surfId: surf.id })).not.toThrow();
  });
});

describe('plan: convert, keep the original, or explain', () => {
  const src = (o: Partial<SourceInfo> = {}): SourceInfo => ({ bytes: 40 * 2 ** 20, durationMs: 120_000, width: 1920, height: 1080, videoCodec: 'avc', audioCodec: 'aac', fps: 30, ...o });
  const small = src({ bytes: 6 * 2 ** 20, durationMs: 20_000, width: 1280, height: 720 });
  const cases: [string, SourceInfo, { video: boolean; audio: boolean }, string][] = [
    ['encoders → convert (2-minute phone video)', src(), { video: true, audio: true }, 'convert'],
    ['video encoder, silent source, no AAC → convert', src({ audioCodec: null }), { video: true, audio: false }, 'convert'],
    ['no AAC encoder but the source has sound → original if it fits', small, { video: true, audio: false }, 'original'],
    ['no encoders, small mp4/H.264 720p ≤ 30 s → original', small, { video: false, audio: false }, 'original'],
    ['no encoders, HEVC', { ...small, videoCodec: 'hevc' }, { video: false, audio: false }, 'unsupported'],
    ['no encoders, 1080p', { ...small, width: 1920, height: 1080 }, { video: false, audio: false }, 'unsupported'],
    ['no encoders, 31 s', { ...small, durationMs: 31_000 }, { video: false, audio: false }, 'unsupported'],
    ['no encoders, 16 MB', { ...small, bytes: 16 * 2 ** 20 }, { video: false, audio: false }, 'unsupported'],
    ['no encoders, opus audio', { ...small, audioCodec: 'opus' }, { video: false, audio: false }, 'unsupported'],
    ['over 200 MB, even with encoders', src({ bytes: VIDEO_LIMITS.sourceBytes + 1 }), { video: true, audio: true }, 'unsupported'],
    ['undecodable video track', src({ videoCodec: null }), { video: true, audio: true }, 'unsupported'],
  ];
  for (const [name, s, caps, kind] of cases) it(name, () => expect(planVideo(s, caps).kind).toBe(kind));
  it('suggests Chrome/Edge when nothing works', () => expect(planVideo({ ...small, videoCodec: 'vp9' }, { video: false, audio: false })).toEqual({ kind: 'unsupported', reason: NO_ENCODER }));
  it('fitBox: ≤ 1280 × 720 either way round, aspect kept, even, never upscaled', () => {
    expect(fitBox(1920, 1080)).toEqual({ width: 1280, height: 720 });
    expect(fitBox(1080, 1920)).toEqual({ width: 720, height: 1280 });
    expect(fitBox(3840, 2160)).toEqual({ width: 1280, height: 720 });
    expect(fitBox(1440, 1080)).toEqual({ width: 960, height: 720 });
    expect(fitBox(641, 361)).toEqual({ width: 640, height: 360 });
  });
});

describe('playback helpers (21b)', () => {
  it('data saver and 2G get the poster only', () => {
    expect(lowData({ saveData: true })).toBe(true);
    expect(lowData({ effectiveType: 'slow-2g' })).toBe(true);
    expect(lowData({ effectiveType: '2g' })).toBe(true);
    expect(lowData({ effectiveType: '4g' })).toBe(false);
    expect(lowData(undefined)).toBe(false);
  });
  it('signed clip URLs: used until 5 min before expiry; a missing / stale one asks the server at most every 30 s', () => {
    let asked = 0; const u = new VideoUrls(() => { asked++; });
    const id = 'abc', later = new Date(Date.now() + 3600_000).toISOString(), soon = new Date(Date.now() + 60_000).toISOString();
    u.set({ [id]: { url: 'https://b/x.mp4', expiresAt: later } });
    expect(u.url('video:abc')).toBe('https://b/x.mp4'); expect(u.url('asset:abc')).toBe(''); expect(asked).toBe(0);
    u.set({ [id]: { url: 'https://b/old.mp4', expiresAt: soon } });
    expect(u.url('video:abc')).toBe(''); expect(u.url('video:zzz')).toBe(''); expect(asked).toBe(1);
  });
});
