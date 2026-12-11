// ask()/askText(): the promise contract behind the in-page confirm/prompt dialog.
import { expect, it } from 'vitest';
import { ask, askText, onAsk, type Ask } from '../apps/web/src/ui/ask';

it('resolves from the host answer, and false/null with no host mounted', async () => {
  expect(await ask('x')).toBe(false);
  let cur: Ask | null = null;
  const off = onAsk(a => { cur = a; });
  const yes = ask('Xoá?', 'Xoá'); cur!.done(''); expect(await yes).toBe(true);
  const no = ask('Xoá?'); cur!.done(null); expect(await no).toBe(false);
  const name = askText('Tên sách', 'A'); expect(cur!.value).toBe('A'); cur!.done('B'); expect(await name).toBe('B');
  off(); expect(await askText('Tên sách', 'A')).toBeNull();
});
