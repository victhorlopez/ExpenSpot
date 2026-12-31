import type { Food } from './diet';

/** English names; the other languages translate them. */
export const STARTER_NAMES = {
  salmon: 'Salmon',
  oliveOil: 'Olive oil',
  lentils: 'Lentils',
  nuts: 'Nuts',
  bread: 'Bread slice',
  egg: 'Egg',
  rice: 'Rice',
  whey: 'Whey',
  turkey: 'Turkey',
  pasta: 'Pasta',
  spaghetti: 'Spaghetti',
  cod: 'Cod',
  gouda: 'Cheese slice (gouda)',
  otherCheese: 'Cheese slice (other)',
  gratinCheese: 'Cheese (gratin)',
  chicken: 'Chicken',
};
export type StarterFood = keyof typeof STARTER_NAMES;

const per100 = (protein: number, fat: number, carbs: number, usual: number) => ({ unit: 'g', protein, fat, carbs, usual }) as const;
const perPiece = (protein: number, fat: number, carbs: number, usual: number) => ({ unit: 'piece', protein, fat, carbs, usual }) as const;

/** A list to start from, with the macros of the diet spreadsheet this page replaces and a common portion. */
export const STARTER_FOODS: Record<StarterFood, Omit<Food, 'id' | 'name' | 'amount'>> = {
  salmon: per100(20, 11, 0, 150),
  oliveOil: per100(0, 100, 0, 10),
  lentils: per100(9.6, 2, 26, 200),
  nuts: per100(6.1, 71, 4.6, 20),
  bread: perPiece(3.3, 1.1, 16.2, 2),
  egg: perPiece(6.29, 4.97, 0.36, 2),
  rice: per100(6.8, 0.6, 77.7, 80),
  whey: per100(85, 2, 4, 30),
  turkey: per100(32, 11, 0, 150),
  pasta: per100(13.5, 1.3, 73, 80),
  spaghetti: per100(13, 2.5, 64, 80),
  cod: per100(19.2, 0.39, 0, 200),
  gouda: perPiece(6.2, 3.6, 0, 1),
  // The spreadsheet has the figures of cod for these two.
  otherCheese: per100(19.2, 0.39, 0, 20),
  gratinCheese: per100(19.2, 0.39, 0, 10),
  chicken: per100(23, 1.5, 0, 150),
};
