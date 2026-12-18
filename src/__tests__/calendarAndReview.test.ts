import { describe, expect, it } from 'vitest';
import {
  addLocalDays,
  computeVerifiedStreaks,
  diffLocalDays,
  parseLocalDayKey,
  toLocalDayKey,
} from '../utils/calendar';

describe('calendar', () => {
  it('handles midnight rollover and local month/year boundaries cleanly', () => {
    const preMidnight = new Date(2026, 11, 31, 23, 59, 0);
    const postMidnight = new Date(2027, 0, 1, 0, 1, 0);

    const k1 = toLocalDayKey(preMidnight);
    const k2 = toLocalDayKey(postMidnight);
    expect(k1).toBe('2026-12-31');
    expect(k2).toBe('2027-01-01');
    expect(addLocalDays(k1, 1)).toBe('2027-01-01');
    expect(addLocalDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(diffLocalDays(k1, k2)).toBe(1);
    expect(diffLocalDays(k1, addLocalDays(k1, 14))).toBe(14);
  });

  it('rejects impossible calendar dates', () => {
    expect(parseLocalDayKey('2026-02-30')).toBeNull();
    expect(parseLocalDayKey('not-a-date')).toBeNull();
    expect(parseLocalDayKey('2026-12-18')).toEqual({ year: 2026, month: 12, day: 18 });
  });

  it('computes current and best verified study streaks accurately', () => {
    const days = ['2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-17', '2026-12-18'];
    expect(computeVerifiedStreaks(days, '2026-12-18')).toEqual({ current: 2, best: 4 });
    expect(computeVerifiedStreaks(['2026-12-17'], '2026-12-18')).toEqual({ current: 1, best: 1 });
    expect(computeVerifiedStreaks(['2026-12-15'], '2026-12-18')).toEqual({ current: 0, best: 1 });
  });
});
