import { InMemoryRecordStore } from '../../shared/adapters/memory/InMemoryRecordStore';
import type { OpenStore } from '../../shared/bootstrap/stores';
import type { HealthProfileRepository, RoutineRepository, TrainingLogRepository, WeighInRepository } from '../application/ports/out';
import { demoData } from './demoData';

export interface FitStores {
  routines: RoutineRepository;
  trainingLog: TrainingLogRepository;
  weighIns: WeighInRepository;
  healthProfile: HealthProfileRepository;
}

/** People's data is saved under these names: never rename them. */
export const FIT_PLACES = {
  routines: { tab: 'TrainingRoutine', local: 'training-routine' },
  trainingLog: { tab: 'TrainingLog', local: 'training-log' },
  weighIns: { tab: 'Weights', local: 'weights' },
  healthProfile: { tab: 'HealthProfile', local: 'health-profile' },
} as const;

export const openFitStores = (open: OpenStore): FitStores => ({
  routines: open(FIT_PLACES.routines),
  trainingLog: open(FIT_PLACES.trainingLog),
  weighIns: open(FIT_PLACES.weighIns),
  healthProfile: open(FIT_PLACES.healthProfile),
});

export const demoFitStores = (): FitStores => {
  const { routine, trainingLog, weighIns, healthProfile } = demoData(new Date());
  return {
    routines: new InMemoryRecordStore([routine]),
    trainingLog: new InMemoryRecordStore(trainingLog),
    weighIns: new InMemoryRecordStore(weighIns),
    healthProfile: new InMemoryRecordStore([healthProfile]),
  };
};
