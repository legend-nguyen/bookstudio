// Public site chrome: nav, hero, page HUD, edit button, loader.
import { SITE_BRAND } from '@bs/shared';
import { useEffect } from 'react';
import { SharedDocStore } from '../store/SharedDocStore';
import { AccountMenu, ShareButton } from './Account';
import { useAccount } from './auth';
import { LogoMark } from './LogoMark';
import { MusicButton, QualityButton } from './MusicPlayer';
import { SlideshowButton, startSlideshow } from './Slideshow';
import { useDoc, useEngine, useSiteDoc } from './engineContext';
import { useUi } from './store';

export function SiteNav() {
  const engine = useEngine(), s = useSiteDoc().site, brand = SITE_BRAND, ll = brand.startsWith('LL');
  useEffect(() => { document.title = `${brand} — ${s.title} ${s.accent}`; });
  return (
    <header className="nav" id="nav">
      {/* brand starting with "LL": the mark itself spells LL, followed by the rest ("Studio") — no doubled LL */}
      <a className={'logo' + (ll ? ' ll' : '')} href="#" id="home" aria-label={brand} onClick={e => { e.preventDefault(); if (engine.mode === 'view') engine.goTo(0); }}>
        {!ll && <LogoMark />}
        <span id="brand">{ll && <LogoMark tight />}{ll ? brand.slice(2) : brand}</span>
      </a>
      <div className="nav-r">
      <button className="music-btn slide-ic" aria-label="Trình chiếu" title="Trình chiếu (P)" onClick={() => startSlideshow(engine)}>{'▶\uFE0E'}</button>
      <MusicButton />
      <QualityButton />
      {!useShared() && <><ShareButton /><AccountMenu /></>}
      </div>
    </header>
  );
}

export function Hero() {
  const s = useSiteDoc().site;
  const hide = useUi(u => u.spread > 0 && !(u.mode === 'edit' && u.tab === 'site'));
  return (
    <section className={'hero' + (hide ? ' hide' : '')} id="hero">
      <h1 id="heroTitle">{s.title}<br /><em>{s.accent}</em></h1>
      <p id="heroSub">{s.sub}</p>
    </section>
  );
}

export function Hud() {
  const engine = useEngine(), { book } = engine;
  useDoc();
  const s = useUi(u => u.spread);
  const vis = book.visibleSurfaces();
  const lbl = s === 0 ? 'bìa' : s === book.MAXS && vis.length < 2 ? 'hết' : vis.map(v => 'tr.' + String(book.pageIndex(v.id) + 1).padStart(2, '0')).join(' – ');
  return (
    <>
      <div className={'hud' + (s > 0 ? ' show' : '')} id="hud" inert={s === 0}>
        <button id="tocBtn" onClick={() => engine.goTo(engine.spreadOfToc())}>Mục lục</button>
        <button id="prevBtn" aria-label="Trang trước" onClick={() => engine.goTo(book.spread - 1)}>←</button>
        <span className="lbl" id="pageLbl">{lbl}</span>
        <button id="nextBtn" aria-label="Trang sau" onClick={() => engine.goTo(book.spread + 1)}>→</button>
        <SlideshowButton />
        <button id="closeBtn" onClick={() => engine.goTo(0)}>Gấp sách</button>
      </div>
      <div className="hint" id="hint">nhấn · kéo mép trang<span className="kb"> · phím ← →</span></div>
    </>
  );
}

/** Share-link viewer: view mode only, no account chrome. */
const useShared = () => useAccount(s => s.store instanceof SharedDocStore);

export function EditPill() {
  const engine = useEngine();
  return useShared() ? <SlideshowButton className="pill edit-pill" /> : <button className="pill edit-pill" id="editBtn" onClick={() => engine.setMode('edit')}>Chỉnh sửa sách<span className="ic" aria-hidden>✎</span></button>;
}

export function Loader() {
  const ready = useUi(u => u.ready);
  return <div id="loader" className={ready ? 'done' : undefined}>đang mở hộp đồ chơi…</div>;
}
