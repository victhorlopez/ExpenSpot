import { formatMoney } from '../../../../domain/money';
import type { MonthKey, Period } from '../../../../domain/period';

export const eur = (cents: number) => formatMoney({ cents, currency: 'EUR' });

/** Compact axis label: "€1.2k". */
export const eurShort = (cents: number) => {
  const v = cents / 100;
  return Math.abs(v) >= 1000 ? `€${(v / 1000).toFixed(1)}k` : `€${Math.round(v)}`;
};

export const monthLabel = (m: MonthKey, style: 'short' | 'long' = 'short') =>
  new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: style, year: 'numeric', timeZone: 'UTC' });

export const periodLabel = (p: Period) =>
  p.from === p.to ? monthLabel(p.from, 'long') : `${monthLabel(p.from)} – ${monthLabel(p.to)}`;

export const dayLabel = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
