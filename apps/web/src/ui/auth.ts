// Who is signed in and which DocStore the engine uses: guest = IndexedDbDocStore, user = CloudDocStore(bookId).
import { mapTracks, parseDoc, type DocStore, type LikeState, type TrackRef } from '@bs/shared';
import { create } from 'zustand';
import { getTheme } from '../themes';
import { ApiError, api } from '../store/api';
import { cloudAudio, forgetLocal, localAudio, moveLocalToCloud } from '../store/audioLibrary';
import { CloudDocStore, clearGuest, guestForImport, wipeUserCache, type ConflictChoice } from '../store/CloudDocStore';
import { hasGuestDoc, IndexedDbDocStore } from '../store/IndexedDbDocStore';
import type { UrlMap } from '../store/assetUrls';
import { SharedDocStore, type MailboxInfo } from '../store/SharedDocStore';
import { ask } from './ask';

export interface User { id: string; email: string; name: string | null; avatarUrl: string | null }
export interface BookMeta { id: string; title: string; themeKey: string; version: number; updatedAt: string; shared: boolean; likeCount: number; unreadCount: number; pendingCount: number }

interface AccountState {
  user: User | null;
  /** null until /api/me has answered (and after logout, until the reload). */
  store: DocStore | null;
  bookId: string | null;
  panel: 'shelf' | 'history' | 'mailbox' | null;
  /** Set while the 409 dialog is open: call with the user's choice. */
  conflict: ((c: ConflictChoice) => void) | null;
  /** This device has a guest book that can still be uploaded. */
  hasGuest: boolean;
  /** Ask once per user whether to upload it. */
  guestOffer: boolean;
  /** Book whose "Chia sẻ" dialog is open ('' = guest: the sign-in prompt). */
  sharing: string | null;
  /** Share-link viewer: why the book could not be shown. */
  sharedError: string | null;
}
export const useAccount = create<AccountState>(() => ({ user: null, store: null, bookId: null, panel: null, conflict: null, hasGuest: false, guestOffer: false, sharing: null, sharedError: null }));

const LAST = (u: User) => `bs:lastBook:${u.id}`, ASKED = (u: User) => `bs:guestAsked:${u.id}`;
const askConflict = () => new Promise<ConflictChoice>(res => useAccount.setState({ conflict: c => { useAccount.setState({ conflict: null }); res(c); } }));
const me = () => useAccount.getState().user!;
/** GET /api/me answers 204 (no body) when signed out. */
const getMe = async () => await api<User | undefined>('/api/me').catch(() => null) ?? null;

export async function initAccount() {
  const user = await getMe(); // signed out, offline or no API: guest
  // the user's own songs (titles for the player, the editor's library, the share dialog): loaded once, refreshed by the editor
  if (!user) { useAccount.setState({ store: new IndexedDbDocStore() }); void localAudio.list(); return; }
  useAccount.setState({ user }); void cloudAudio.list().catch(() => undefined);
  try {
    const last = localStorage.getItem(LAST(user));
    const books = await api<BookMeta[]>('/api/books');
    openBook(books.find(b => b.id === last)?.id ?? books[0]?.id ?? await createBook('playroom'));
  } catch (e) {
    console.error('[book-studio] Không mở được sách trên máy chủ — dùng sách trên máy này.', e);
    useAccount.setState({ user: null, store: new IndexedDbDocStore() }); void localAudio.list();
    return;
  }
  // the guest book exists only once it has been edited (the engine saves on commit)
  const hasGuest = await hasGuestDoc().catch(() => false);
  useAccount.setState({ hasGuest, guestOffer: hasGuest && !localStorage.getItem(ASKED(user)) });
}

/** Google sign-in in a popup so the open page survives; the callback page answers on this channel (window.opener is cut by Google's COOP). */
let authChannel: BroadcastChannel | undefined;
export function signIn() {
  if (!authChannel) { authChannel = new BroadcastChannel('bs-auth'); authChannel.onmessage = () => { if (!useAccount.getState().user) void initAccount(); }; }
  const w = 480, h = 640;
  const p = window.open('/api/auth/google', 'bs-login', `popup,width=${w},height=${h},left=${screenX + (outerWidth - w) / 2},top=${screenY + (outerHeight - h) / 2}`);
  if (!p) location.href = '/api/auth/google'; // popup blocked: full-page redirect as before
}

