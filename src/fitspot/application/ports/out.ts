// Driven ports: interfaces FitSpot needs; adapters implement them.
import type { RecordStore } from '../../../shared/application/ports';
import type { Food } from '../../domain/diet';
import type { HealthProfile, WeighIn } from '../../domain/health';
import type { MealPreset } from '../../domain/mealPresets';
import type { ActiveWorkout, Routine, TrainingSession } from '../../domain/training';

export type RoutineRepository = RecordStore<Routine>;
export type TrainingLogRepository = RecordStore<TrainingSession>;

export type WeighInRepository = RecordStore<WeighIn>;
export type HealthProfileRepository = RecordStore<HealthProfile>;

export type FoodRepository = RecordStore<Food>;
export type MealPresetRepository = RecordStore<MealPreset>;

/** Reads weigh-ins from the text of a file another app exported. */
export interface WeighInFileReader {
  read(file: string): { weighIns: WeighIn[]; /** Rows without a usable weight. */ skipped: number };
}

/** Weigh-ins straight from where the scale keeps them. */
export interface ScaleRecords {
  /** All from this time on, in epoch milliseconds. */
  since(from: number): Promise<WeighIn[]>;
}

/** The workout being done, on this device only. */
export interface ActiveWorkoutStore {
  get(): ActiveWorkout | undefined;
  /** undefined forgets it. */
  set(active: ActiveWorkout | undefined): void;
}
