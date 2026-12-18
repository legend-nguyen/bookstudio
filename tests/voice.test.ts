// Phase 20a voice notes: format pick, peaks / silence trim, limits, document refs, rendering, ducking, click target, slideshow wait.
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AUDIO_LIMITS, letterRefs, limitsOf, mapTracks, parseDoc, quotaError, SLIDESHOW_DEFAULTS, trackLimitError, trackRefs, trackUsage, voiceTarget, VOICE_LIMITS, withoutLetters, type Surface, type TrackRef, type VoiceElement } from '@bs/shared';
import { baseMime, peaks, pickMime, trimBounds } from '../apps/web/src/core/audio/recorder';
import { DUCK, DUCK_S, duckTo } from '../apps/web/src/core/audio/AudioManager';
import { drawVoice } from '../apps/web/src/core/render';
import { BUSY_MS, Slideshow } from '../apps/web/src/core/slideshow';
import { getTheme } from '../apps/web/src/themes';
import { stubCtx } from './stubCtx';

const fixture = () => parseDoc(JSON.parse(readFileSync(new URL('../fixtures/playroom-default.json', import.meta.url), 'utf8')));
const MB = 2 ** 20, L = 'local:11111111-1111-4111-8111-111111111111' as TrackRef, A = 'audio:22222222-2222-4222-8222-222222222222' as TrackRef;
const voice = (o: Partial<VoiceElement> = {}): VoiceElement => ({ id: 'v1', type: 'voice', x: 100, y: 100, w: 340, h: 96, rot: 0, opacity: 1, anim: 'none', src: L, style: 'bubble', color: '#F4C84A', ...o });

describe('recorder helpers', () => {
  it('picks the first supported format: Chrome/Firefox webm, old Firefox ogg, Safari mp4, none', () => {
    const only = (...ok: string[]) => (m: string) => ok.includes(m);
    expect(pickMime(only('audio/webm;codecs=opus', 'audio/mp4'))).toBe('audio/webm;codecs=opus');
    expect(pickMime(only('audio/ogg;codecs=opus'))).toBe('audio/ogg;codecs=opus');
    expect(pickMime(only('audio/mp4'))).toBe('audio/mp4');
    expect(pickMime(only('audio/wav'))).toBeNull();
    expect(baseMime('audio/webm;codecs=opus')).toBe('audio/webm');
    expect(baseMime('audio/mp4')).toBe('audio/mp4');
  });
  it('peaks: 64 values 0–1000, loudest slice = 1000, silence = 0', () => {
    const d = new Float32Array(6400); d[50] = .5; d[6399] = -.25;
    const p = peaks(d);
    expect(p).toHaveLength(64); expect(p[0]).toBe(1000); expect(p[63]).toBe(500); expect(p[30]).toBe(0);
    expect(peaks(new Float32Array(640))).toEqual(Array(64).fill(0));
  });
  it('trimBounds cuts silence below −50 dBFS at both ends, keeping 100 ms around the voice', () => {
    const rate = 1000, d = new Float32Array(3000).fill(.001); // −60 dBFS hiss
    for (let i = 1000; i < 2000; i++) d[i] = .5;
    expect(trimBounds(d, rate)).toEqual({ startMs: 900, endMs: 2100 });
    expect(trimBounds(new Float32Array(3000), rate)).toBeNull();
    d.fill(.5); expect(trimBounds(d, rate)).toEqual({ startMs: 0, endMs: 3000 });
  });
});

describe('limits by kind', () => {
  it('voice: 2 MB / 2 min per clip, music unchanged', () => {
    expect(trackLimitError(2 * MB, 120_000, 'voice')).toBeNull();
    expect(trackLimitError(2 * MB + 1, 1000, 'voice')).toMatch(/2 MB/);
    expect(trackLimitError(1000, 120_001, 'voice')).toMatch(/2 phút/);
    expect(trackLimitError(14 * MB, 300_000)).toBeNull();
    expect(limitsOf('music')).toBe(AUDIO_LIMITS);
  });
  it('voice quota: 50 clips / 30 MB per account, 10 per guest', () => {
    const a = VOICE_LIMITS.account;
    expect(a).toEqual({ count: 50, bytes: 30 * MB }); expect(VOICE_LIMITS.guest.count).toBe(10);
    expect(quotaError({ count: 49, bytes: 29 * MB }, MB, a, 'lời nhắn')).toBeNull();
    expect(quotaError({ count: 50, bytes: 0 }, 1, a, 'lời nhắn')).toMatch(/50 lời nhắn/);
    expect(quotaError({ count: 1, bytes: 29.5 * MB }, MB, a, 'lời nhắn')).toMatch(/30 MB/);
  });
});

