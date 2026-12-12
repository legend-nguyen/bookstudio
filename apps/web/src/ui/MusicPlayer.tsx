// ♪ mini player in the nav (view mode and share viewer): what plays, ⏮ ▶/❚❚ ⏭, mute, the visitor's own volume (kept per device).
import { useState } from 'react';
import { useEngine } from './engineContext';
import { useUi } from './store';

export function MusicButton() {
  const audio = useEngine().audio, a = useUi(u => u.audio), [open, setOpen] = useState(false);
  return (
    <div className="acct music" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }} onKeyDown={e => { if (e.key === 'Escape') setOpen(false); }}>
      <button className={'music-btn' + (a.playing ? ' on' : '')} aria-label="Nhạc nền" aria-haspopup="dialog" aria-expanded={open} onClick={() => { audio.unlock(); setOpen(!open); }}>♪</button>
      {open && (
        <div className="acct-menu music-pop" role="dialog" aria-label="Trình phát nhạc">
          <div className="acct-who"><b>{a.title || 'Chưa có bài nhạc'}</b>{a.artist && <small>{a.artist}</small>}</div>
          <div className="mctl">
            <button aria-label="Bài trước" onClick={() => audio.skip(-1)}>⏮</button>
            <button aria-label={a.playing ? 'Tạm dừng nhạc' : 'Phát nhạc'} onClick={() => audio.setPlaying(!a.playing)}>{a.playing ? '❚❚' : '▶'}</button>
            <button aria-label="Bài tiếp theo" onClick={() => audio.skip(1)}>⏭</button>
            <button aria-label="Tắt tiếng" aria-pressed={a.muted} onClick={() => audio.setMuted(!a.muted)}>{a.muted ? '🔇' : '🔊'}</button>
          </div>
          <input type="range" min={0} max={1} step={.05} defaultValue={a.volume} aria-label="Âm lượng" onChange={e => audio.setVolume(+e.target.value)} />
        </div>
      )}
    </div>
  );
}
