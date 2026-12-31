import { ExpenseError } from '../../domain/expenseError';
import { UNCATEGORIZED_ID } from '../../domain/category';
import {
  planBackfill,
  ruleMatches,
  sortRules,
  validateRule,
  type BackfillChange,
  type BackfillScope,
  type CategoryRule,
} from '../../domain/categoryRules';
import type { Expense } from '../../domain/expense';
import type { CategoryRuleUseCases, NewRuleInput } from '../ports/in';
import type { IdGenerator } from '../../../shared/application/ports';
import type { CategoryRepository, CategoryRuleRepository, ExpenseRepository } from '../ports/out';

export class CategoryRuleService implements CategoryRuleUseCases {
  constructor(
    private readonly d: {
      rules: CategoryRuleRepository;
      categories: CategoryRepository;
      expenses: ExpenseRepository;
      ids: IdGenerator;
      now?: () => Date;
    },
  ) {}

  async list(): Promise<CategoryRule[]> {
    return sortRules(await this.d.rules.list());
  }

  async add(input: NewRuleInput): Promise<CategoryRule> {
    const rule = await this.build(input);
    await this.d.rules.save(rule);
    return rule;
  }

  async remove(id: string): Promise<void> {
    await this.d.rules.remove(id);
  }

  /** Swaps a rule with its neighbour, changing which one wins when both match. */
  async move(id: string, direction: 'up' | 'down'): Promise<void> {
    const rules = await this.list();
    const i = rules.findIndex((r) => r.id === id);
    const j = direction === 'up' ? i - 1 : i + 1;
    if (i < 0 || j < 0 || j >= rules.length) return;
    [rules[i], rules[j]] = [rules[j], rules[i]];
    await this.d.rules.saveMany(rules.map((r, n) => ({ ...r, priority: n })));
  }

  /** Expenses a rule (saved or not yet) would match, newest first. */
  async matches(input: Pick<NewRuleInput, 'match' | 'pattern' | 'field'>): Promise<Expense[]> {
    const probe: CategoryRule = { ...input, field: input.field ?? 'any', id: '', categoryId: UNCATEGORIZED_ID, priority: 0, createdAt: '' };
    try {
      validateRule(probe);
    } catch {
      return [];
    }
    return (await this.d.expenses.list()).filter((e) => ruleMatches(probe, e)).sort((a, b) => b.date.localeCompare(a.date));
  }

  async previewBackfill(scope: BackfillScope): Promise<BackfillChange[]> {
    const [expenses, rules, categories] = await Promise.all([
      this.d.expenses.list(),
      this.d.rules.list(),
      this.d.categories.list(),
    ]);
    return planBackfill(expenses, { rules, categories }, scope);
  }

  async backfill(scope: BackfillScope): Promise<number> {
    const changes = await this.previewBackfill(scope);
    const byId = new Map((await this.d.expenses.list()).map((e) => [e.id, e]));
    const updated = changes.map((c) => ({ ...byId.get(c.expenseId)!, categoryId: c.to }));
    if (updated.length) await this.d.expenses.saveMany(updated);
    return updated.length;
  }

  private async build(input: NewRuleInput): Promise<CategoryRule> {
    const [rules, categories] = await Promise.all([this.d.rules.list(), this.d.categories.list()]);
    if (!categories.some((c) => c.id === input.categoryId)) throw new ExpenseError('categoryUnknown', { id: input.categoryId });
    const rule: CategoryRule = {
      id: this.d.ids.next(),
      categoryId: input.categoryId,
      match: input.match,
      pattern: input.pattern.trim(),
      field: input.field ?? 'any',
      priority: rules.reduce((m, r) => Math.max(m, Number(r.priority)), -1) + 1,
      createdAt: (this.d.now?.() ?? new Date()).toISOString(),
    };
    validateRule(rule);
    return rule;
  }
}
