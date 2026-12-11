import { describe, expect, it } from 'vitest';
import { expandTokens, hasTokens } from '@bs/shared';

// local-time dates, so the tests hold in any TZ the runner uses
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min);

describe('expandTokens', () => {
  it('counts whole days since a past date, vi-VN grouping', () => {
    expect(expandTokens('Đã bên nhau {ngày:2023-02-14} ngày', at(2026, 12, 10))).toBe('Đã bên nhau 1.395 ngày');
    expect(expandTokens('{days:2026-12-09}', at(2026, 12, 10))).toBe('1');
  });
  it('today is 0; future dates count days until', () => {
    expect(expandTokens('{ngày:2026-12-10}', at(2026, 12, 10, 23, 59))).toBe('0');
    expect(expandTokens('còn {ngày:2026-12-24} ngày', at(2026, 12, 10))).toBe('còn 14 ngày');
  });
  it('handles leap years', () => {
    expect(expandTokens('{ngày:2024-02-28}', at(2024, 3, 1))).toBe('2');
    expect(expandTokens('{ngày:2023-02-28}', at(2023, 3, 1))).toBe('1');
    expect(expandTokens('{ngày:2024-02-29}', at(2025, 2, 28))).toBe('365');
    expect(expandTokens('{ngày:2020-01-01}', at(2021, 1, 1))).toBe('366');
  });
  it('flips exactly at local midnight, not at the hour of the date', () => {
    expect(expandTokens('{ngày:2026-01-01}', at(2026, 1, 1, 23, 59))).toBe('0');
    expect(expandTokens('{ngày:2026-01-01}', at(2026, 1, 2, 0, 0))).toBe('1');
    expect(expandTokens('{ngày:2026-01-01}', at(2026, 12, 31, 23, 59))).toBe('364'); // spans any DST switch
  });
  it('leaves invalid tokens unchanged and expands several', () => {
    for (const s of ['{ngày:2023-02-30}', '{ngày:2023-13-01}', '{ngày:2023-2-1}', '{ngay:2023-02-01}', '{ngày:abcd-ef-gh}', '{ngày 2023-02-01}'])
      expect(expandTokens(s, at(2026, 1, 1))).toBe(s);
    expect(expandTokens('{ngày:2026-01-01} / {days:2025-12-31} / {ngày:2023-02-30}', at(2026, 1, 3))).toBe('2 / 3 / {ngày:2023-02-30}');
  });
  it('hasTokens', () => {
    expect(hasTokens('x {ngày:2023-02-14}')).toBe(true);
    expect(hasTokens('{ngày:2023-02-30}')).toBe(true); // well-formed: still repainted at midnight, harmless
    expect(hasTokens('nothing')).toBe(false); expect(hasTokens(undefined)).toBe(false);
  });
});