describe('document', () => {
  const doc = () => { const d = fixture(); d.pages[1]!.elements.push(voice()); d.cover.elements.push(voice({ id: 'v2', src: A })); return d; };
  it('old fixtures parse; a voice element round-trips; a bad style falls back to bubble', () => {
    const d = parseDoc(JSON.parse(JSON.stringify(doc())));
    expect(d.pages[1]!.elements.at(-1)).toMatchObject({ type: 'voice', src: L, style: 'bubble' });
    const j = JSON.parse(JSON.stringify(doc())); j.pages[1].elements.at(-1).style = 'vinyl';
    expect(parseDoc(j).pages[1]!.elements.at(-1)).toMatchObject({ style: 'bubble' });
    const k = JSON.parse(JSON.stringify(doc())); Object.assign(k.pages[1].elements.at(-1), { label: 'x'.repeat(61), peaks: Array(65).fill(.5) });
    expect(parseDoc(k).pages[1]!.elements.at(-1)).toMatchObject({ label: 'x'.repeat(60), peaks: Array(64).fill(.5) }); // clipped, the doc still opens
  });
  it('a voice wish in the book (msgRef) parses, counts as a letter ref and leaves with its letter', () => {
    const d = fixture(); d.pages[1]!.elements.push(voice({ src: A, msgRef: '7' }));
    expect(parseDoc(JSON.parse(JSON.stringify(d))).pages[1]!.elements.at(-1)).toMatchObject({ msgRef: '7' });
    expect(letterRefs(d).has('7')).toBe(true);
    expect(withoutLetters(d, new Set(['7']))!.pages[1]!.elements.some(e => e.type === 'voice')).toBe(false);
  });
  it('trackRefs / trackUsage see voice clips (cover and pages)', () => {
    const d = doc();
    expect(trackRefs(d).has(L)).toBe(true); expect(trackRefs(d).has(A)).toBe(true);
    expect(trackUsage(d, L)).toEqual(['trang 2']); expect(trackUsage(d, A)).toEqual(['bìa']);
  });
  it('guest → account rewrites voice srcs; null (deleted / not shareable) removes the element; unchanged = same object', () => {
    const d = doc(), m = mapTracks(d, r => (r === L ? A : r));
    expect(m.pages[1]!.elements.at(-1)).toMatchObject({ src: A });
    expect(d.pages[1]!.elements.at(-1)).toMatchObject({ src: L }); // input untouched
    const gone = mapTracks(d, r => (r === A ? null : r));
    expect(gone.cover.elements.some(e => e.id === 'v2')).toBe(false);
    expect(mapTracks(d, r => r)).toBe(d);
  });
  it('a click on a voice note is a play target (not a page turn); hidden, linked or unrecorded ones are not', () => {
    const surf = (e: VoiceElement) => ({ id: 'p', title: '', bg: { type: 'color', color: '#fff' }, elements: [e] }) as unknown as Surface, s = surf(voice());
    expect(voiceTarget(s, 150, 150)?.id).toBe('v1');
    expect(voiceTarget(s, 600, 500)).toBeNull();
    expect(voiceTarget(surf(voice({ src: '' })), 150, 150)).toBeNull();
    expect(voiceTarget(surf(voice({ hidden: true })), 150, 150)).toBeNull();
    expect(voiceTarget(surf(voice({ href: '#next' })), 150, 150)).toBeNull();
  });
});

it.each(['bubble', 'cassette', 'minimal'] as const)('draws the %s style: 64 waveform bars, the played part solid', style => {
  const c = stubCtx(), bars: number[] = [];
  (c as unknown as { fillRect: () => void }).fillRect = () => { bars.push(c.globalAlpha); };
  const el = voice({ style, peaks: Array.from({ length: 64 }, (_, i) => i * 15), durationMs: 42_000, label: 'Lời chúc' });
  drawVoice(c, el, { theme: getTheme('playroom'), voice: { id: 'v1', p: .25 } });
  const wave = bars.slice(-64);
  expect(wave.filter(a => a === 1)).toHaveLength(16);
  expect(wave.filter(a => a < 1)).toHaveLength(48);
  bars.length = 0; drawVoice(c, el, { theme: getTheme('playroom') });
  expect(bars.slice(-64).every(a => a < 1)).toBe(true);
});

it('ducking: music ramps to 20 % over 300 ms from where it is, and back to 1', () => {
  const calls: unknown[][] = [];
  const p = { value: .9, cancelScheduledValues: (t: number) => { calls.push(['cancel', t]); return p; }, setValueAtTime: (v: number, t: number) => { calls.push(['set', v, t]); return p; }, linearRampToValueAtTime: (v: number, t: number) => { calls.push(['ramp', v, t]); return p; } };
  duckTo(p as unknown as AudioParam, DUCK, 10);
  expect(calls).toEqual([['cancel', 10], ['set', .9, 10], ['ramp', .2, 10 + DUCK_S]]);
  expect(DUCK_S).toBe(.3);
  calls.length = 0; p.value = .2; duckTo(p as unknown as AudioParam, 1, 20);
  expect(calls.at(-1)).toEqual(['ramp', 1, 20.3]);
});

describe('slideshow waits for a playing voice note', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });
  it('the turn is held while busy, then happens', () => {
    const h = { spread: 1, busy: true, turns: [] as number[] };
    const s = new Slideshow({ spread: () => h.spread, maxSpread: () => 3, goTo: n => { h.spread = n; h.turns.push(n); }, dwell: () => 2, settings: () => ({ ...SLIDESHOW_DEFAULTS, startFromCover: false }), busy: () => h.busy }, () => {});
    s.start(); vi.advanceTimersByTime(2000 + BUSY_MS * 8);
    expect(h.turns).toEqual([]);
    h.busy = false; vi.advanceTimersByTime(BUSY_MS);
    expect(h.turns).toEqual([2]);
  });
});
