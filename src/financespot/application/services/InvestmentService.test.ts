import { expect, it } from 'vitest';
import { InMemoryExpenseRepository } from '../../adapters/memory/InMemoryExpenseRepository';
import { StaticCategoryRepository } from '../../adapters/memory/StaticCategoryRepository';
import type { Expense } from '../../domain/expense';
import { money } from '../../domain/money';
import { ExpensesSource } from '../sources/ExpensesSource';
import { InvestmentService } from './InvestmentService';

it('counts money moved to savings and investments as saved', async () => {
  const e = (id: string, cents: number, categoryId: string): Expense =>
    ({ id, date: '2026-10-03', description: id, amount: money(cents), categoryId, source: 'manual' });
  const expenses = new InMemoryExpenseRepository([
    e('salary', 300000, 'income'), e('rent', -100000, 'housing'), e('to the broker', -50000, 'savings'), e('to cash', -20000, 'transfer'),
  ]);
  const service = new InvestmentService({
    source: new ExpensesSource(expenses, new StaticCategoryRepository()),
    now: () => new Date(2026, 10, 15),
  });
  expect(await service.outlook()).toEqual({
    currentMonth: '2026-11',
    savings: { cents: 200000, period: { from: '2026-10', to: '2026-10' } },
    startCents: 0,
  });
});
