// Diet: how many calories and macros a day, and the foods that add up to them. Pure.
import { FitError } from './fitError';

/** Daily energy as a multiple of the basal metabolism. */
export const ACTIVITY = { sedentary: 1.2, light: 1.375, moderate: 1.55, hard: 1.725, veryHard: 1.9 } as const;
export type Activity = keyof typeof ACTIVITY;

export const TARGETS = ['lose', 'maintain', 'gain'] as const;
export type Target = (typeof TARGETS)[number];

/** How far below or above maintenance, in percent, unless the user says otherwise. */
export const DEFAULT_PCT = { lose: 15, gain: 10 } as const;

/** Kept with the health profile, as `diet`. */
export interface DietSettings {
  readonly sex?: 'male' | 'female';
  /** YYYY-MM-DD. */
  readonly birthDate?: string;
  /** Left out: taken from the routine. */
  readonly activity?: Activity;
  readonly target?: Target;
  readonly losePct?: number;
  readonly gainPct?: number;
  /** Used instead of the formula. */
  readonly basalKcal?: number;
  /** Used instead of the calculated target. */
  readonly ownKcal?: number;
}

/** In grams. */
export interface Macros {
  readonly protein: number;
  readonly fat: number;
  readonly carbs: number;
}
export const MACROS = ['protein', 'fat', 'carbs'] as const;
export type Macro = (typeof MACROS)[number];

export const KCAL_PER_GRAM: Macros = { protein: 4, fat: 9, carbs: 4 };
const PROTEIN_PER_KG = 2;
const FAT_PER_KG = 0.7;

/** One row in the Foods tab: its macros per 100 g or per piece, and how much of it is eaten a day. */
export interface Food extends Macros {
  readonly id: string;
  readonly name: string;
  readonly unit: 'g' | 'piece';
  /** Grams or pieces; 0 keeps it in the list for later. */
  readonly amount: number;
  /** The amount to start with when it is eaten again. */
  readonly usual?: number;
}

const within = (n: number, low: number, high: number) => n >= low && n <= high;

/** Whole years on a day (YYYY-MM-DD). */
export const ageOn = (birthDate: string, day: string): number =>
  Number(day.slice(0, 4)) - Number(birthDate.slice(0, 4)) - (day.slice(5) < birthDate.slice(5) ? 1 : 0);

export const checkDiet = (d: DietSettings, today: string): void => {
  // The formula is for adults.
  if (d.birthDate !== undefined && !within(ageOn(d.birthDate, today), 18, 100)) throw new FitError('birthDateInvalid');
  for (const kcal of [d.basalKcal, d.ownKcal]) if (kcal !== undefined && !within(kcal, 500, 10_000)) throw new FitError('kcalInvalid');
  for (const pct of [d.losePct, d.gainPct]) if (pct !== undefined && !within(pct, 0, 50)) throw new FitError('percentInvalid');
};

export const checkMacros = (m: Macros): void => {
  if (!MACROS.every((k) => within(m[k], 0, 1000))) throw new FitError('macrosInvalid');
};

export const checkFood = (f: Food): void => {
  if (!f.name.trim()) throw new FitError('foodNameRequired');
  checkMacros(f);
  if (f.unit === 'g' && f.protein + f.fat + f.carbs > 100) throw new FitError('macrosOver100');
  if (!within(f.amount, 0, 10_000)) throw new FitError('amountInvalid');
};

export const activityFor = (workoutsPerWeek: number): Activity =>
  workoutsPerWeek <= 0 ? 'sedentary' : workoutsPerWeek <= 3 ? 'light' : workoutsPerWeek <= 5.5 ? 'moderate' : 'hard';

export interface Body {
  readonly kg?: number;
  readonly heightCm?: number;
}

/** What was typed, or else Mifflin-St Jeor; undefined while something for it is missing. */
export const basalKcal = (d: DietSettings, { kg, heightCm }: Body, today: string): number | undefined => {
  if (d.basalKcal !== undefined) return d.basalKcal;
  if (!kg || !heightCm || !d.sex || !d.birthDate) return undefined;
  return 10 * kg + 6.25 * heightCm - 5 * ageOn(d.birthDate, today) + (d.sex === 'male' ? 5 : -161);
};

export interface DietPlan {
  readonly basal?: number;
  readonly maintenance?: number;
  readonly targets?: Readonly<Record<Target, number>>;
  /** What to eat a day. */
  readonly kcal?: number;
  /** Needs the weight. */
  readonly macros?: Macros;
  readonly belowBasal: boolean;
  /** Protein and fat alone are already more than the calories. */
  readonly noRoomForCarbs: boolean;
}

export const dietPlan = (d: DietSettings, body: Body, activity: Activity, today: string): DietPlan => {
  const basal = basalKcal(d, body, today);
  const maintenance = basal && basal * ACTIVITY[activity];
  const targets = maintenance
    ? {
        lose: maintenance * (1 - (d.losePct ?? DEFAULT_PCT.lose) / 100),
        maintain: maintenance,
        gain: maintenance * (1 + (d.gainPct ?? DEFAULT_PCT.gain) / 100),
      }
    : undefined;
  const kcal = d.ownKcal ?? targets?.[d.target ?? 'maintain'];
  const { kg } = body;
  let macros: Macros | undefined;
  let left = 0;
  if (kcal && kg) {
    const protein = kg * PROTEIN_PER_KG;
    const fat = kg * FAT_PER_KG;
    left = kcal - protein * KCAL_PER_GRAM.protein - fat * KCAL_PER_GRAM.fat;
    macros = { protein, fat, carbs: Math.max(0, left / KCAL_PER_GRAM.carbs) };
  }
  return { basal, maintenance, targets, kcal, macros, belowBasal: !!kcal && !!basal && kcal < basal, noRoomForCarbs: left < 0 };
};

export const kcalOf = (m: Macros): number => MACROS.reduce((sum, k) => sum + m[k] * KCAL_PER_GRAM[k], 0);

/** What the amount of a food contains. */
export const eaten = (f: Food): Macros => {
  const times = f.unit === 'g' ? f.amount / 100 : f.amount;
  return { protein: f.protein * times, fat: f.fat * times, carbs: f.carbs * times };
};

export const NO_MACROS: Macros = { protein: 0, fat: 0, carbs: 0 };

export const totalOf = (list: readonly Macros[]): Macros =>
  list.reduce((a, b) => ({ protein: a.protein + b.protein, fat: a.fat + b.fat, carbs: a.carbs + b.carbs }), NO_MACROS);

/** With another amount; one that is no longer eaten remembers how much it was. */
export const withAmount = (f: Food, amount: number): Food => ({ ...f, amount, usual: amount > 0 ? f.usual : f.amount || f.usual });

/** How much of a food to begin with. */
export const firstAmount = (f: Food): number => f.usual || (f.unit === 'g' ? 100 : 1);

/** The next round amount up or down: small steps for small amounts. Never down to 0. */
export const stepAmount = (unit: Food['unit'], amount: number, up: boolean): number => {
  const step = unit === 'piece' ? 1 : (up ? amount < 50 : amount <= 50) ? 5 : 10;
  return up ? (Math.floor(amount / step) + 1) * step : Math.max(Math.min(step, amount), (Math.ceil(amount / step) - 1) * step);
};

/** Those that are eaten first, then by name. */
export const sortFoods = (foods: readonly Food[]): Food[] =>
  [...foods].sort((a, b) => Number(b.amount > 0) - Number(a.amount > 0) || a.name.localeCompare(b.name));
