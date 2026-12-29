import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from './category';
import { categorize, planBackfill, ruleMatches, validateRule, type CategoryRule } from './categoryRules';
import type { Expense } from './expense';
import { money } from './money';

const rule = (r: Partial<CategoryRule>): CategoryRule => ({
  id: 'r', categoryId: 'transport', match: 'contains', pattern: 'airport', field: 'any', priority: 0, createdAt: '', ...r,
});
const exp = (id: string, description: string, categoryId = 'uncategorized', merchant?: string): Expense => ({
  id, date: '2026-12-01', description, merchant, amount: money(-100), categoryId, source: 'manual',
});
const ctx = (rules: CategoryRule[], history: Expense[] = []) => ({ rules, history, categories: DEFAULT_CATEGORIES });

describe('ruleMatches', () => {
  it('matches text case-insensitively by match type and field', () => {
    expect(ruleMatches(rule({}), { description: 'MUC AIRPORT Parking' })).toBe(true);
    expect(ruleMatches(rule({ match: 'startsWith', pattern: 'muc' }), { description: 'MUC Airport' })).toBe(true);
    expect(ruleMatches(rule({ match: 'startsWith', pattern: 'airport' }), { description: 'MUC Airport' })).toBe(false);
    expect(ruleMatches(rule({ match: 'equals', pattern: 'muc airport' }), { description: ' MUC Airport ' })).toBe(true);
    expect(ruleMatches(rule({ match: 'regex', pattern: 'flug(hafen)?' }), { description: 'Flughafen BER' })).toBe(true);
    expect(ruleMatches(rule({ field: 'merchant' }), { description: 'airport' })).toBe(false);
    expect(ruleMatches(rule({ field: 'merchant' }), { description: 'x', merchant: 'Airport Shop' })).toBe(true);
  });

  it('rejects empty patterns and broken regexes', () => {
    expect(() => validateRule({ match: 'contains', pattern: ' ' })).toThrow();
    expect(() => validateRule({ match: 'regex', pattern: '(' })).toThrow(/Invalid regular expression/);
  });
});

describe('categorize', () => {
  it('uses history first, then rules in priority order, then keywords', () => {
    const rules = [rule({ id: 'b', categoryId: 'shopping', priority: 1 }), rule({ id: 'a', priority: 0 })];
    expect(categorize({ description: 'Airport Shop' }, ctx(rules))).toEqual({ categoryId: 'transport', source: 'rule', ruleId: 'a' });
    const history = [exp('h', 'Airport Shop 42', 'eating-out')];
    expect(categorize({ description: 'Airport Shop 7' }, ctx(rules, history)).source).toBe('history');
    expect(categorize({ description: 'REWE' }, ctx(rules))).toEqual({ categoryId: 'groceries', source: 'keyword' });
    expect(categorize({ description: '???' }, ctx(rules)).categoryId).toBe('uncategorized');
  });

  it('ignores rules pointing at a category that no longer exists', () => {
    expect(categorize({ description: 'airport' }, ctx([rule({ categoryId: 'gone' })])).source).toBe('none');
  });
});

describe('planBackfill', () => {
  const expenses = [
    exp('1', 'BER Airport Taxi'),
    exp('2', 'BER Airport Taxi', 'shopping'),
    exp('3', 'Something else'),
  ];
  it('fills only uncategorised ones by default, learning from the others', () => {
    const changes = planBackfill(expenses, { rules: [], categories: DEFAULT_CATEGORIES }, 'uncategorized');
    expect(changes).toEqual([{ expenseId: '1', from: 'uncategorized', to: 'shopping', source: 'history', ruleId: undefined }]);
  });
  it('with scope all, rules override earlier choices', () => {
    const changes = planBackfill(expenses, { rules: [rule({})], categories: DEFAULT_CATEGORIES }, 'all');
    expect(changes.map((c) => [c.expenseId, c.to])).toEqual([['1', 'transport'], ['2', 'transport']]);
  });
});
