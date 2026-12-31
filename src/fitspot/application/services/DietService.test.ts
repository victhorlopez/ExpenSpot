import { describe, expect, it } from 'vitest';
import { fromRows, toRows } from '../../../shared/adapters/google/rows';
import { checkRecord } from '../../../shared/domain/schema';
import { MEAL_PRESET } from '../../bootstrap/schemas';
import { InMemoryRecordStore } from '../../../shared/adapters/memory/InMemoryRecordStore';
import type { Food } from '../../domain/diet';
import type { MealPreset } from '../../domain/mealPresets';
import { STARTER_NAMES, type StarterFood } from '../../domain/starterFoods';
import { DietService } from './DietService';

const rice = { name: ' Rice ', unit: 'g', protein: 6.8, fat: 0.6, carbs: 77.7, amount: 0 } as const;

describe('DietService', () => {
  it('keeps foods, their amounts and the extra apart', async () => {
    let n = 0;
    const store = new InMemoryRecordStore<Food>();
    const svc = new DietService({ foods: store, presets: new InMemoryRecordStore<MealPreset>(), ids: { next: () => `id-${++n}` } });
    expect(await svc.extra()).toEqual({ protein: 0, fat: 0, carbs: 0 });
    await svc.addFoods([rice, { ...rice, name: 'Egg', unit: 'piece' }]);
    await svc.setAmount('id-1', 200);
    await svc.saveExtra({ protein: 10, fat: 0, carbs: 5 });
    expect((await svc.foods()).map((f) => [f.id, f.name, f.amount])).toEqual([['id-1', 'Rice', 200], ['id-2', 'Egg', 0]]);
    expect(await svc.extra()).toEqual({ protein: 10, fat: 0, carbs: 5 });
    await expect(svc.setAmount('id-1', NaN)).rejects.toThrow('amount');
    expect(fromRows(toRows(await store.list())).records).toEqual(await store.list());
    await svc.removeFood('id-1');
    expect((await svc.foods()).map((f) => f.id)).toEqual(['id-2']);
  });

  it('makes the meals from the foods of the user, and saves and eats presets', async () => {
    let n = 0;
    const foods = new InMemoryRecordStore<Food>();
    const presets = new InMemoryRecordStore<MealPreset>();
    const svc = new DietService({ foods, presets, ids: { next: () => `id-${++n}` } });
    const names = Object.fromEntries((Object.keys(STARTER_NAMES) as StarterFood[]).map((k) => [k, [STARTER_NAMES[k], k === 'rice' ? 'Arroz' : k]])) as unknown as Record<StarterFood, string[]>;
    // Their own rice, under its Spanish name, and an egg counted in grams.
    await svc.addFoods([{ ...rice, name: 'arroz', carbs: 70 }, { ...rice, name: 'Egg' }]);
    const added = await svc.addStarterMeals({ meals: { chicken: 'Chicken Meal', cod: 'Cod Meal', salmon: 'Salmon Meal' }, foods: names });
    expect([...added].sort()).toEqual(['Bread slice', 'Cheese (gratin)', 'Cheese slice (gouda)', 'Chicken', 'Cod', 'Egg', 'Nuts', 'Pasta', 'Salmon', 'Turkey', 'Whey']);
    const [chicken, ...rest] = await svc.presets();
    expect([chicken, ...rest].map((p) => p.name)).toEqual(['Chicken Meal', 'Cod Meal', 'Salmon Meal']);
    expect(chicken.items).toContainEqual({ foodId: 'id-1', amount: 200, insteadId: expect.any(String) });
    expect(fromRows(toRows(await presets.list())).records.map((r) => checkRecord(MEAL_PRESET, r as object))).toEqual((await presets.list()).map((value) => ({ value })));

    await svc.saveExtra({ protein: 10, fat: 0, carbs: 5 });
    await svc.applyPreset(chicken.id, []);
    const eatenNow = async () => (await svc.foods()).filter((f) => f.amount > 0);
    expect((await eatenNow()).map((f) => f.name).sort()).toEqual(['Bread slice', 'Cheese (gratin)', 'Cheese slice (gouda)', 'Chicken', 'Egg', 'Nuts', 'Turkey', 'Whey', 'arroz']);
    expect(await svc.extra()).toEqual({ protein: 10, fat: 0, carbs: 5 });

    await svc.setAmount('id-1', 250);
    await svc.savePreset({ id: chicken.id, name: ' Big chicken ' });
    await svc.savePreset({ name: 'Another' });
    expect((await svc.presets()).map((p) => p.name)).toEqual(['Another', 'Big chicken', 'Cod Meal', 'Salmon Meal']);
    expect((await svc.presets())[1].items).toContainEqual({ foodId: 'id-1', amount: 250, insteadId: expect.any(String) });
    await svc.removePreset(chicken.id);
    expect(await svc.presets()).toHaveLength(3);
    await expect(svc.savePreset({ name: ' ' })).rejects.toThrow('name');
  });
});
