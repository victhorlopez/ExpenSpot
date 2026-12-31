import { kindOf, UNCATEGORIZED_ID, type Category, type CategoryKind } from './category';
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
  /** The account it is booked on. Tickets get one when they are matched to a bank booking. */
  readonly accountId?: string;
  /** Stable id from the origin (bank transaction ref) used for de-duplication. */
  readonly externalId?: string;
  readonly receiptImageId?: string;
}

/**
 * What an expense counts as. Its category decides, so money coming into a spending
 * category is a refund. Without a category, money in is taken for income.
 */
export const flowOf = (e: Pick<Expense, 'amount' | 'categoryId'>, categories: readonly Category[]): CategoryKind => {
  const category = categories.find((c) => c.id === e.categoryId);
  if (!category || category.id === UNCATEGORIZED_ID) return e.amount.cents > 0 ? 'income' : 'spend';
  return kindOf(category);
};

export const isValidIsoDate = (d: string): boolean =>
  /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
