import { describe, expect, it } from 'vitest';
import { checkProfile, checkWeighIn, goalDate, metricOf, progress, weeklyPace, type WeighIn } from './health';

const now = new Date('2026-12-31T12:00:00Z');
const ago = (days: number, kg: number, extra: Partial<WeighIn> = {}): WeighIn => ({
  id: `${days}`, time: new Date(now.getTime() - days * 86_400_000).toISOString(), kg, ...extra,
});

describe('progress', () => {
  it('compares the latest with the first in the range, whatever the order', () => {
    const list = [ago(0, 78), ago(200, 84), ago(20, 80), ago(10, 77)];
    expect(progress(list, 'kg', 'month', now)).toMatchObject({ latest: 78, change: -2, min: 77, max: 80 });
    expect(progress(list, 'kg', 'year', now)?.change).toBe(-6);
    expect(progress(list, 'kg', 'month', now)?.average).toBeCloseTo(78.33, 2);
  });

  it('leaves out weigh-ins without the figure', () => {
    const list = [ago(5, 80, { fatPct: 20 }), ago(3, 79), ago(1, 78, { fatPct: 19 })];
    expect(progress(list, 'fatPct', 'all', now)?.points).toHaveLength(2);
    expect(progress(list, 'boneKg', 'all', now)).toBeUndefined();
    expect(progress([ago(1, 78)], 'kg', 'all', now)?.change).toBeUndefined();
    expect(progress([ago(90, 78)], 'kg', 'month', now)).toBeUndefined();
  });

  it('works out the BMI only with a height', () => {
    expect(metricOf(ago(0, 73), 'bmi', 175)).toBeCloseTo(23.84, 2);
    expect(metricOf(ago(0, 73), 'bmi')).toBeUndefined();
  });
});

describe('pace and goal', () => {
  it('fits a line through the last four weeks', () => {
    expect(weeklyPace([ago(100, 120), ago(21, 81.5), ago(14, 81), ago(7, 80.5), ago(0, 80)], now)).toBeCloseTo(-0.5, 5);
    expect(weeklyPace([ago(2, 81), ago(1, 80), ago(0, 80)], now)).toBeUndefined();
    expect(weeklyPace([ago(20, 81), ago(0, 80)], now)).toBeUndefined();
  });

  it('says when the goal is reached, only when heading there', () => {
    expect(goalDate(80, 78, -0.5, now)?.toISOString().slice(0, 10)).toBe('2027-01-28');
    expect(goalDate(80, 78, 0.5, now)).toBeUndefined();
    expect(goalDate(80, 78, 0, now)).toBeUndefined();
    expect(goalDate(80, 78, -0.001, now)).toBeUndefined();
    expect(goalDate(78, 78, -0.5, now)).toBeUndefined();
  });
});

describe('checks', () => {
  it('refuses what cannot be right', () => {
    expect(() => checkWeighIn(ago(0, 7.5))).toThrow('20 and 300');
    expect(() => checkWeighIn({ ...ago(0, 75), time: 'x' })).toThrow('Invalid date');
    expect(() => checkWeighIn(ago(0, 75, { fatPct: 95 }))).toThrow('body fat');
    expect(() => checkProfile({ id: 'p', heightCm: 1.78 })).toThrow('height');
    expect(() => checkProfile({ id: 'p', goalKg: 7 })).toThrow('20 and 300');
    checkProfile({ id: 'p' });
  });
});
