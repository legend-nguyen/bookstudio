import { createContext, useContext } from 'react';
import type { Engine } from '../core/engine';
import { useUi } from './store';

export const EngineContext = createContext<Engine | null>(null);
export function useEngine() {
  const e = useContext(EngineContext);
  if (!e) throw new Error('useEngine outside <SceneCanvas>');
  return e;
}
/** The mutable doc; the component re-renders on every doc version. */
export function useDoc() {
  useUi(s => s.docVersion);
  return useEngine().doc;
}
/** useDoc + live site / chat edits (typing in the Website tab before the commit). */
export function useSiteDoc() {
  useUi(s => s.siteRev);
  return useDoc();
}
