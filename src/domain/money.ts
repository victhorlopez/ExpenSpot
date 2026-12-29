/** Amounts are stored in integer cents to avoid floating point errors. */
export interface Money {
  readonly cents: number;
  readonly currency: string;
}

export const money = (cents: number, currency = 'EUR'): Money => {
  if (!Number.isInteger(cents)) throw new Error(`Money must be integer cents, got ${cents}`);
  return { cents, currency };
};

/** Parses "12,34", "12.34", "-1.234,56" into cents. Returns null if unparseable. */
export const parseAmountToCents = (raw: string): number | null => {
  let s = raw.trim().replace(/\s|€/g, '');
  if (!s) return null;
  const lastComma = s.lastIndexOf(',');
  const lastDot = s.lastIndexOf('.');
  if (lastComma > lastDot) s = s.replace(/\./g, '').replace(',', '.');
  else s = s.replace(/,/g, '');
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) : null;
};

export const formatMoney = (m: Money, locale = 'de-DE'): string =>
  new Intl.NumberFormat(locale, { style: 'currency', currency: m.currency }).format(m.cents / 100);
