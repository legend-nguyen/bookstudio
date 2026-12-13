import { lazy, Suspense, useEffect } from 'react';
import { Analytics } from '@vercel/analytics/react';
import { SceneCanvas } from './ui/SceneCanvas';
import { FloatingActions } from './ui/ChatWidget';
import { Hero, Hud, Loader, EditPill, SiteNav } from './ui/Chrome';
import { useUi } from './ui/store';
import { Toasts } from './ui/Toasts';
import { AskHost } from './ui/Dialog';
import { RotateGate } from './ui/RotateGate';
import { AccountLayer } from './ui/Account';
import { useAccount } from './ui/auth';
import { SharedDocStore } from './store/SharedDocStore';

const EditorShell = lazy(() => import('./ui/editor/EditorShell'));

export function App() {
  const mode = useUi(s => s.mode), tab = useUi(s => s.tab), store = useAccount(s => s.store), sharedError = useAccount(s => s.sharedError);
  const shared = store instanceof SharedDocStore;
  // legacy CSS switches the chrome on body.edit / body.tab-*
  useEffect(() => { document.body.className = (mode === 'edit' ? 'edit ' : '') + 'tab-' + tab; }, [mode, tab]);
  return (
    <>
      {store && <SceneCanvas store={store}>
        <SiteNav />
        <Hero />
        <Hud />
        <EditPill />
        <FloatingActions />
        <Toasts />
        {mode === 'edit' && <Suspense><EditorShell /></Suspense>}
        {shared ? <footer className="shared-foot">Được chia sẻ bằng <b>Xưởng sách</b></footer> : <AccountLayer />}
      </SceneCanvas>}
      <AskHost />
      <RotateGate />
      {sharedError ? <div className="shared-gone"><p>{sharedError}</p><a className="btn pri" href="/">Về Xưởng sách</a></div> : <Loader />}
      <Analytics />
    </>
  );
}
