/** A month key, YYYY-MM. */
export type MonthKey = string;

/** An inclusive range of whole months. A single month has from === to. */
export interface Period {
  readonly from: MonthKey;
  readonly to: MonthKey;
}

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

export const isMonthKey = (s: string): s is MonthKey => MONTH_RE.test(s);

const toIndex = (m: MonthKey): number => {
  const [y, mo] = m.split('-').map(Number);
  return y * 12 + (mo - 1);
};

const fromIndex = (i: number): MonthKey =>
  `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;

export const monthOf = (isoDate: string): MonthKey => isoDate.slice(0, 7);

export const addMonths = (m: MonthKey, n: number): MonthKey => fromIndex(toIndex(m) + n);

/** Builds a period, swapping the ends if given backwards. Throws on malformed months. */
export const period = (from: MonthKey, to: MonthKey = from): Period => {
  if (!isMonthKey(from) || !isMonthKey(to)) throw new Error(`Invalid period ${from}..${to}`);
  return toIndex(from) <= toIndex(to) ? { from, to } : { from: to, to: from };
};

export const isSingleMonth = (p: Period): boolean => p.from === p.to;

export const monthCount = (p: Period): number => toIndex(p.to) - toIndex(p.from) + 1;

export const monthsIn = (p: Period): MonthKey[] =>
  Array.from({ length: monthCount(p) }, (_, i) => addMonths(p.from, i));

export const contains = (p: Period, isoDate: string): boolean => {
  const m = monthOf(isoDate);
  return m >= p.from && m <= p.to;
};

/** The period of the same length that ends right before this one. */
export const previousPeriod = (p: Period): Period => {
  const n = monthCount(p);
  return { from: addMonths(p.from, -n), to: addMonths(p.from, -1) };
};

/** Number of days in a month key. */
export const daysInMonth = (m: MonthKey): number => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo, 0)).getUTCDate();
};

export type PeriodPreset = 'this-month' | 'last-month' | 'last-3' | 'ytd' | 'last-12';

export const presetPeriod = (preset: PeriodPreset, today: MonthKey): Period => {
  switch (preset) {
    case 'this-month':
      return period(today);
    case 'last-month':
      return period(addMonths(today, -1));
    case 'last-3':
      return period(addMonths(today, -2), today);
    case 'ytd':
      return period(`${today.slice(0, 4)}-01`, today);
    case 'last-12':
      return period(addMonths(today, -11), today);
  }
};
