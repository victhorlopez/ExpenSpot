import { describe, expect, it } from 'vitest';
import { kcalOf, type Food } from './diet';
import { applyPreset, checkPreset, choicesOf, foodsOf, isEaten, itemsFrom, presetMacros, sameKcal, STARTER_INSTEAD, STARTER_MEALS, type MealPreset, type StarterMeal } from './mealPresets';
import { STARTER_FOODS, STARTER_NAMES, type StarterFood } from './starterFoods';

const foods = (Object.keys(STARTER_FOODS) as StarterFood[]).map((k): Food => ({ id: k, name: STARTER_NAMES[k], ...STARTER_FOODS[k], amount: 0 }));
const food = (id: StarterFood) => foods.find((f) => f.id === id)!;
const meal = (m: StarterMeal): MealPreset => ({
  id: m,
  name: m,
  items: (Object.entries(STARTER_MEALS[m]) as [StarterFood, number][]).map(([foodId, amount]) => ({ foodId, amount, insteadId: STARTER_INSTEAD[foodId] })),
});
/** The list after some of it changed. */
const after = (changed: readonly Food[], list = foods) => list.map((f) => changed.find((c) => c.id === f.id) ?? f);
const eating = (list: readonly Food[]) => Object.fromEntries(list.filter((f) => f.amount > 0).map((f) => [f.id, f.amount]));

describe('meal presets', () => {
  it('come to the calories and macros they were made for', () => {
    const round = (m: StarterMeal, chosen?: string[]) => {
      const x = presetMacros(meal(m), foods, chosen);
      return [kcalOf(x), x.protein, x.fat, x.carbs].map(Math.round);
    };
    expect(round('chicken')).toEqual([1843, 154, 51, 193]);
    expect(round('cod')).toEqual([1792, 146, 48, 193]);
    expect(round('salmon')).toEqual([1819, 146, 52, 192]);
    expect(Math.abs(round('chicken', ['pasta'])[0] - 1843)).toBeLessThan(10);
  });

  it('swap rice for the pasta with the same calories, from the macros of now', () => {
    expect(sameKcal(food('rice'), 200, food('pasta'))).toBe(190);
    expect(sameKcal(food('rice'), 200, { ...food('pasta'), carbs: 36.5 })).toBeGreaterThan(300);
    expect(sameKcal(food('rice'), 200, { ...food('pasta'), protein: 0, fat: 0, carbs: 0 })).toBe(200);
    expect(sameKcal(food('rice'), 1, food('bread'))).toBe(0.5);
    expect(choicesOf([meal('chicken'), meal('cod')], foods).map((c) => c.map((f) => f.id))).toEqual([['rice', 'pasta']]);
  });

  it('take the place of what is eaten now', () => {
    const before = foods.map((f) => (f.id === 'lentils' ? { ...f, amount: 150 } : f.id === 'egg' ? { ...f, amount: 1 } : f));
    const changed = applyPreset(meal('chicken'), before, ['pasta']);
    expect(changed.map((f) => f.id)).not.toContain('egg'); // already 1
    const now = after(changed, before);
    expect(eating(now)).toEqual({ chicken: 200, nuts: 45, whey: 75, bread: 2, egg: 1, turkey: 20, gouda: 1, gratinCheese: 10, pasta: 190 });
    expect(now.find((f) => f.id === 'lentils')).toMatchObject({ amount: 0, usual: 150 });
  });

  it('know whether they are what is eaten now', () => {
    const rice = after(applyPreset(meal('cod'), foods));
    const pasta = after(applyPreset(meal('cod'), foods, ['pasta']));
    expect([rice, pasta, foods].map((list) => isEaten(meal('cod'), list))).toEqual([true, true, false]);
    expect(isEaten(meal('salmon'), rice)).toBe(false);
    expect(isEaten(meal('cod'), rice.map((f) => (f.id === 'nuts' ? { ...f, amount: 50 } : f)))).toBe(false);
    expect(isEaten(meal('cod'), rice.map((f) => (f.id === 'lentils' ? { ...f, amount: 50 } : f)))).toBe(false);
  });

  it('go on without foods that were deleted since', () => {
    const noTurkey = foods.filter((f) => f.id !== 'turkey');
    expect(foodsOf(meal('cod'), noTurkey)).toHaveLength(meal('cod').items.length - 1);
    expect(isEaten(meal('cod'), after(applyPreset(meal('cod'), noTurkey), noTurkey))).toBe(true);
    const noPasta = foods.filter((f) => f.id !== 'pasta');
    expect(choicesOf([meal('cod')], noPasta)).toEqual([]);
    expect(foodsOf(meal('cod'), noPasta, ['pasta']).map((f) => f.id)).toContain('rice');
  });

  it('are made from what is eaten, with the choice kept whichever food is eaten', () => {
    const now = after(applyPreset(meal('cod'), foods, ['pasta']));
    const items = itemsFrom(now, [meal('chicken')]);
    expect(items).toContainEqual({ foodId: 'pasta', amount: 190, insteadId: 'rice' });
    expect(items).toContainEqual({ foodId: 'nuts', amount: 45 });
    const both = now.map((f) => (f.id === 'rice' ? { ...f, amount: 50 } : f));
    expect(itemsFrom(both, [meal('chicken')])).toContainEqual({ foodId: 'rice', amount: 50 });
  });

  it('are checked', () => {
    expect(() => checkPreset(meal('cod'))).not.toThrow();
    expect(() => checkPreset({ ...meal('cod'), name: ' ' })).toThrow('name');
    expect(() => checkPreset({ ...meal('cod'), items: [] })).toThrow('food');
  });
});
