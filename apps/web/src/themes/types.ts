// The theme contract (legacy/src/themes/index.js). Everything theme-specific lives in a Theme object.
import type * as THREE from 'three';
import type { Doc, ToyProps } from '@bs/shared';
import type { Ctx2D } from '../core/canvas';

export interface Palette { ink: string; inkSoft: string; cream: string; wood: string; red: string; blue: string; yellow: string; green: string; purple: string; dots: string[] }
export interface ThemeUi { accent: string; accentInk: string; glass: string; ink: string }
export interface Environment {
  floor: THREE.Mesh;
  setSun(az?: number, el?: number, intensity?: number): void;
  update(dt: number, elapsed: number, paused: boolean, motes: boolean): void;
  dispose(): void;
}
/** [key, label, 'color' | 'text'] or [key, label, 'range', min, max, step]. */
export type ToyField<K extends string = string> = [K, string, 'color' | 'text'] | [K, string, 'range', number, number, number];
/** Continuous rotation (`speed` rad/s); with `amp` it rocks instead: rotation = sin(time · speed) · amp. */
export interface Spinner { obj: THREE.Object3D; axis: 'x' | 'y' | 'z'; speed: number; amp?: number }
export interface ToyDef<P extends ToyProps = ToyProps> {
  label: string; icon: string; props: P; fields: ToyField[];
  /** May set group.userData.spinners: Spinner[] for continuous motion. Method syntax on purpose (bivariant props). */
  build(p: P): THREE.Group;
}
export interface BackgroundDef { label: string; draw(c: Ctx2D, w: number, h: number, t: number): void }
/** Arts are drawn at design size 980×596; the renderer scales them to the box. */
export interface ArtDef { label: string; draw(c: Ctx2D, w: number, h: number, t: number): void }
export interface StickerDef { label: string; draw(c: Ctx2D, w: number, h: number, a: string, b: string | undefined, t: number): void }

export interface ThemeMeta { key: string; name: string; tagline: string; preview: string[] }
export interface Theme extends ThemeMeta {
  comingSoon?: false;
  palette: Palette; swatches: string[]; ui: ThemeUi;
  camera: { overviewEl: number; openEl: number };
  buildEnvironment(scene: THREE.Scene, renderer: THREE.WebGLRenderer): Environment;
  /** Must include 'paper' and 'endpaper'. */
  backgrounds: Record<string, BackgroundDef>;
  arts: Record<string, ArtDef>;
  stickers: Record<string, StickerDef>;
  toys: Record<string, ToyDef>;
  defaultDoc(theme: Theme): Doc;
  defaultToys(): Doc['toys'];
  /** Playroom asset names used by the shared page templates → this theme's own (templates.ts applies it). */
  alias?: { bg?: Record<string, string>; art?: Record<string, string>; sticker?: Record<string, string> };
  randomSpot(): [number, number];
}
export type ComingSoonTheme = ThemeMeta & { comingSoon: true };
