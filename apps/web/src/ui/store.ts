// Discrete UI state, fed by engine events (never per-frame values).
import { create } from 'zustand';
import type { AudioState } from '../core/audio/AudioManager';
import type { SlideState } from '../core/slideshow';
import type { Engine, EngineEvents, Mode, SaveStatus, Sel, Tab, UploadJob } from '../core/engine';

export interface UiState {
  ready: boolean; spread: number; docVersion: number; saveStatus: SaveStatus;
  mode: Mode; tab: Tab; selection: Sel; inline: string | null; cropping: string | null; chatOpen: boolean; toySel: string | null; siteRev: number; audio: AudioState; uploads: UploadJob[];
  quality: EngineEvents['quality']; qualityOpen: boolean; slide: SlideState; lightbox: string | null;
  /** Voice element whose recorder dialog is open (phase 20a); set by the editor, not an engine event. */
  recorder: string | null;
  /** Active full-screen overlays (<Dialog>, portrait <RotateGate>): pauses the 3D WebGL loop underneath. */
  overlays: number;
}
export const useUi = create<UiState>(() => ({
  ready: false, spread: 0, docVersion: 0, saveStatus: 'idle', mode: 'view', tab: 'page', selection: { surf: null, id: null }, inline: null, cropping: null, chatOpen: false, toySel: null, siteRev: 0,
  audio: { playing: false, ref: null, title: '', artist: '', generated: false, muted: false, volume: 1 }, uploads: [],
  quality: { level: 0, auto: true }, qualityOpen: false, slide: { on: false, playing: false, ended: false, speed: 1 }, lightbox: null, recorder: null, overlays: 0,
}));

/** Holds one overlay pause token until the returned cleanup runs (safe when dialogs stack or outlive a book switch). */
export function holdOverlay() {
  useUi.setState(s => ({ overlays: s.overlays + 1 }));
  let held = true;
  return () => { if (held) { held = false; useUi.setState(s => ({ overlays: Math.max(0, s.overlays - 1) })); } };
}

/** Subscribes the store to an engine; returns the unsubscribe. */
export function bindEngine(engine: Engine) {
  const map: { [K in keyof EngineEvents]: (v: EngineEvents[K]) => Partial<UiState> } = {
    spread: spread => ({ spread }), docVersion: docVersion => ({ docVersion }), saveStatus: saveStatus => ({ saveStatus }),
    mode: mode => ({ mode }), tab: tab => ({ tab }), selection: selection => ({ selection }), chat: chatOpen => ({ chatOpen }), inline: inline => ({ inline }), cropping: cropping => ({ cropping }), toy: toySel => ({ toySel }), site: siteRev => ({ siteRev }), audio: audio => ({ audio }), uploads: uploads => ({ uploads }), quality: quality => ({ quality }), slideshow: slide => ({ slide }), lightbox: lightbox => ({ lightbox }),
    toast: () => ({}), // shown by <Toasts>, not stored
  };
  const sub = <K extends keyof EngineEvents>(k: K) => engine.on(k, v => useUi.setState(map[k](v)));
  const offs = (Object.keys(map) as (keyof EngineEvents)[]).map(sub);
  return () => offs.forEach(off => off());
}
