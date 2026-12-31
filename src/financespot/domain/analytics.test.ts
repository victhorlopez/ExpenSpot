import { describe, expect, it } from 'vitest';
import { analyse } from './analytics';
import { addMonths, monthsIn, period, presetPeriod, previousPeriod } from './period';
import type { SpendItem } from './spend';

const item = (date: string, cents: number, categoryId = 'food', extra: Partial<SpendItem> = {}): SpendItem => ({
  id: `${date}-${cents}-${categoryId}`, date, kind: 'spend', cents, categoryId, label: categoryId, ...extra,
});

describe('period', () => {
  it('handles year boundaries and reversed ranges', () => {
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(period('2026-03', '2025-11')).toEqual({ from: '2025-11', to: '2026-03' });
    expect(monthsIn(period('2025-11', '2026-02'))).toEqual(['2025-11', '2025-12', '2026-01', '2026-02']);
    expect(previousPeriod(period('2026-01', '2026-03'))).toEqual({ from: '2025-10', to: '2025-12' });
    expect(presetPeriod('ytd', '2026-12')).toEqual({ from: '2026-01', to: '2026-12' });
    expect(() => period('2026-13')).toThrow();
  });
});

describe('analyse', () => {
  const items = [
    item('2026-10-15', 1000),
    item('2026-11-02', 500),
    item('2026-11-20', 300, 'fun', { merchant: 'Kino' }),
    item('2026-12-01', 200),
    item('2026-11-25', 5000, 'income', { kind: 'income' }),
    item('2026-11-21', -100, 'food', { label: 'Rabatt' }),
  ];

  it('sums one month by category and day', () => {
    const a = analyse(items, period('2026-11'));
    expect(a.kpis).toMatchObject({ spent: 700, income: 5000, net: 4300, previousSpent: 1000, itemCount: 3 });
    expect(a.byCategory.map((c) => [c.categoryId, c.cents])).toEqual([['food', 400], ['fun', 300]]);
    expect(a.granularity).toBe('day');
    expect(a.trend).toHaveLength(30);
    expect(a.trend.at(-1)!.cumulative).toBe(700);
  });

  it('buckets a range by month, including empty months', () => {
    const a = analyse(items, period('2026-09', '2026-12'));
    expect(a.granularity).toBe('month');
    expect(a.trend.map((t) => t.total)).toEqual([0, 1000, 700, 200]);
    expect(a.trend[2].byCategory).toEqual({ food: 400, fun: 300 });
    expect(a.kpis.averagePerMonth).toBe(475);
  });

  it('ranks labels and merchants, ignoring net-negative ones', () => {
    const a = analyse(items, period('2026-11'));
    expect(a.topLabels.map((e) => e.name)).toEqual(['food', 'fun']);
    expect(a.topMerchants).toEqual([{ name: 'Kino', cents: 300, count: 1, categoryIds: ['fun'] }]);
    expect(a.merchantCount).toBe(1);
  });

  it('lists the categories behind a label, biggest spend first', () => {
    const a = analyse(
      [
        item('2026-11-01', 100, 'food', { label: 'Amazon' }),
        item('2026-11-02', 900, 'fun', { label: 'AMAZON ' }),
        item('2026-11-03', 200, 'food', { label: 'amazon' }),
      ],
      period('2026-11'),
    );
    expect(a.topLabels).toEqual([{ name: 'Amazon', cents: 1200, count: 3, categoryIds: ['fun', 'food'] }]);
  });
});
