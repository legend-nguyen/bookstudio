// The like heart beside the chat launcher (phase 10b): interactive on a share link, the count only for the owner.
// Lazy-loaded: guests with a local book never fetch this module.
import type { LikeState } from '@bs/shared';
import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ApiError } from '../store/api';
import { useDoc, useEngine } from './engineContext';

/** SharedDocStore (may like) or CloudDocStore (owner: count only, no setLike). */
export interface Likeable {
  getLike(fresh?: boolean): Promise<LikeState>;
  setLike?(liked: boolean): Promise<Pick<LikeState, 'count' | 'liked'>>;
}

const fmt = new Intl.NumberFormat('vi-VN', { notation: 'compact' });
const SETTLE_MS = 400;
const HEART = 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z';

export default function LikeButton({ store }: { store: Likeable }) {
  const engine = useEngine(), theme = (useDoc(), engine.theme); // re-render on a theme switch (Website & chủ đề preview)
  const [st, setSt] = useState<LikeState | null>(null), [burst, setBurst] = useState(0);
  const server = useRef<LikeState | null>(null), timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined), queue = useRef(Promise.resolve());

  useEffect(() => {
    let alive = true;
    const load = (fresh?: boolean) => store.getLike(fresh).then(s => { if (alive) { server.current = s; setSt(s); } }, () => undefined);
    void load();
    // a Google login (popup or another tab) changes who is liking: ask the server again
    const ch = new BroadcastChannel('bs-auth'); ch.onmessage = () => void load(true);
    return () => { alive = false; ch.close(); clearTimeout(timer.current); };
  }, [store]);

  /** Sends the final desired state, one request at a time; nothing when the server already has it. */
  const send = (liked: boolean) => {
    queue.current = queue.current.then(async () => {
      const base = server.current;
      if (!base || base.liked === liked || !store.setLike) return;
      try {
        server.current = { ...base, ...await store.setLike(liked) };
        if (!timer.current) setSt(server.current); // a newer click is still settling: keep showing it
      } catch (e) {
        clearTimeout(timer.current); timer.current = undefined;
        setSt(server.current);
        engine.toast(!(e instanceof ApiError) ? 'Chưa lưu được lượt thích, kiểm tra mạng' : e.status === 429 ? 'Bạn thao tác hơi nhanh, thử lại sau nhé' : e.message);
      }
    });
  };
  const click = () => {
    if (!st?.canToggle) return;
    const liked = !st.liked;
    setSt({ ...st, liked, count: Math.max(0, st.count + (liked ? 1 : -1)) });
    if (liked) setBurst(b => b + 1);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { timer.current = undefined; send(liked); }, SETTLE_MS);
  };

  if (!st) return null;
  const pop = burst > 0 && st.liked;
  const title = st.reason === 'owner' ? 'Lượt yêu thích sách của bạn'
    : st.reason === 'liked-with-account' ? 'Bạn đã thích bằng tài khoản, hãy đăng nhập để thay đổi' : st.liked ? 'Bỏ thích' : 'Yêu thích';
  return (
    <button type="button" className={'like' + (st.liked ? ' on' : '')} style={{ '--heart': theme.palette.red || theme.ui.accent } as CSSProperties}
      aria-pressed={st.liked} aria-disabled={!st.canToggle || undefined} aria-label={`Yêu thích · ${st.count.toLocaleString('vi-VN')} lượt`} title={title} onClick={click}>
      <span className="heart" key={burst} data-pop={pop ? '' : undefined}>
        <svg viewBox="0 0 24 24" aria-hidden><path d={HEART} /></svg>
        {pop && Array.from({ length: 6 }, (_, i) => <i key={i} style={{ '--a': `${i * 60}deg` } as CSSProperties} />)}
      </span>
      {st.count > 0 && <span className="count" aria-hidden>{fmt.format(st.count)}</span>}
    </button>
  );
}
