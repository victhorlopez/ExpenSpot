// What a row in each of FitSpot's tabs must look like. The compiler checks them against the records.
import { date, group, id, list, number, option, optional, text, time, type Schema } from '../../shared/domain/schema';
import { ACTIVITY, TARGETS, type Activity, type DietSettings, type Food } from '../domain/diet';
import type { HealthProfile, WeighIn } from '../domain/health';
import type { MealPreset } from '../domain/mealPresets';
import type { Routine, TrainingSession } from '../domain/training';

export const ROUTINE: Schema<Routine> = {
  id: id(),
  trainDays: number(),
  restDays: number(),
  startDate: date(),
  workouts: list(),
  extraRestDates: list(),
  skippedDates: list(),
};

export const TRAINING_SESSION: Schema<TrainingSession> = { id: id(), date: date(), workoutId: text(), workoutName: text(), exercises: list() };

export const WEIGH_IN: Schema<WeighIn> = {
  id: id(),
  time: time(),
  kg: number(),
  fatPct: optional(number()),
  waterPct: optional(number()),
  muscleKg: optional(number()),
  boneKg: optional(number()),
  visceralFat: optional(number()),
  basalKcal: optional(number()),
};

const DIET: Schema<DietSettings> = {
  sex: optional(option(['male', 'female'])),
  birthDate: optional(date()),
  activity: optional(option(Object.keys(ACTIVITY) as Activity[])),
  target: optional(option(TARGETS)),
  losePct: optional(number()),
  gainPct: optional(number()),
  basalKcal: optional(number()),
  ownKcal: optional(number()),
};

export const HEALTH_PROFILE: Schema<HealthProfile> = {
  id: id(),
  heightCm: optional(number()),
  goalKg: optional(number()),
  removedIds: optional(list<string>()),
  diet: optional(group(DIET)),
};

export const MEAL_PRESET: Schema<MealPreset> = { id: id(), name: text(), items: list() };

export const FOOD: Schema<Food> = {
  id: id(),
  name: text(),
  unit: option(['g', 'piece']),
  amount: number(),
  usual: optional(number()),
  protein: number(),
  fat: number(),
  carbs: number(),
};