/** /s/<token>: the published copy, no account, no login prompt. */
export async function initShared(token: string) {
  const meta = document.createElement('meta'); meta.name = 'robots'; meta.content = 'noindex'; document.head.append(meta);
  try {
    // who is reading decides the letters panel (write / "Thư của tôi" vs. the Google sign-in link); a failure = logged out
    const [r, user] = await Promise.all([api<{ doc: unknown; like: LikeState; mailbox: MailboxInfo; assetUrls?: UrlMap }>(`/api/s/${encodeURIComponent(token)}`), getMe()]);
    useAccount.setState({ user, store: new SharedDocStore(token, parseDoc(r.doc), r.like, r.mailbox, r.assetUrls) });
  } catch (e) {
    useAccount.setState({ sharedError: e instanceof ApiError && e.status === 404 ? 'Link này không còn được chia sẻ' : 'Không tải được sách, thử lại sau nhé' });
  }
}

export function openBook(id: string) {
  const user = me(), prev = useAccount.getState().store;
  if (prev instanceof CloudDocStore && prev.bookId === id) { useAccount.setState({ panel: null }); return; }
  localStorage.setItem(LAST(user), id); // the last book per device
  useAccount.setState({ bookId: id, store: new CloudDocStore(user.id, id, askConflict), panel: null });
}

export async function createBook(themeKey: string) {
  const th = getTheme(themeKey);
  return (await api<{ id: string }>('/api/books', { method: 'POST', body: { doc: parseDoc(th.defaultDoc(th)) } })).id;
}

/** Guest book → account (POST /api/import); the local copy is cleared only once the server has it. The guest's songs
 *  go up first if wanted ('local:' → 'audio:', rights unconfirmed); their blobs are removed only after the import. */
export async function uploadGuest() {
  // the quota can stop it at an image upload or at the import itself; either way the book stays on this device
  const full = (e: unknown): never => {
    throw e instanceof ApiError && e.code === 'image_quota'
      ? new ApiError(e.status, e.code, `Tài khoản của bạn đã hết dung lượng để đưa sách lên. ${e.message} Sách vẫn được giữ trên máy này.`) : e;
  };
  let doc = await guestForImport().catch(full);
  if (!doc) return;
  const n = (await localAudio.list().catch(() => ({ count: 0 }))).count;
  const moved = n && await ask(`Đưa cả ${n} bài nhạc lên tài khoản?`, 'Đưa lên') ? await moveLocalToCloud() : new Map<TrackRef, TrackRef>();
  if (moved.size) doc = mapTracks(doc, r => moved.get(r) ?? r);
  const { id } = await api<{ id: string }>('/api/import', { method: 'POST', body: { doc } }).catch(full);
  await clearGuest(); await forgetLocal([...moved.keys()]).catch(() => undefined);
  if (moved.size) void cloudAudio.list().catch(() => undefined);
  useAccount.setState({ hasGuest: false });
  openBook(id);
}
export function dismissGuestOffer() { localStorage.setItem(ASKED(me()), '1'); useAccount.setState({ guestOffer: false }); }

/** Drops every trace of the user on this device, then reloads into guest mode. */
async function leave(user: User) {
  const s = useAccount.getState().store;
  if (s instanceof CloudDocStore) s.close();
  await wipeUserCache(user.id).catch(() => undefined);
  localStorage.removeItem(LAST(user)); localStorage.removeItem(ASKED(user));
  location.reload();
}
export async function logout() {
  const s = useAccount.getState().store;
  if (s instanceof CloudDocStore && s.dirty && !await ask('Còn thay đổi chưa lưu lên máy chủ — đăng xuất bây giờ sẽ mất chúng. Vẫn đăng xuất?', 'Đăng xuất')) return;
  await api('/api/auth/logout', { method: 'POST' }).catch(() => undefined);
  await leave(me());
}
export async function deleteAccount() {
  if (!await ask('Xoá tài khoản sẽ xoá VĨNH VIỄN tất cả sách, ảnh và lịch sử phiên bản của bạn trên máy chủ. Tiếp tục?', 'Tiếp tục')) return;
  if (!await ask('Chắc chắn chưa? Không thể khôi phục sau khi xoá.', 'Xoá tài khoản')) return;
  await api('/api/me', { method: 'DELETE' });
  await leave(me());
}
