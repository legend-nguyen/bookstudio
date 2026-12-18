// What a TrackRef plays and how the player labels it. Uploads (audio:/local:, phase 14b) come from the account's or the
// device's library (store/audioLibrary fills `setUserTracks`); their bytes are fetched through DocStore.trackSource.
import { isUpload, type TrackRef, type TrackSource, type UserTrack } from '@bs/shared';
import { THEMES } from '../../themes';
import type { ThemeInfo, ThemeTrack } from '../../themes/types';
import type { GenTrack } from './synth';

export type TrackInfo = { ref: TrackRef; title: string; artist: string; theme?: ThemeInfo } & ({ kind: 'gen'; make: () => GenTrack } | { kind: 'file'; file: ThemeTrack } | { kind: 'user'; user: UserTrack | null });

export const themeTracks = (th: ThemeInfo): TrackInfo[] => [
  ...th.music.tracks.map(file => ({ ref: `theme:${th.key}/${file.id}` as const, title: file.title, artist: file.artist, theme: th, kind: 'file' as const, file })),
  ...Object.entries(th.music.gen).map(([name, make]) => ({ ref: `gen:${name}` as const, title: `Nhạc tạo tự động · ${th.name}`, artist: '', theme: th, kind: 'gen' as const, make })),
];

/* ---------- the user's own songs: the library list, plus titles learnt from a source (a share viewer has no list) ---------- */
let user: UserTrack[] = [];
const learnt = new Map<TrackRef, Pick<TrackSource, 'title' | 'artist'>>(), subs = new Set<() => void>();
const changed = () => subs.forEach(f => f());
export const userTracks = () => user;
export const setUserTracks = (ts: UserTrack[]) => { user = ts; changed(); };
export const subscribeUserTracks = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const learnTrack = (ref: TrackRef, s: TrackSource) => { learnt.set(ref, { title: s.title, artist: s.artist }); changed(); };
const userInfo = (t: UserTrack): TrackInfo => ({ ref: t.ref, title: t.title, artist: t.artist ?? '', kind: 'user', user: t });

export const allTracks = (): TrackInfo[] => [...Object.values(THEMES).flatMap(t => t.comingSoon ? [] : themeTracks(t)), ...user.map(userInfo)];
export function trackInfo(ref: string): TrackInfo | null {
  const t = allTracks().find(t => t.ref === ref); if (t || !isUpload(ref)) return t ?? null;
  const l = learnt.get(ref as TrackRef);
  return { ref: ref as TrackRef, title: l?.title ?? 'Bài nhạc đã tải lên', artist: l?.artist ?? '', kind: 'user', user: null };
}
