import { describe, expect, it } from 'vitest';
import { monthlySavings, project } from './projection';
import type { SpendItem } from './spend';

let n = 0;
const item = (date: string, kind: SpendItem['kind'], cents: number): SpendItem =>
  ({ id: String(++n), date, kind, cents, categoryId: 'x', label: 'x' });

describe('monthlySavings', () => {
  it('averages complete months, without the first and the current one', () => {
    const items = [
      item('2026-08-28', 'spend', 99900),
      item('2026-09-01', 'income', 200000), item('2026-09-05', 'spend', 150000),
      item('2026-10-01', 'income', 200000), item('2026-10-05', 'spend', 130000), item('2026-10-09', 'spend', -10000),
      item('2026-11-01', 'income', 900000),
    ];
    expect(monthlySavings(items, '2026-11')).toEqual({ cents: 65000, period: { from: '2026-09', to: '2026-10' } });
  });

  it('uses the only complete month there is, and nothing when there is none', () => {
    expect(monthlySavings([item('2026-10-20', 'income', 5000)], '2026-11')).toEqual({ cents: 5000, period: { from: '2026-10', to: '2026-10' } });
    expect(monthlySavings([item('2026-11-01', 'income', 5000)], '2026-11')).toBeUndefined();
    expect(monthlySavings([], '2026-11')).toBeUndefined();
  });

  it('looks back 12 months at most', () => {
    const items = ['2024-01-01', '2025-10-31', '2025-11-01', '2026-10-01'].map((d) => item(d, 'income', 12000));
    expect(monthlySavings(items, '2026-11')).toEqual({ cents: 2000, period: { from: '2025-11', to: '2026-10' } });
  });

  it('counts empty months in between, but not those after the last transaction', () => {
    const items = ['2026-01-01', '2026-02-01', '2026-04-01'].map((d) => item(d, 'income', 30000));
    expect(monthlySavings(items, '2026-11')).toEqual({ cents: 20000, period: { from: '2026-02', to: '2026-04' } });
  });

  it('is negative when more was spent than earned', () => {
    expect(monthlySavings([item('2026-10-20', 'spend', 5000)], '2026-11')?.cents).toBe(-5000);
  });
});

describe('project', () => {
  const at = (yearlyReturn: number, startCents: number, monthlyCents: number, years = 1) =>
    project({ startCents, monthlyCents, from: '2026-11', years, scenarios: [{ id: 'expected', yearlyReturn }] });

  it('has one point a year, starting now', () => {
    const points = at(0, 0, 10000, 5);
    expect(points.map((p) => p.month)).toEqual(['2026-11', '2027-11', '2028-11', '2029-11', '2030-11', '2031-11']);
    expect(points[0].cents.expected).toBe(0);
  });

  it('only adds up without a return', () => {
    expect(at(0, 5000, 10000)[1]).toMatchObject({ contributedCents: 125000, cents: { expected: 125000 } });
  });

  it('adds monthly returns to the start and to what is saved', () => {
    // At 1% a month: 1000 € becomes 1126.83 €, and 100 € a month becomes 1268.25 €.
    expect(at(0.12, 100000, 0)[1].cents.expected).toBe(112683);
    expect(at(0.12, 0, 10000)[1]).toMatchObject({ contributedCents: 120000, cents: { expected: 126825 } });
  });

  it('has three scenarios that start together and end apart', () => {
    const points = project({ startCents: 100000, monthlyCents: 50000, from: '2026-11', years: 10 });
    expect(points[0].cents).toEqual({ cautious: 100000, expected: 100000, optimistic: 100000 });
    const { cautious, expected, optimistic } = points[10].cents;
    expect(points[10].contributedCents).toBeLessThan(cautious);
    expect(cautious).toBeLessThan(expected);
    expect(expected).toBeLessThan(optimistic);
  });
});
