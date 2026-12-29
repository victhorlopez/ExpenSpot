import { newCategory, type Category } from '../../domain/category';
import { loadCategorizer } from './categorizer';
import { isValidIsoDate, type Expense } from '../../domain/expense';
import { money } from '../../domain/money';
import type { ExpenseUseCases, NewExpenseInput } from '../ports/in';
import type { CategoryRepository, CategoryRuleRepository, ExpenseRepository, IdGenerator } from '../ports/out';

export class ExpenseService implements ExpenseUseCases {
  constructor(
    private readonly expenses: ExpenseRepository,
    private readonly categoryRepo: CategoryRepository,
    private readonly ids: IdGenerator,
    private readonly rules?: CategoryRuleRepository,
  ) {}

  async list(): Promise<Expense[]> {
    const all = await this.expenses.list();
    return all.sort((a, b) => b.date.localeCompare(a.date));
  }

  categories() {
    return this.categoryRepo.list();
  }

  async addCategory(name: string, keywords = ''): Promise<Category> {
    const category = newCategory(name, keywords, await this.categoryRepo.list());
    await this.categoryRepo.add(category);
    return category;
  }

  async add(input: NewExpenseInput): Promise<Expense> {
    if (!isValidIsoDate(input.date)) throw new Error(`Invalid date: ${input.date}`);
    if (!input.description.trim()) throw new Error('Description is required');
    const pick = await loadCategorizer({ categories: this.categoryRepo, rules: this.rules });
    const history = input.categoryId ? [] : await this.expenses.list();
    const expense: Expense = {
      id: this.ids.next(),
      date: input.date,
      description: input.description.trim(),
      merchant: input.merchant?.trim() || undefined,
      amount: money(input.amountCents, input.currency),
      categoryId:
        input.categoryId ?? pick({ description: input.description, merchant: input.merchant }, history),
      source: 'manual',
    };
    await this.expenses.save(expense);
    return expense;
  }

  async classify(expenseId: string, categoryId: string): Promise<Expense> {
    const [all, categories] = await Promise.all([this.expenses.list(), this.categoryRepo.list()]);
    const found = all.find((e) => e.id === expenseId);
    if (!found) throw new Error(`Expense not found: ${expenseId}`);
    if (!categories.some((c) => c.id === categoryId)) throw new Error(`Unknown category: ${categoryId}`);
    const updated = { ...found, categoryId };
    await this.expenses.save(updated);
    return updated;
  }
}
