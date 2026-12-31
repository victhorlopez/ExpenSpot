import {
  editCategory,
  isBuiltIn,
  kindOf,
  newCategory,
  UNCATEGORIZED_ID,
  type Category,
  type CategoryInput,
} from '../../domain/category';
import type { CategoryUsage, CategoryUseCases } from '../ports/in';
import type {
  CategoryAlertRepository,
  CategoryRepository,
  CategoryRuleRepository,
  ExpenseRepository,
} from '../ports/out';

export class CategoryService implements CategoryUseCases {
  constructor(
    private readonly d: {
      categories: CategoryRepository;
      expenses: ExpenseRepository;
      rules: CategoryRuleRepository;
      alerts: CategoryAlertRepository;
    },
  ) {}

  async add(input: CategoryInput): Promise<Category> {
    const category = newCategory(input, await this.d.categories.list());
    await this.d.categories.save(category);
    return category;
  }

  async update(id: string, input: CategoryInput): Promise<Category> {
    const all = await this.d.categories.list();
    const updated = editCategory(this.find(all, id), input, all);
    if (kindOf(updated) !== 'spend' && (await this.d.alerts.list()).some((a) => a.categoryId === id))
      throw new Error('Only spending categories can have a budget. Delete its budget first.');
    await this.d.categories.save(updated);
    return updated;
  }

  async usage(): Promise<ReadonlyMap<string, CategoryUsage>> {
    const [categories, expenses, rules, alerts] = await Promise.all([
      this.d.categories.list(),
      this.d.expenses.list(),
      this.d.rules.list(),
      this.d.alerts.list(),
    ]);
    const count = (records: readonly { categoryId: string }[], id: string) =>
      records.filter((r) => r.categoryId === id).length;
    return new Map(
      categories.map(({ id }) => [
        id,
        { expenses: count(expenses, id), rules: count(rules, id), budgets: count(alerts, id) },
      ]),
    );
  }

  async remove(id: string, moveTo = UNCATEGORIZED_ID): Promise<void> {
    if (isBuiltIn(id)) throw new Error('Built-in categories cannot be deleted');
    if (id === moveTo) throw new Error('Choose another category to move the transactions to');
    const all = await this.d.categories.list();
    this.find(all, id);
    this.find(all, moveTo);
    const [expenses, rules, alerts] = await Promise.all([
      this.d.expenses.list(),
      this.d.rules.list(),
      this.d.alerts.list(),
    ]);
    const pointing = <T extends { categoryId: string }>(records: T[]) => records.filter((r) => r.categoryId === id);

    // The category goes last: if a write fails, nothing points at a category that is gone.
    const moved = pointing(expenses).map((e) => ({ ...e, categoryId: moveTo }));
    if (moved.length) await this.d.expenses.saveMany(moved);
    const itsRules = pointing(rules);
    if (itsRules.length) {
      if (moveTo === UNCATEGORIZED_ID) await this.d.rules.removeMany(itsRules.map((r) => r.id));
      else await this.d.rules.saveMany(itsRules.map((r) => ({ ...r, categoryId: moveTo })));
    }
    const budgets = pointing(alerts);
    if (budgets.length) await this.d.alerts.removeMany(budgets.map((a) => a.id));
    await this.d.categories.remove(id);
  }

  private find(all: readonly Category[], id: string): Category {
    const found = all.find((c) => c.id === id);
    if (!found) throw new Error(`Unknown category: ${id}`);
    return found;
  }
}
