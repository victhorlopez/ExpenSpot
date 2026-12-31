// Presets: foods and amounts that fill a day in one go. They refer to the foods of the list, so the macros are always the user's own. Pure.
import { eaten, kcalOf, totalOf, withAmount, type Food, type Macros } from './diet';
import { FitError } from './fitError';
import type { StarterFood } from './starterFoods';

export interface PresetItem {
  readonly foodId: string;
  /** Grams or pieces. */
  readonly amount: number;
  /** A food that can take its place, in the amount with the same calories: pasta for rice. */
  readonly insteadId?: string;
}

/** One row in the MealPresets tab. */
export interface MealPreset {
  readonly id: string;
  readonly name: string;
  readonly items: readonly PresetItem[];
}

export const checkPreset = (p: MealPreset): void => {
  if (!p.name.trim()) throw new FitError('presetNameRequired');
  if (!p.items.length) throw new FitError('presetEmpty');
};

/** How much of one food has the calories of an amount of another, as a round amount. */
export const sameKcal = (from: Food, amount: number, to: Food): number => {
  const each = kcalOf(eaten({ ...to, amount: 1 }));
  if (!each) return amount;
  const step = to.unit === 'g' ? 5 : 0.5;
  return Math.max(step, Math.round(kcalOf(eaten({ ...from, amount })) / each / step) * step);
};

/** The two ways to eat an item. The second is only there when both foods are. */
const waysOf = (item: PresetItem, foods: readonly Food[]): Food[] => {
  const food = foods.find((f) => f.id === item.foodId);
  const other = foods.find((f) => f.id === item.insteadId);
  if (!food) return [];
  return [withAmount(food, item.amount), ...(other ? [withAmount(other, sameKcal(food, item.amount, other))] : [])];
};

/** The foods of a preset with their amounts. `chosen` are the ids to take where there is a choice. Foods deleted since are left out. */
export const foodsOf = (p: MealPreset, foods: readonly Food[], chosen: readonly string[] = []): Food[] =>
  p.items.flatMap((item) => {
    const ways = waysOf(item, foods);
    return ways.find((f) => chosen.includes(f.id)) ?? ways[0] ?? [];
  });

export const presetMacros = (p: MealPreset, foods: readonly Food[], chosen?: readonly string[]): Macros => totalOf(foodsOf(p, foods, chosen).map(eaten));

/** The foods that change when a preset takes the place of what is eaten now. */
export const applyPreset = (p: MealPreset, foods: readonly Food[], chosen?: readonly string[]): Food[] => {
  const next = new Map(foodsOf(p, foods, chosen).map((f) => [f.id, f]));
  return foods.flatMap((f) => next.get(f.id) ?? (f.amount > 0 ? withAmount(f, 0) : [])).filter((f) => f.amount !== foods.find((o) => o.id === f.id)!.amount);
};

/** Whether what is eaten now is exactly this preset, with either food where there is a choice. */
export const isEaten = (p: MealPreset, foods: readonly Food[]): boolean => {
  const now = new Map(foods.filter((f) => f.amount > 0).map((f) => [f.id, f.amount]));
  // Foods deleted since do not count.
  const items = p.items.map((item) => waysOf(item, foods)).filter((ways) => ways.length);
  return now.size === items.length && items.every((ways) => ways.some((f) => now.get(f.id) === f.amount));
};

/** The foods to choose between, once each: [rice, pasta]. */
export const choicesOf = (presets: readonly MealPreset[], foods: readonly Food[]): (readonly [Food, Food])[] => {
  const found = new Map<string, readonly [Food, Food]>();
  for (const item of presets.flatMap((p) => p.items)) {
    const [food, other] = waysOf(item, foods);
    if (food && other) {
      const key = [food.id, other.id].sort().join();
      if (!found.has(key)) found.set(key, [food, other]);
    }
  }
  return [...found.values()];
};

/** What is eaten now, as the items of a preset. A choice known from other presets is offered here too. */
export const itemsFrom = (foods: readonly Food[], presets: readonly MealPreset[]): PresetItem[] => {
  const eatenNow = foods.filter((f) => f.amount > 0);
  const choices = choicesOf(presets, foods);
  return eatenNow.map(({ id, amount }) => {
    const pair = choices.find((c) => c.some((f) => f.id === id));
    const other = pair?.find((f) => f.id !== id);
    return { foodId: id, amount, ...(other && !eatenNow.some((f) => f.id === other.id) && { insteadId: other.id }) };
  });
};

const EVERY_MEAL = { whey: 75, bread: 2, egg: 1, turkey: 20, gouda: 1, gratinCheese: 10 } as const;

/** Meals to start from. The nuts make up for the fat that chicken and cod do not have. */
export const STARTER_MEALS = {
  chicken: { chicken: 200, rice: 200, nuts: 45, ...EVERY_MEAL },
  cod: { cod: 200, rice: 200, nuts: 45, ...EVERY_MEAL },
  salmon: { salmon: 200, rice: 200, nuts: 20, ...EVERY_MEAL },
} satisfies Record<string, Partial<Record<StarterFood, number>>>;
export type StarterMeal = keyof typeof STARTER_MEALS;

export const STARTER_INSTEAD: Partial<Record<StarterFood, StarterFood>> = { rice: 'pasta' };
