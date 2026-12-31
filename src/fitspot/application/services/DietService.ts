import { checkFood, checkMacros, NO_MACROS, sortFoods, withAmount, type Food, type Macros } from '../../domain/diet';
import { applyPreset, checkPreset, itemsFrom, STARTER_INSTEAD, STARTER_MEALS, type MealPreset, type StarterMeal } from '../../domain/mealPresets';
import { STARTER_FOODS, type StarterFood } from '../../domain/starterFoods';
import type { IdGenerator } from '../../../shared/application/ports';
import type { DietUseCases, FoodInput, StarterMealNames } from '../ports/in';
import type { FoodRepository, MealPresetRepository } from '../ports/out';

/** The row for macros without a food. */
const EXTRA_ID = 'extra';

export class DietService implements DietUseCases {
  constructor(private readonly d: { foods: FoodRepository; presets: MealPresetRepository; ids: IdGenerator }) {}

  async foods(): Promise<Food[]> {
    return sortFoods((await this.d.foods.list()).filter((f) => f.id !== EXTRA_ID));
  }

  async saveFood(input: FoodInput): Promise<void> {
    await this.addFoods([input]);
  }

  async addFoods(inputs: readonly FoodInput[]): Promise<void> {
    const foods = inputs.map((f): Food => ({ ...f, name: f.name.trim(), id: f.id ?? this.d.ids.next() }));
    foods.forEach(checkFood);
    await this.d.foods.saveMany(foods);
  }

  async setAmount(id: string, amount: number): Promise<void> {
    const food = (await this.d.foods.list()).find((f) => f.id === id);
    if (food) await this.saveFood(withAmount(food, amount));
  }

  async removeFood(id: string): Promise<void> {
    await this.d.foods.remove(id);
  }

  async extra(): Promise<Macros> {
    const { protein, fat, carbs } = (await this.d.foods.list()).find((f) => f.id === EXTRA_ID) ?? NO_MACROS;
    return { protein, fat, carbs };
  }

  async saveExtra({ protein, fat, carbs }: Macros): Promise<void> {
    checkMacros({ protein, fat, carbs });
    await this.d.foods.save({ id: EXTRA_ID, name: 'Extra', unit: 'piece', amount: 1, protein, fat, carbs });
  }

  async presets(): Promise<MealPreset[]> {
    return [...(await this.d.presets.list())].sort((a, b) => a.name.localeCompare(b.name));
  }

  async savePreset({ id, name }: { id?: string; name: string }): Promise<void> {
    const preset = { id: id ?? this.d.ids.next(), name: name.trim(), items: itemsFrom(await this.foods(), await this.presets()) };
    checkPreset(preset);
    await this.d.presets.save(preset);
  }

  async removePreset(id: string): Promise<void> {
    await this.d.presets.remove(id);
  }

  async applyPreset(id: string, chosen: readonly string[]): Promise<void> {
    const preset = (await this.d.presets.list()).find((p) => p.id === id);
    const changed = preset ? applyPreset(preset, await this.foods(), chosen) : [];
    if (changed.length) await this.d.foods.saveMany(changed);
  }

  async addStarterMeals(names: StarterMealNames): Promise<string[]> {
    const own = await this.foods();
    const added: Food[] = [];
    const plain = (name: string) => name.trim().toLowerCase();
    const idOf = (key: StarterFood): string => {
      const { unit } = STARTER_FOODS[key];
      // One counted in another unit would get a wrong amount.
      const known = [...own, ...added].find((f) => f.unit === unit && names.foods[key].some((n) => plain(n) === plain(f.name)));
      if (known) return known.id;
      const food: Food = { ...STARTER_FOODS[key], id: this.d.ids.next(), name: names.foods[key][0], amount: 0 };
      added.push(food);
      return food.id;
    };
    const presets = (Object.keys(STARTER_MEALS) as StarterMeal[]).map((meal): MealPreset => ({
      id: this.d.ids.next(),
      name: names.meals[meal],
      items: (Object.entries(STARTER_MEALS[meal]) as [StarterFood, number][]).map(([key, amount]) => {
        const instead = STARTER_INSTEAD[key];
        return { foodId: idOf(key), amount, ...(instead && { insteadId: idOf(instead) }) };
      }),
    }));
    if (added.length) await this.d.foods.saveMany(added);
    await this.d.presets.saveMany(presets);
    return added.map((f) => f.name);
  }
}
