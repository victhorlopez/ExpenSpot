import { InMemoryRecordStore } from '../../shared/adapters/memory/InMemoryRecordStore';
import type { OpenStore } from '../../shared/bootstrap/stores';
import type { FoodRepository, HealthProfileRepository, MealPresetRepository, RoutineRepository, TrainingLogRepository, WeighInRepository } from '../application/ports/out';
import { demoData } from './demoData';
import { FOOD, HEALTH_PROFILE, MEAL_PRESET, ROUTINE, TRAINING_SESSION, WEIGH_IN } from './schemas';

export interface FitStores {
  routines: RoutineRepository;
  trainingLog: TrainingLogRepository;
  weighIns: WeighInRepository;
  healthProfile: HealthProfileRepository;
  foods: FoodRepository;
  mealPresets: MealPresetRepository;
}

/** People's data is saved under these names: never rename them. */
export const FIT_PLACES = {
  routines: { tab: 'TrainingRoutine', local: 'training-routine', schema: ROUTINE },
  trainingLog: { tab: 'TrainingLog', local: 'training-log', schema: TRAINING_SESSION },
  weighIns: { tab: 'Weights', local: 'weights', schema: WEIGH_IN },
  healthProfile: { tab: 'HealthProfile', local: 'health-profile', schema: HEALTH_PROFILE },
  foods: { tab: 'Foods', local: 'foods', schema: FOOD },
  mealPresets: { tab: 'MealPresets', local: 'meal-presets', schema: MEAL_PRESET },
} as const;

export const openFitStores = (open: OpenStore): FitStores => ({
  routines: open(FIT_PLACES.routines),
  trainingLog: open(FIT_PLACES.trainingLog),
  weighIns: open(FIT_PLACES.weighIns),
  healthProfile: open(FIT_PLACES.healthProfile),
  foods: open(FIT_PLACES.foods),
  mealPresets: open(FIT_PLACES.mealPresets),
});

export const demoFitStores = (): FitStores => {
  const { routine, trainingLog, weighIns, healthProfile, foods, mealPresets } = demoData(new Date());
  return {
    routines: new InMemoryRecordStore([routine]),
    trainingLog: new InMemoryRecordStore(trainingLog),
    weighIns: new InMemoryRecordStore(weighIns),
    healthProfile: new InMemoryRecordStore([healthProfile]),
    foods: new InMemoryRecordStore(foods),
    mealPresets: new InMemoryRecordStore(mealPresets),
  };
};
