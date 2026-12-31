import type { Money } from './money';

export type ExpenseSource = 'manual' | 'receipt' | `bank:${string}`;

export interface Expense {
  readonly id: string;
  /** ISO date, YYYY-MM-DD */
  readonly date: string;
  readonly description: string;
  readonly merchant?: string;
  /** Negative = money out, positive = money in. */
  readonly amount: Money;
  readonly categoryId: string;
  readonly source: ExpenseSource;
  /** Stable id from the origin (bank transaction ref) used for de-duplication. */
  readonly externalId?: string;
  readonly receiptImageId?: string;
}

/** Money in, or anything filed under income. Everything else counts as spending. */
export const isIncome = (e: Expense, incomeCategoryId = 'income'): boolean =>
  e.amount.cents > 0 || e.categoryId === incomeCategoryId;

export const isValidIsoDate = (d: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
