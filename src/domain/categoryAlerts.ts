// Spending limits per category: "warn me when Eating out passes €200 this month".
// Pure; the service feeds it data.
import type { Expense } from './expense';

export type AlertPeriod = 'week' | 'month';

/** One row in the CategoryAlerts tab. */
export interface CategoryAlert {
  readonly id: string;
  readonly categoryId: string;
  readonly period: AlertPeriod;
  /** Positive spending limit in cents. */
  readonly limitCents: number;
  /** Fraction of the limit (0–1) at which to warn before it is passed, e.g. 0.8. */
  readonly warnAt: number;
  readonly createdAt: string;
}

export type AlertLevel = 'ok' | 'warning' | 'exceeded';

export interface AlertStatus {
  readonly alert: CategoryAlert;
  /** First and last day (YYYY-MM-DD) of the current period. */
  readonly from: string;
  readonly to: string;
  /** Money spent in the category this period, positive cents (refunds subtract). */
  readonly spentCents: number;
  readonly fraction: number;
  readonly level: AlertLevel;
}

export const validateAlert = (a: CategoryAlert): void => {
  if (!a.categoryId) throw new Error('Choose a category');
  if (!Number.isInteger(a.limitCents) || a.limitCents <= 0) throw new Error('The limit must be more than zero');
  if (!(a.warnAt > 0 && a.warnAt <= 1)) throw new Error('Warn threshold must be between 1% and 100%');
};

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** The current week (Monday–Sunday) or calendar month containing `now`, in UTC. */
export const periodBounds = (period: AlertPeriod, now: Date): { from: string; to: string } => {
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  if (period === 'month') return { from: iso(new Date(Date.UTC(y, m, 1))), to: iso(new Date(Date.UTC(y, m + 1, 0))) };
  const offset = (now.getUTCDay() + 6) % 7; // days since Monday
  const start = Date.UTC(y, m, now.getUTCDate() - offset);
  return { from: iso(new Date(start)), to: iso(new Date(start + 6 * 86_400_000)) };
};

export const evaluateAlert = (alert: CategoryAlert, expenses: readonly Expense[], now: Date): AlertStatus => {
  const { from, to } = periodBounds(alert.period, now);
  const net = expenses
    .filter((e) => e.categoryId === alert.categoryId && e.date >= from && e.date <= to)
    .reduce((s, e) => s + e.amount.cents, 0);
  const spentCents = Math.max(0, -net);
  const fraction = spentCents / alert.limitCents;
  const level: AlertLevel = fraction > 1 ? 'exceeded' : fraction >= alert.warnAt ? 'warning' : 'ok';
  return { alert, from, to, spentCents, fraction, level };
};

const RANK: Record<AlertLevel, number> = { exceeded: 0, warning: 1, ok: 2 };

/** Most urgent first, then by how close to the limit. */
export const evaluateAlerts = (alerts: readonly CategoryAlert[], expenses: readonly Expense[], now: Date): AlertStatus[] =>
  alerts
    .map((a) => evaluateAlert(a, expenses, now))
    .sort((a, b) => RANK[a.level] - RANK[b.level] || b.fraction - a.fraction);
