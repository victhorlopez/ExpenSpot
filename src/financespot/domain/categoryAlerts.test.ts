import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from './category';
import { ALL_SPENDING_ID, evaluateAlert, evaluateAlerts, periodBounds, validateAlert, type CategoryAlert } from './categoryAlerts';
import type { Expense } from './expense';

const exp = (date: string, cents: number, categoryId = 'eating-out'): Expense => ({
  id: `${date}${cents}`, date, description: 'x', amount: { cents, currency: 'EUR' }, categoryId, source: 'manual',
});
const alert = (over: Partial<CategoryAlert> = {}): CategoryAlert => ({
  id: 'a', categoryId: 'eating-out', period: 'month', limitCents: 10_000, warnAt: 0.8, createdAt: '', ...over,
});
const now = new Date('2026-12-29T12:00:00Z'); // a Tuesday

describe('category alerts', () => {
  it('computes week and month bounds', () => {
    expect(periodBounds('month', now)).toEqual({ from: '2026-12-01', to: '2026-12-31' });
    expect(periodBounds('week', now)).toEqual({ from: '2026-12-28', to: '2027-01-03' });
    expect(periodBounds('week', new Date('2027-01-03T00:00:00Z'))).toEqual({ from: '2026-12-28', to: '2027-01-03' });
  });

  it('sums spending in the category and period, net of refunds', () => {
    const items = [exp('2026-12-02', -5000), exp('2026-12-10', 1000), exp('2026-11-30', -9000), exp('2026-12-05', -9000, 'groceries')];
    const s = evaluateAlert(alert(), items, now, DEFAULT_CATEGORIES);
    expect(s.spentCents).toBe(4000);
    expect(s.level).toBe('ok');
  });

  it('covers all spending: refunds lower it, income and transfers are left out', () => {
    const items = [
      exp('2026-12-01', 300000, 'income'),
      exp('2026-12-02', -50000, 'transfer'),
      exp('2026-12-03', -9000, 'groceries'),
      exp('2026-12-04', -6000, 'shopping'),
      exp('2026-12-05', 2000, 'shopping'),
      exp('2026-12-06', -500, 'uncategorized'),
    ];
    expect(evaluateAlert(alert({ categoryId: ALL_SPENDING_ID }), items, now, DEFAULT_CATEGORIES).spentCents).toBe(13500);
  });

  it('warns at the threshold and flags passing the limit', () => {
    expect(evaluateAlert(alert(), [exp('2026-12-02', -8000)], now, DEFAULT_CATEGORIES).level).toBe('warning');
    expect(evaluateAlert(alert(), [exp('2026-12-02', -10000)], now, DEFAULT_CATEGORIES).level).toBe('warning');
    expect(evaluateAlert(alert(), [exp('2026-12-02', -10001)], now, DEFAULT_CATEGORIES).level).toBe('exceeded');
  });

  it('sorts the most urgent first', () => {
    const items = [exp('2026-12-02', -20000), exp('2026-12-02', -100, 'groceries')];
    const r = evaluateAlerts([alert({ id: 'g', categoryId: 'groceries' }), alert()], items, now, DEFAULT_CATEGORIES);
    expect(r.map((s) => s.alert.id)).toEqual(['a', 'g']);
  });

  it('rejects invalid alerts', () => {
    expect(() => validateAlert(alert({ limitCents: 0 }))).toThrow();
    expect(() => validateAlert(alert({ warnAt: 1.5 }))).toThrow();
  });
});
