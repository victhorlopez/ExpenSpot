import { checkFood, checkMacros, NO_MACROS, sortFoods, withAmount, type Food, type Macros } from '../../domain/diet';
import type { IdGenerator } from '../../../shared/application/ports';
import type { DietUseCases, FoodInput } from '../ports/in';
import type { FoodRepository } from '../ports/out';

/** The row for macros without a food. */
const EXTRA_ID = 'extra';

export class DietService implements DietUseCases {
  constructor(private readonly d: { foods: FoodRepository; ids: IdGenerator }) {}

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
}
