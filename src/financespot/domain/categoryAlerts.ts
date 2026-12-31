// Budgets: spending limits per category ("warn me when Eating out passes €200 this
// month") or for all spending together.
// Pure; the service feeds it data.
import { ExpenseError } from './expenseError';
import type { Category } from './category';
import { flowOf, type Expense } from './expense';

/** Used as categoryId of a budget that covers all spending. */
export const ALL_SPENDING_ID = 'all';

export type AlertPeriod = 'week' | 'month';

/** One row in the CategoryAlerts tab. */
export interface CategoryAlert {
  readonly id: string;
  /** A category's id, or ALL_SPENDING_ID. */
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
  /** Money spent in the category (or in total) this period, positive cents (refunds subtract). */
  readonly spentCents: number;
  readonly fraction: number;
  readonly level: AlertLevel;
}

export const validateAlert = (a: CategoryAlert): void => {
  if (!a.categoryId) throw new ExpenseError('budgetCategory');
  if (!Number.isInteger(a.limitCents) || a.limitCents <= 0) throw new ExpenseError('budgetLimit');
  if (!(a.warnAt > 0 && a.warnAt <= 1)) throw new ExpenseError('budgetWarnAt');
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

export const evaluateAlert = (
  alert: CategoryAlert,
  expenses: readonly Expense[],
  now: Date,
  categories: readonly Category[],
): AlertStatus => {
  const covers = (e: Expense) =>
    alert.categoryId === ALL_SPENDING_ID ? flowOf(e, categories) === 'spend' : e.categoryId === alert.categoryId;
  const { from, to } = periodBounds(alert.period, now);
  const net = expenses
    .filter((e) => e.date >= from && e.date <= to && covers(e))
    .reduce((s, e) => s + e.amount.cents, 0);
  const spentCents = Math.max(0, -net);
  const fraction = spentCents / alert.limitCents;
  const level: AlertLevel = fraction > 1 ? 'exceeded' : fraction >= alert.warnAt ? 'warning' : 'ok';
  return { alert, from, to, spentCents, fraction, level };
};

const RANK: Record<AlertLevel, number> = { exceeded: 0, warning: 1, ok: 2 };

/** Most urgent first, then by how close to the limit. */
export const evaluateAlerts = (
  alerts: readonly CategoryAlert[],
  expenses: readonly Expense[],
  now: Date,
  categories: readonly Category[],
): AlertStatus[] =>
  alerts
    .map((a) => evaluateAlert(a, expenses, now, categories))
    .sort((a, b) => RANK[a.level] - RANK[b.level] || b.fraction - a.fraction);
