// Driving ports: FitSpot's use cases offered to the UI.
import type { DietSettings, Food, Macros } from '../../domain/diet';
import type { HealthProfile, WeighIn } from '../../domain/health';
import type { MealPreset, StarterMeal } from '../../domain/mealPresets';
import type { StarterFood } from '../../domain/starterFoods';
import type { ActiveWorkout, Frequency, Routine, TrainingSession } from '../../domain/training';
import type { Split } from '../../domain/trainingTemplates';

export interface NewRoutineInput extends Frequency {
  readonly split: Split;
  readonly startDate: string;
}

/** FitSpot's training: the routine that fills the calendar, and what was done. */
export interface TrainingUseCases {
  routine(): Promise<Routine | undefined>;
  /** Makes a routine from a split, in place of the one there is. */
  create(input: NewRoutineInput): Promise<Routine>;
  save(routine: Routine): Promise<Routine>;
  /** The log of what was done stays. */
  remove(): Promise<void>;
  /** Rests on a training day, moving the rest of the routine by one day, or undoes that. */
  setExtraRest(date: string, rest: boolean): Promise<void>;
  /** Leaves the workouts of these days out, or takes that back. The other days stay as they are. */
  setSkipped(dates: readonly string[], skipped: boolean): Promise<void>;
  /** Does a missed workout on a later day; everything after it moves along. */
  moveWorkout(from: string, to: string): Promise<void>;
  sessions(): Promise<TrainingSession[]>;
  removeSession(date: string): Promise<void>;

  /** The workout being done, if any. It and its changes are kept on the device. */
  active(): ActiveWorkout | undefined;
  /** Starts the workout of a day, or opens what was saved for it to change it. */
  start(date: string): Promise<ActiveWorkout>;
  change(active: ActiveWorkout): void;
  /** Saves it as done, in place of what was saved for that day. */
  finish(): Promise<void>;
  discard(): void;
}

export interface WeighInInput {
  /** Set to change an existing one. */
  readonly id?: string;
  readonly time: string;
  readonly kg: number;
  readonly fatPct?: number;
}

export interface WeighInPreview {
  readonly fresh: readonly WeighIn[];
  /** Already here from an earlier import, or deleted since. */
  readonly known: number;
  /** Rows that are not a person's weight. */
  readonly skipped: number;
}

/** FitSpot's health: weigh-ins, and the height and goal they are compared with. */
export interface HealthUseCases {
  /** Newest first. */
  weighIns(): Promise<WeighIn[]>;
  save(input: WeighInInput): Promise<void>;
  remove(id: string): Promise<void>;
  /** Reads Zepp Life's export without saving anything. */
  preview(file: string): Promise<WeighInPreview>;
  import(weighIns: readonly WeighIn[]): Promise<void>;
  /** Whether `pull` works here: it needs the Google sign-in and the relay. */
  readonly canPull: boolean;
  /** Fetches the new weigh-ins from Zepp Life and says how many there were. */
  pull(): Promise<number>;
  profile(): Promise<HealthProfile>;
  saveProfile(profile: Pick<HealthProfile, 'heightCm' | 'goalKg'>): Promise<void>;
  /** The diet settings are kept with the profile, as they share the height. */
  saveDiet(diet: DietSettings, heightCm: number | undefined): Promise<void>;
}

/** Without an id it is a new one. */
export type FoodInput = Omit<Food, 'id'> & { readonly id?: string };

/** What the meals to start from and their foods are called. */
export interface StarterMealNames {
  readonly meals: Readonly<Record<StarterMeal, string>>;
  /** The first is for a food that has to be added; a food with any of them is the user's own. */
  readonly foods: Readonly<Record<StarterFood, readonly string[]>>;
}

/** FitSpot's diet: the foods of a day. The calories to reach are worked out from the health profile. */
export interface DietUseCases {
  /** Those that are eaten first, then by name. */
  foods(): Promise<Food[]>;
  saveFood(food: FoodInput): Promise<void>;
  addFoods(foods: readonly FoodInput[]): Promise<void>;
  setAmount(id: string, amount: number): Promise<void>;
  removeFood(id: string): Promise<void>;
  /** Macros eaten without a food in the list. */
  extra(): Promise<Macros>;
  saveExtra(extra: Macros): Promise<void>;

  /** By name. */
  presets(): Promise<MealPreset[]>;
  /** Saves what is eaten now as a preset: a new one, or in place of the one with this id. */
  savePreset(preset: { readonly id?: string; readonly name: string }): Promise<void>;
  removePreset(id: string): Promise<void>;
  /** Eats a preset in place of the foods of now. `chosen` are the food ids to take where there is a choice. */
  applyPreset(id: string, chosen: readonly string[]): Promise<void>;
  /** Makes the meals to start from out of the user's own foods, and returns the names of those that had to be added. */
  addStarterMeals(names: StarterMealNames): Promise<string[]>;
}
