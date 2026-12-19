// Hands-free playback (phase 18): close → open the cover → wait on each spread → turn → close at the end (or loop).
// Plain timers, no DOM: the engine is the host; fullscreen, wake lock and the controls live in ui/Slideshow.tsx.
import type { SlideshowSettings } from '@bs/shared';

export interface SlideHost {
  spread(): number; maxSpread(): number; goTo(s: number): void;
  /** Seconds open spread `s` stays (book / page times, animation floor), at 1× speed. */
  dwell(s: number): number;
  settings(): SlideshowSettings;
  /** Something on the spread still plays (a voice note, phase 20a): the turn waits for it. */
  busy?(): boolean;
}
export interface SlideState { on: boolean; playing: boolean; ended: boolean; speed: number }
export const SPEEDS = [.5, 1, 1.5, 2] as const;
/** The closed cover before it opens; per leaf still closing add LEAF_MS (Book.goTo staggers turns by .13 s). */
export const COVER_MS = 1500, LEAF_MS = 130;
/** A manual turn (← →, click) holds the show this long, or the page's own time if that is longer. */
export const MANUAL_MS = 10_000;
/** How often a show held by a playing voice note checks again. */
export const BUSY_MS = 250;
/** Animated pages stay at least one loop of the longest built-in animation (spin ≈ 3.9 s). */
export const ANIM_LOOP_S = 4;

/** Ken-Burns-like drift of the open framing at `t` seconds: distance factor k ≥ 1.015 (only ever zooms out, so the pages are
 *  never cropped) and a sideways shift smaller than the margin that zoom-out adds. */
export function drift(t: number) {
  const a = t * Math.PI * 2 / 24;
  return { k: 1.04 + .025 * Math.sin(a * .8), dx: .02 * Math.sin(a), dz: .012 * Math.cos(a * .7) };
}
/** prefers-reduced-motion turns the drift off. */
export const cameraMotion = (s: SlideshowSettings, reduced: boolean) => (reduced ? 'none' : s.cameraMotion);

export class Slideshow {
  state: SlideState = { on: false, playing: false, ended: false, speed: 1 };
  private timer: ReturnType<typeof setTimeout> | undefined; private due = 0; private left = 0;

  constructor(private host: SlideHost, private onState: (s: SlideState) => void) {}

  start() {
    const h = this.host, s = h.spread();
    this.set({ on: true, playing: true, ended: false });
    if (h.settings().startFromCover && s > 0) { h.goTo(0); this.wait(COVER_MS + s * LEAF_MS); }
    else if (s) this.wait(this.dwellMs(s));
    else if (h.maxSpread() > 0) { h.goTo(1); this.wait(this.dwellMs(1)); } // the cover is already on screen: opening it is the visible answer to the click
    else this.wait(COVER_MS);
  }
  stop() { this.clear(); if (this.state.on) this.set({ on: false, playing: false, ended: false }); }
  pause() { if (!this.state.playing) return; this.left = Math.max(0, this.due - Date.now()); this.clear(); this.set({ playing: false }); }
  resume() { if (!this.state.on || this.state.playing) return; if (this.state.ended) { this.start(); return; } this.set({ playing: true }); this.wait(this.left); }
  toggle() { if (this.state.playing) this.pause(); else this.resume(); }
  /** Manual previous / next: turns now, then holds MANUAL_MS before playing on (a paused show stays paused). */
  nudge(dir: 1 | -1) {
    if (!this.state.on) return;
    const h = this.host, to = Math.min(Math.max(h.spread() + dir, 0), h.maxSpread()); h.goTo(to);
    const ms = Math.max(MANUAL_MS, to ? this.dwellMs(to) : COVER_MS);
    if (this.state.ended) this.set({ ended: false, playing: true });
    if (this.state.playing) this.wait(ms); else this.left = ms;
  }
  setSpeed(x: number) {
    const old = this.state.speed; if (x === old) return;
    this.set({ speed: x });
    if (this.state.playing) this.wait(Math.max(0, this.due - Date.now()) * old / x); else this.left = this.left * old / x;
  }

  private step = () => {
    const h = this.host, s = h.spread(), max = h.maxSpread();
    if (h.busy?.()) { this.wait(BUSY_MS); return; }
    if (s < max) { h.goTo(s + 1); this.wait(this.dwellMs(s + 1)); return; }
    h.goTo(0);
    if (h.settings().loop) this.wait(COVER_MS + s * LEAF_MS);
    else { this.clear(); this.set({ playing: false, ended: true }); }
  };
  private dwellMs(s: number) { return this.host.dwell(s) * 1000 / this.state.speed; }
  private wait(ms: number) { this.clear(); this.due = Date.now() + ms; this.timer = setTimeout(this.step, ms); }
  private clear() { clearTimeout(this.timer); this.timer = undefined; }
  private set(p: Partial<SlideState>) { this.state = { ...this.state, ...p }; this.onState(this.state); }
}
