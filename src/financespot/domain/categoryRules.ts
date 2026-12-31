// How a transaction gets its category: learned from history first, then the
// user's text rules, then the category keywords. Pure; the services feed it data.
import { ExpenseError } from './expenseError';
import { inheritCategory } from './bankSync';
import { classify } from './classifier';
import { UNCATEGORIZED_ID, type Category } from './category';
import type { Expense } from './expense';

export type RuleMatch = 'contains' | 'startsWith' | 'equals' | 'regex';
export type RuleField = 'any' | 'description' | 'merchant';

/** "If <field> <match> <pattern> (case-insensitive), put it in <categoryId>." One row in the CategoryRules tab. */
export interface CategoryRule {
  readonly id: string;
  readonly categoryId: string;
  readonly match: RuleMatch;
  readonly pattern: string;
  readonly field: RuleField;
  /** Lower runs first; the first matching rule wins. */
  readonly priority: number;
  readonly createdAt: string;
}

export interface Classifiable {
  readonly description: string;
  readonly merchant?: string;
}

export type CategorySource = 'history' | 'rule' | 'keyword' | 'none';

export interface Categorization {
  readonly categoryId: string;
  readonly source: CategorySource;
  readonly ruleId?: string;
}

const texts = (rule: CategoryRule, tx: Classifiable): string[] => {
  if (rule.field === 'description') return [tx.description];
  if (rule.field === 'merchant') return tx.merchant ? [tx.merchant] : [];
  return [tx.description, tx.merchant ?? '', `${tx.merchant ?? ''} ${tx.description}`];
};

/** Throws with a readable message if the rule could never work. */
export const validateRule = (rule: Pick<CategoryRule, 'match' | 'pattern'>): void => {
  if (!rule.pattern.trim()) throw new ExpenseError('rulePattern');
  if (rule.match === 'regex') {
    try {
      new RegExp(rule.pattern, 'i');
    } catch (e) {
      throw new ExpenseError('ruleRegex', { reason: (e as Error).message });
    }
  }
};

export const ruleMatches = (rule: CategoryRule, tx: Classifiable): boolean => {
  const p = rule.pattern.trim().toLowerCase();
  if (!p) return false;
  let re: RegExp | undefined;
  if (rule.match === 'regex') {
    try {
      re = new RegExp(rule.pattern, 'i');
    } catch {
      return false;
    }
  }
  return texts(rule, tx).some((raw) => {
    const t = raw.trim().toLowerCase();
    if (!t) return false;
    switch (rule.match) {
      case 'contains': return t.includes(p);
      case 'startsWith': return t.startsWith(p);
      case 'equals': return t === p;
      case 'regex': return re!.test(raw);
    }
  });
};

export const sortRules = (rules: readonly CategoryRule[]): CategoryRule[] =>
  [...rules].sort((a, b) => a.priority - b.priority || a.createdAt.localeCompare(b.createdAt));

/** The first matching rule whose category still exists. */
export const matchRule = (
  tx: Classifiable,
  rules: readonly CategoryRule[],
  categories: readonly Category[],
): CategoryRule | undefined =>
  sortRules(rules).find((r) => categories.some((c) => c.id === r.categoryId) && ruleMatches(r, tx));

/**
 * 1. Same text categorised before → same category.
 * 2. First matching rule.
 * 3. Category keywords.
 */
export const categorize = (
  tx: Classifiable,
  ctx: { history: readonly Expense[]; rules: readonly CategoryRule[]; categories: readonly Category[] },
): Categorization => {
  const learned = inheritCategory(tx, ctx.history);
  if (learned !== UNCATEGORIZED_ID && ctx.categories.some((c) => c.id === learned))
    return { categoryId: learned, source: 'history' };
  const rule = matchRule(tx, ctx.rules, ctx.categories);
  if (rule) return { categoryId: rule.categoryId, source: 'rule', ruleId: rule.id };
  const kw = classify(`${tx.merchant ?? ''} ${tx.description}`, ctx.categories);
  return kw !== UNCATEGORIZED_ID ? { categoryId: kw, source: 'keyword' } : { categoryId: UNCATEGORIZED_ID, source: 'none' };
};

export type BackfillScope = 'uncategorized' | 'all';

export interface BackfillChange {
  readonly expenseId: string;
  readonly from: string;
  readonly to: string;
  readonly source: CategorySource;
  readonly ruleId?: string;
}

/**
 * What re-categorising existing expenses would change.
 * - uncategorized: only those still uncategorised, with the full pipeline
 *   (history from the other expenses, rules, keywords).
 * - all: every expense a rule matches is moved to that rule's category,
 *   overriding earlier choices. History is skipped so rules can win.
 */
export const planBackfill = (
  expenses: readonly Expense[],
  ctx: { rules: readonly CategoryRule[]; categories: readonly Category[] },
  scope: BackfillScope,
): BackfillChange[] => {
  const changes: BackfillChange[] = [];
  for (const e of expenses) {
    let result: Categorization | undefined;
    if (scope === 'all') {
      const rule = matchRule(e, ctx.rules, ctx.categories);
      if (rule) result = { categoryId: rule.categoryId, source: 'rule', ruleId: rule.id };
    } else if (e.categoryId === UNCATEGORIZED_ID) {
      result = categorize(e, { ...ctx, history: expenses.filter((h) => h.id !== e.id) });
    }
    if (result && result.categoryId !== e.categoryId)
      changes.push({ expenseId: e.id, from: e.categoryId, to: result.categoryId, source: result.source, ruleId: result.ruleId });
  }
  return changes;
};
