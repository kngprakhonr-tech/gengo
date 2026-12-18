export interface LocalDateTuple {
  year: number;
  month: number;
  day: number;
}

const DAY_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function toLocalDayKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseLocalDayKey(dayKey: string): LocalDateTuple | null {
  const match = DAY_KEY_RE.exec(dayKey.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const check = new Date(year, month - 1, day);
  if (
    check.getFullYear() !== year ||
    check.getMonth() !== month - 1 ||
    check.getDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

/**
 * Adds whole local calendar days cleanly across month boundaries, midnight, and DST shifts.
 */
export function addLocalDays(dayKey: string, deltaDays: number): string {
  const parsed = parseLocalDayKey(dayKey);
  if (!parsed) return dayKey;
  const shifted = new Date(parsed.year, parsed.month - 1, parsed.day + deltaDays, 12, 0, 0, 0);
  return toLocalDayKey(shifted);
}

/**
 * Computes signed calendar-day difference (toDay - fromDay) immune to DST hour offsets.
 */
export function diffLocalDays(fromDay: string, toDay: string): number {
  const a = parseLocalDayKey(fromDay);
  const b = parseLocalDayKey(toDay);
  if (!a || !b) return 0;
  const utcA = Date.UTC(a.year, a.month - 1, a.day);
  const utcB = Date.UTC(b.year, b.month - 1, b.day);
  return Math.round((utcB - utcA) / 86_400_000);
}

export function computeVerifiedStreaks(
  observedDays: string[],
  todayKey: string = toLocalDayKey()
): { current: number; best: number } {
  const validSet = new Set<string>();
  for (const raw of observedDays) {
    const parsed = parseLocalDayKey(raw);
    if (parsed) validSet.add(raw);
  }
  if (validSet.size === 0) return { current: 0, best: 0 };

  const sorted = Array.from(validSet).sort();
  let best = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i += 1) {
    if (diffLocalDays(sorted[i - 1], sorted[i]) === 1) {
      run += 1;
      if (run > best) best = run;
    } else {
      run = 1;
    }
  }

  let anchor = todayKey;
  if (!validSet.has(todayKey)) {
    const yesterday = addLocalDays(todayKey, -1);
    if (!validSet.has(yesterday)) {
      return { current: 0, best };
    }
    anchor = yesterday;
  }

  let current = 0;
  let cursor = anchor;
  while (validSet.has(cursor)) {
    current += 1;
    cursor = addLocalDays(cursor, -1);
  }

  return { current, best: Math.max(best, current) };
}
