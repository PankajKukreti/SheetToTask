// Date helpers. Dates are plain 'YYYY-MM-DD' strings everywhere in the app.

function toLocalIso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Today's date on the user's own device (not UTC). */
export const TODAY = toLocalIso(new Date());

export function addDays(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

// Same day-of-month, N months later. 31st falls back to the last day of shorter months.
export function addMonthsKeepDay(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m - 1 + delta + 1, 0)).getUTCDate();
  const dt = new Date(Date.UTC(y, m - 1 + delta, Math.min(d, lastDay)));
  return dt.toISOString().slice(0, 10);
}

/**
 * Repeat plans. `every`: 0 = every day, 7 = every week, else months between copies.
 * `count` = copies created ahead. Daily keeps rolling forward (DAILY_AHEAD days) until stopped.
 */
export const DAILY_AHEAD = 30;
export const REPEAT_PLANS = [
  { every: 0, label: 'Every day', short: 'Daily', count: DAILY_AHEAD },
  { every: 7, label: 'Every week', short: 'Weekly', count: 12 },
  { every: 1, label: 'Every month', short: 'Monthly', count: 12 },
  { every: 3, label: 'Every 3 months', short: 'Every 3 months', count: 4 },
  { every: 12, label: 'Every year', short: 'Yearly', count: 5 },
] as const;

export function repeatPlan(every?: number) {
  return REPEAT_PLANS.find((p) => p.every === (every ?? 1)) || REPEAT_PLANS[2];
}

/** Date of copy number i (0 = first) for a plan. */
export function repeatDate(start: string, every: number, i: number): string {
  if (every === 0) return addDays(start, i);
  if (every === 7) return addDays(start, i * 7);
  return addMonthsKeepDay(start, i * every);
}

/** Daily repeats are habits: a missed day is not "overdue". */
export function isDailyRepeat(t: { repeatId?: string; repeatEvery?: number }): boolean {
  return !!t.repeatId && t.repeatEvery === 0;
}

export function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return dt.toISOString().slice(0, 7);
}

export function formatMonthTitle(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return dt.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export function formatMonthNameOnly(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 1));
  const name = dt.toLocaleDateString('en-IN', { month: 'long', timeZone: 'UTC' });
  return String(y) === TODAY.slice(0, 4) ? name : `${name} '${String(y).slice(2)}`;
}

export function formatMonthShort(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 1));
  const name = dt.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' });
  return String(y) === TODAY.slice(0, 4) ? name : `${name} '${String(y).slice(2)}`;
}

/** Consistent short phone top-bar month label across Day, Schedule/Month & Report: e.g. "Dec '26", "Jan '27". */
export function formatMobileTopMonth(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 1));
  const name = dt.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' });
  return `${name} '${String(y).slice(2)}`;
}

export function getMonthGridCells(ym: string): Array<{
  date: string;
  dayNum: number;
  inCurrentMonth: boolean;
  isBaseToday: boolean;
}> {
  const [y, m] = ym.split('-').map(Number);
  const firstDay = new Date(Date.UTC(y, m - 1, 1));
  const lastDay = new Date(Date.UTC(y, m, 0));
  const startMonOffset = (firstDay.getUTCDay() + 6) % 7;
  const totalDays = lastDay.getUTCDate();
  const totalCells = Math.ceil((startMonOffset + totalDays) / 7) * 7;

  const cells: Array<{
    date: string;
    dayNum: number;
    inCurrentMonth: boolean;
    isBaseToday: boolean;
  }> = [];

  for (let i = 0; i < totalCells; i++) {
    const dt = new Date(Date.UTC(y, m - 1, 1 - startMonOffset + i));
    const iso = dt.toISOString().slice(0, 10);
    cells.push({
      date: iso,
      dayNum: dt.getUTCDate(),
      inCurrentMonth: dt.getUTCMonth() === m - 1 && dt.getUTCFullYear() === y,
      isBaseToday: iso === TODAY,
    });
  }
  return cells;
}

export function formatDayHeader(isoDate: string): {
  dayNum: string;
  monthWeekday: string;
  fullPretty: string;
  monthShort: string;
  isBaseToday: boolean;
} {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const weekday = dt.toLocaleDateString('en-IN', { weekday: 'short', timeZone: 'UTC' });
  const weekdayLong = dt.toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'UTC' });
  const monthName = dt.toLocaleDateString('en-IN', { month: 'short', timeZone: 'UTC' });
  // Another year? Add it short, e.g. "Jan '27", so it's clear which year
  const monthShort = String(y) === TODAY.slice(0, 4) ? monthName : `${monthName} '${String(y).slice(2)}`;
  return {
    dayNum: String(d),
    monthShort,
    monthWeekday: `${monthName} ${y} · ${weekday}`,
    fullPretty: `${weekdayLong}, ${d} ${monthName} ${y}`,
    isBaseToday: isoDate === TODAY,
  };
}

export function formatThreeDayRange(days: string[]): string {
  if (days.length === 0) return '';
  const first = formatDayHeader(days[0]);
  const last = formatDayHeader(days[days.length - 1]);
  if (first.monthShort === last.monthShort) {
    return `${first.dayNum}–${last.dayNum} ${first.monthShort}`;
  }
  return `${first.dayNum} ${first.monthShort} – ${last.dayNum} ${last.monthShort}`;
}
