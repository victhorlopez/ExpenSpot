import { describe, expect, it } from 'vitest';
import { ACTIVITY, activityFor, ageOn, basalKcal, checkDiet, checkFood, dietPlan, eaten, firstAmount, kcalOf, sortFoods, stepAmount, totalOf, withAmount, type Activity, type Food } from './diet';
import { STARTER_FOODS, STARTER_NAMES, type StarterFood } from './starterFoods';

const TODAY = '2026-12-31';
const food = (k: StarterFood, amount: number): Food => ({ id: k, name: STARTER_NAMES[k], ...STARTER_FOODS[k], amount });

describe('diet plan', () => {
  it('gives the macros of the spreadsheet', () => {
    const { kcal, macros, targets, basal } = dietPlan({ basalKcal: 1729, ownKcal: 1850 }, { kg: 73 }, 'light', TODAY);
    expect([kcal, basal]).toEqual([1850, 1729]);
    expect(macros!.protein).toBeCloseTo(146);
    expect(macros!.fat).toBeCloseTo(51.1);
    expect(macros!.carbs).toBeCloseTo(201.525);
    expect(targets!.maintain).toBeCloseTo(2377.4, 1);
    expect(targets!.lose).toBeCloseTo(2377.375 * 0.85);
    expect(targets!.gain).toBeCloseTo(2377.375 * 1.1);
  });

  it('works out the basal metabolism once everything for it is there', () => {
    const body = { kg: 80, heightCm: 180 };
    const birthDate = '1996-12-31';
    expect(basalKcal({ sex: 'male', birthDate }, body, TODAY)).toBe(800 + 1125 - 150 + 5);
    expect(basalKcal({ sex: 'female', birthDate }, body, TODAY)).toBe(800 + 1125 - 150 - 161);
    expect(basalKcal({ birthDate }, body, TODAY)).toBeUndefined();
    expect(basalKcal({ sex: 'male' }, body, TODAY)).toBeUndefined();
    expect(basalKcal({ sex: 'male', birthDate }, { kg: 80 }, TODAY)).toBeUndefined();
    expect(dietPlan({}, {}, 'light', TODAY)).toMatchObject({ kcal: undefined, macros: undefined, belowBasal: false, noRoomForCarbs: false });
    expect([ageOn('1996-12-31', TODAY), ageOn('1997-01-01', TODAY)]).toEqual([30, 29]);
  });

  it('uses every activity factor, the chosen target and its percentage', () => {
    for (const a of Object.keys(ACTIVITY) as Activity[])
      expect(dietPlan({ basalKcal: 2000 }, {}, a, TODAY).kcal).toBeCloseTo(2000 * ACTIVITY[a]);
    expect(dietPlan({ basalKcal: 2000, target: 'lose', losePct: 20 }, {}, 'sedentary', TODAY).kcal).toBeCloseTo(1920);
    expect(dietPlan({ basalKcal: 2000, target: 'gain', gainPct: 0 }, {}, 'sedentary', TODAY).kcal).toBeCloseTo(2400);
    expect([0, 3, 5.25, 7].map(activityFor)).toEqual(['sedentary', 'light', 'moderate', 'hard']);
  });

  it('warns about targets that are too low', () => {
    const plan = dietPlan({ basalKcal: 1729, ownKcal: 900 }, { kg: 73 }, 'light', TODAY);
    expect(plan).toMatchObject({ belowBasal: true, noRoomForCarbs: true, macros: { carbs: 0 } });
  });
});

describe('foods', () => {
  it('add up to what the spreadsheet says', () => {
    const total = totalOf([
      food('salmon', 350), food('oliveOil', 5), food('nuts', 20), food('bread', 2), food('egg', 1), food('rice', 200),
      food('whey', 75), food('gouda', 1), food('gratinCheese', 10), food('turkey', 0),
    ].map(eaten));
    expect(total.protein).toBeCloseTo(169.58);
    expect(total.fat).toBeCloseTo(71.209);
    expect(total.carbs).toBeCloseTo(192.08);
    expect(kcalOf(total)).toBeCloseTo(2087.521);
  });

  it('come with those that are eaten first', () => {
    expect(sortFoods([food('cod', 0), food('rice', 1), food('egg', 1), food('bread', 0)]).map((f) => f.id)).toEqual(['egg', 'rice', 'bread', 'cod']);
  });

  it('go up and down in round steps, and remember their amount when taken out', () => {
    expect([0, 45, 50, 123].map((a) => stepAmount('g', a, true))).toEqual([5, 50, 60, 130]);
    expect([5, 3, 50, 60, 123].map((a) => stepAmount('g', a, false))).toEqual([5, 3, 45, 50, 120]);
    expect([stepAmount('piece', 1.5, true), stepAmount('piece', 1.5, false), stepAmount('piece', 1, false)]).toEqual([2, 1, 1]);
    const out = withAmount(food('rice', 200), 0);
    expect([out.amount, firstAmount(out), firstAmount(withAmount(out, 0))]).toEqual([0, 200, 200]);
    expect(firstAmount({ ...food('rice', 0), usual: undefined })).toBe(100);
  });

  it('are checked, as are the settings', () => {
    for (const k of Object.keys(STARTER_FOODS) as StarterFood[]) expect(() => checkFood(food(k, 0))).not.toThrow();
    expect(() => checkFood({ ...food('egg', 1), name: ' ' })).toThrow('name');
    expect(() => checkFood({ ...food('egg', 1), fat: NaN })).toThrow('0 or more');
    expect(() => checkFood({ ...food('rice', 1), fat: 50 })).toThrow('100 g');
    expect(() => checkFood(food('rice', -1))).toThrow('amount');
    expect(() => checkDiet({ birthDate: '2015-01-01' }, TODAY)).toThrow('18');
    expect(() => checkDiet({ ownKcal: NaN }, TODAY)).toThrow('500');
    expect(() => checkDiet({ losePct: 60 }, TODAY)).toThrow('percentage');
  });
});
