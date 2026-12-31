import { kindOf, type Category } from '../../domain/category';
import { flowOf } from '../../domain/expense';
import type { SpendItem } from '../../domain/spend';
import type { CategoryRepository, ExpenseRepository } from '../ports/out';
import type { SpendSource } from './SpendSource';

/** All money in and out: manual entries, bank imports and receipt totals. Transfers between own accounts are left out. */
export class ExpensesSource implements SpendSource {
  readonly id = 'expenses';
  readonly title = 'Overview';
  readonly itemNoun = 'transaction';
  readonly hasIncome = true;

  constructor(
    private readonly expenses: ExpenseRepository,
    private readonly cats: CategoryRepository,
  ) {}

  async categories(): Promise<Category[]> {
    return (await this.cats.list()).filter((c) => kindOf(c) === 'spend');
  }

  async items(): Promise<SpendItem[]> {
    const [expenses, categories] = await Promise.all([this.expenses.list(), this.cats.list()]);
    return expenses.flatMap((e): SpendItem[] => {
      const kind = flowOf(e, categories);
      if (kind === 'transfer') return [];
      return [
        {
          id: e.id,
          date: e.date,
          kind,
          // Spend is stored negative; flip so spend is positive and a refund is negative
          // spend. Income keeps its sign: paying some back lowers it.
          cents: kind === 'income' ? e.amount.cents : -e.amount.cents,
          categoryId: e.categoryId,
          label: e.description,
          merchant: e.merchant,
        },
      ];
    });
  }
}
