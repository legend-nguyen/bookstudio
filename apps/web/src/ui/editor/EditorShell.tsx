// Edit mode chrome: top bar, side panels, stage overlay, pager. Lazy-loaded: view mode never downloads it.
import { useEffect, useReducer, useState } from 'react';
import { EditorController } from '../../core/editing/controller';
import type { Tab } from '../../core/engine';
import { AccountMenu } from '../Account';
import { useAccount } from '../auth';
import { useDoc, useEngine } from '../engineContext';
import { LogoMark } from '../LogoMark';
import { useUi } from '../store';
import { CtlContext, useCtl } from './fields';
import { Inspector } from './Inspector';
import { SceneInspector, SceneToolbox } from './ScenePanels';
import { SiteInspector, SiteToolbox } from './SitePanels';
import { SoundInspector, SoundToolbox } from './SoundPanels';
import { StageLayer } from './Stage';
import { Toolbox } from './Toolbox';
import { VoiceRecorderHost } from './VoiceRecorder';

const SAVE_TEXT = { idle: 'Đã lưu', saving: 'Đang lưu…', saved: 'Đã lưu ✓', error: 'Lỗi lưu – thử lại', offline: 'Ngoại tuyến – sẽ lưu khi có mạng' } as const;
const TABS: [Tab, string, string][] = [['page', '📖', 'Trang sách'], ['scene', '🧸', 'Cảnh 3D'], ['site', '🌐', 'Website & chủ đề'], ['sound', '🎵', 'Âm thanh']];

export default function EditorShell() {
  const engine = useEngine(), [ctl] = useState(() => new EditorController(engine));
  useEffect(() => ctl.attach(), [ctl]);
  useShortcuts(ctl);
  const tab = useUi(s => s.tab);
  return (
    <CtlContext.Provider value={ctl}>
      <TopBar />
      {tab === 'page' ? <><Toolbox /><Inspector /></> : tab === 'scene' ? <><SceneToolbox /><SceneInspector /></> : tab === 'sound' ? <><SoundToolbox /><SoundInspector /></> : <><SiteToolbox /><SiteInspector /></>}
      <StageLayer />
      <VoiceRecorderHost />
      <Pager />
      <div className="scene-hint">Kéo đồ chơi để di chuyển (hướng kéo: bảng phải) · Shift + lăn chuột để xoay · Delete để xoá</div>
      <div className="narrow-note" role="alert"><span className="big">💻</span>Màn hình hơi hẹp — hãy xoay ngang máy hoặc dùng máy tính để chỉnh sửa<button className="btn pri" onClick={() => ctl.exit()}>Xem thử ✓</button></div>
    </CtlContext.Provider>
  );
}

/** One keydown handler for every editor shortcut; typing targets keep their keys. */
function useShortcuts(ctl: EditorController) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as Element | null;
      if (t?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable=false])')) return;
      if ((e.key === 'Enter' || e.key === ' ') && t?.closest?.('button,[role=button]')) return; // activates the focused button
      ctl.key(e);
    };
    addEventListener('keydown', on); return () => removeEventListener('keydown', on);
  }, [ctl]);
}

function TopBar() {
  const engine = useEngine(), ctl = useCtl(), { book, history } = engine;
  useDoc();
  const tab = useUi(s => s.tab), save = useUi(s => s.saveStatus), [, bump] = useReducer((n: number) => n + 1, 0);
  return (
    <div className="ebar" id="ebar">
      <div className="ebar-l"><LogoMark /><b>Xưởng sách</b></div>
      <nav className="tabs" id="tabs">{TABS.map(([t, ic, l]) => <button key={t} data-tab={t} className={t === tab ? 'on' : ''} title={l} aria-label={l} onClick={() => ctl.setTab(t)}>{ic}<span className="tl"> {l}</span></button>)}
        <button data-tab="templates" title="Mẫu sách — bắt đầu từ mẫu của chủ đề này" aria-label="Mẫu sách" onClick={() => useAccount.setState({ panel: 'templates' })}>📚<span className="tl"> Mẫu sách</span></button></nav>
      <div className="ebar-r">
        <button className="ib" id="undoBtn" title="Hoàn tác (Ctrl+Z)" aria-label="Hoàn tác" disabled={!history.canUndo} onClick={() => ctl.undo()}>↶</button>
        <button className="ib" id="redoBtn" title="Làm lại (Ctrl+Y)" aria-label="Làm lại" disabled={!history.canRedo} onClick={() => ctl.redo()}>↷</button>
        <button className={'ib tog' + (book.playAll ? ' on' : '')} id="animBtn" title="Chạy hiệu ứng trên trang" aria-label="Chạy hiệu ứng trên trang" aria-pressed={book.playAll} style={tab === 'page' ? undefined : { display: 'none' }}
          onClick={() => { ctl.togglePlayAll(); bump(); }}>▶</button>
        <span className="save" id="saveState" role={save === 'error' ? 'button' : undefined} tabIndex={save === 'error' ? 0 : undefined}
          onClick={save === 'error' ? () => engine.saveSoon() : undefined}>{SAVE_TEXT[save]}</span>
        <AccountMenu />
        <button className="done" id="doneBtn" onClick={() => ctl.exit()}>Xem thử<span className="ic" aria-hidden>↗</span></button>
      </div>
    </div>
  );
}

function Pager() {
  const engine = useEngine(), ctl = useCtl(), { book } = engine;
  useDoc(); useUi(s => s.spread);
  const vis = book.visibleSurfaces();
  return (
    <div className="epager" id="epager">
      <button id="epPrev" aria-label="Trang trước" disabled={book.spread === 0} onClick={() => engine.goTo(book.spread - 1)}>←</button>
      <span id="epLbl">{book.spread === 0 ? 'Bìa sách' : vis.map(v => { const p = engine.doc.pages.find(p => p.id === v.id); return 'Trang ' + (book.pageIndex(v.id) + 1) + (p?.shareHidden ? ' 🔒' : '') + (p?.music ? ' ♪' : ''); }).join(' · ')}</span>
      <button id="epNext" aria-label="Trang sau" disabled={book.spread >= book.MAXS} onClick={() => engine.goTo(book.spread + 1)}>→</button>
      <i /><button id="epAdd" className="add" onClick={() => ctl.addPage('blank')}>＋ Thêm trang</button>
    </div>
  );
}
