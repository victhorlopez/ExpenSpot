import { describe, expect, it } from 'vitest';
import { evaluateAlert, evaluateAlerts, periodBounds, validateAlert, type CategoryAlert } from './categoryAlerts';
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
    const s = evaluateAlert(alert(), items, now);
    expect(s.spentCents).toBe(4000);
    expect(s.level).toBe('ok');
  });

  it('warns at the threshold and flags passing the limit', () => {
    expect(evaluateAlert(alert(), [exp('2026-12-02', -8000)], now).level).toBe('warning');
    expect(evaluateAlert(alert(), [exp('2026-12-02', -10000)], now).level).toBe('warning');
    expect(evaluateAlert(alert(), [exp('2026-12-02', -10001)], now).level).toBe('exceeded');
  });

  it('sorts the most urgent first', () => {
    const items = [exp('2026-12-02', -20000), exp('2026-12-02', -100, 'groceries')];
    const r = evaluateAlerts([alert({ id: 'g', categoryId: 'groceries' }), alert()], items, now);
    expect(r.map((s) => s.alert.id)).toEqual(['a', 'g']);
  });

  it('rejects invalid alerts', () => {
    expect(() => validateAlert(alert({ limitCents: 0 }))).toThrow();
    expect(() => validateAlert(alert({ warnAt: 1.5 }))).toThrow();
  });
});
