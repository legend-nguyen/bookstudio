// Discrete UI state, fed by engine events (never per-frame values).
import { create } from 'zustand';
import type { AudioState } from '../core/audio/AudioManager';
import type { Engine, EngineEvents, Mode, SaveStatus, Sel, Tab, UploadJob } from '../core/engine';

export interface UiState {
  ready: boolean; spread: number; docVersion: number; saveStatus: SaveStatus;
  mode: Mode; tab: Tab; selection: Sel; inline: string | null; chatOpen: boolean; toySel: string | null; siteRev: number; audio: AudioState; uploads: UploadJob[];
  quality: EngineEvents['quality']; qualityOpen: boolean;
}
export const useUi = create<UiState>(() => ({
  ready: false, spread: 0, docVersion: 0, saveStatus: 'idle', mode: 'view', tab: 'page', selection: { surf: null, id: null }, inline: null, chatOpen: false, toySel: null, siteRev: 0,
  audio: { playing: false, ref: null, title: '', artist: '', generated: false, muted: false, volume: 1 }, uploads: [],
  quality: { level: 0, auto: true }, qualityOpen: false,
}));

/** Subscribes the store to an engine; returns the unsubscribe. */
export function bindEngine(engine: Engine) {
  const map: { [K in keyof EngineEvents]: (v: EngineEvents[K]) => Partial<UiState> } = {
    spread: spread => ({ spread }), docVersion: docVersion => ({ docVersion }), saveStatus: saveStatus => ({ saveStatus }),
    mode: mode => ({ mode }), tab: tab => ({ tab }), selection: selection => ({ selection }), chat: chatOpen => ({ chatOpen }), inline: inline => ({ inline }), toy: toySel => ({ toySel }), site: siteRev => ({ siteRev }), audio: audio => ({ audio }), uploads: uploads => ({ uploads }), quality: quality => ({ quality }),
    toast: () => ({}), // shown by <Toasts>, not stored
  };
  const sub = <K extends keyof EngineEvents>(k: K) => engine.on(k, v => useUi.setState(map[k](v)));
  const offs = (Object.keys(map) as (keyof EngineEvents)[]).map(sub);
  return () => offs.forEach(off => off());
}
