// Text tokens expanded when a page is painted (the stored text keeps the raw token).
// {ngày:YYYY-MM-DD} / {days:YYYY-MM-DD} → whole days between that date and `now`, in the viewer's local time zone.
export const DAY_TOKEN = /\{(?:ngày|days):(\d{4})-(\d{2})-(\d{2})\}/g;
const DAY = 86400000, fmt = new Intl.NumberFormat('vi-VN');

/** Midnight-to-midnight day count (past = since, future = until), or null for a date that does not exist. */
export function daysBetween(y: number, m: number, d: number, now: Date): number | null {
  const a = new Date(y, m - 1, d);
  if (a.getFullYear() !== y || a.getMonth() !== m - 1 || a.getDate() !== d) return null;
  const b = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.abs(Math.round((b.getTime() - a.getTime()) / DAY)); // round: DST days are 23 or 25 h long
}

export const hasTokens = (text: string | null | undefined) => !!text && text.search(DAY_TOKEN) >= 0;

export const expandTokens = (text: string, now: Date) =>
  text.replace(DAY_TOKEN, (raw, y: string, m: string, d: string) => { const n = daysBetween(+y, +m, +d, now); return n == null ? raw : fmt.format(n); });
