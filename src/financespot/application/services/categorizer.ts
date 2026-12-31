import { categorize, type Classifiable } from '../../domain/categoryRules';
import type { Expense } from '../../domain/expense';
import type { CategoryRepository, CategoryRuleRepository } from '../ports/out';

/** Loads categories and rules once, for categorising one or many new transactions. */
export const loadCategorizer = async (d: { categories: CategoryRepository; rules?: CategoryRuleRepository }) => {
  const [categories, rules] = await Promise.all([d.categories.list(), d.rules?.list() ?? []]);
  return (tx: Classifiable, history: readonly Expense[]) => categorize(tx, { history, rules, categories }).categoryId;
};
