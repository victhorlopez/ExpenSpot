import type { Category } from '../../domain/category';
import { isIncome } from '../../domain/expense';
import type { SpendItem } from '../../domain/spend';
import type { CategoryRepository, ExpenseRepository } from '../ports/out';
import type { SpendSource } from './SpendSource';

/** All money in and out: manual entries, bank imports and receipt totals. */
export class ExpensesSource implements SpendSource {
  readonly id = 'expenses';
  readonly title = 'Overview';
  readonly itemNoun = 'transaction';
  readonly hasIncome = true;

  constructor(
    private readonly expenses: ExpenseRepository,
    private readonly cats: CategoryRepository,
    private readonly incomeCategoryId = 'income',
  ) {}

  async categories(): Promise<Category[]> {
    return (await this.cats.list()).filter((c) => c.id !== this.incomeCategoryId);
  }

  async items(): Promise<SpendItem[]> {
    return (await this.expenses.list()).map((e) => {
      const income = isIncome(e, this.incomeCategoryId);
      return {
        id: e.id,
        date: e.date,
        kind: income ? 'income' : 'spend',
        // Spend is stored negative; flip so spend is positive. A refund in a spend
        // category (positive amount, not income) stays as negative spend.
        cents: income ? Math.abs(e.amount.cents) : -e.amount.cents,
        categoryId: e.categoryId,
        label: e.description,
        merchant: e.merchant,
      };
    });
  }
}
