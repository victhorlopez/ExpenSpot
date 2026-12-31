// FitSpot's composition root: the only place that knows which adapter implements which of its ports.
import { RandomIdGenerator } from '../../shared/adapters/ids/RandomIdGenerator';
import { DeviceCopyStore, forgetDeviceCopy, hasDeviceCopy } from '../../shared/adapters/local/DeviceCopyStore';
import type { SyncedStore } from '../../shared/application/ports';
import { LocalActiveWorkoutStore } from '../adapters/local/LocalActiveWorkoutStore';
import { InMemoryActiveWorkoutStore } from '../adapters/memory/InMemoryActiveWorkoutStore';
import { zeppApi, zeppViaAppsScript } from '../adapters/zepp/ZeppApi';
import { zeppCsv } from '../adapters/zepp/zeppCsv';
import type { DietUseCases, HealthUseCases, TrainingUseCases } from '../application/ports/in';
import type { ActiveWorkoutStore } from '../application/ports/out';
import { DietService } from '../application/services/DietService';
import { HealthService } from '../application/services/HealthService';
import { TrainingService } from '../application/services/TrainingService';
import type { FitStores } from './stores';

export interface FitServices {
  training: TrainingUseCases;
  health: HealthUseCases;
  diet: DietUseCases;
  /** Changes that wait on this device. */
  fitSync: SyncedStore;
  /** True when FitSpot works from this device's copy, without the spreadsheet. */
  fitOffline: boolean;
}

/** People's data is saved under these names: never rename them. */
const deviceKeys = (owner: string) => ({
  routines: `expenspot:fit:${owner}:routine`,
  trainingLog: `expenspot:fit:${owner}:log`,
  weighIns: `expenspot:fit:${owner}:weights`,
  healthProfile: `expenspot:fit:${owner}:profile`,
  foods: `expenspot:fit:${owner}:foods`,
  mealPresets: `expenspot:fit:${owner}:meal-presets`,
});
/** A device that was last signed in before there were foods or meal presets has no copy of them, and still works offline. */
export const hasFitCopy = (owner: string): boolean => {
  const { foods: _foods, mealPresets: _mealPresets, ...needed } = deviceKeys(owner);
  return Object.values(needed).every((key) => hasDeviceCopy(key));
};
const activeKey = (owner: string) => `expenspot:fit:${owner}:active`;

/** Whether this device has changes that never reached the spreadsheet. */
export const fitChangesWaiting = (owner: string): boolean =>
  Object.values(deviceKeys(owner)).some((key) => new DeviceCopyStore(key).waiting() > 0);

/** Signing out leaves nothing behind, except what is unfinished or never reached the spreadsheet. */
export const forgetFitOnDevice = (email: string): void => {
  for (const key of Object.values(deviceKeys(email))) forgetDeviceCopy(key);
};

/** FitSpot is used in the gym, so it keeps a copy on the device that works without a connection or sign-in. */
export const createFitServices = ({
  stores,
  profile,
  demo,
  google,
  lastEmail,
}: {
  /** The spreadsheet's when signed in. */
  stores: FitStores;
  profile: string;
  /** True when nothing may be saved: sample data, or an exported spreadsheet in development. */
  demo: boolean;
  google?: { email: string; accessToken: string };
  /** Who used the app last, when not signed in: their training goes on offline. */
  lastEmail?: string | null;
}): FitServices => {
  const owner = google?.email ?? lastEmail;
  const ids = new RandomIdGenerator();
  const relayScript = import.meta.env.VITE_COMDIRECT_SCRIPT_ID;
  const scale = google && relayScript ? zeppApi(zeppViaAppsScript(google.accessToken, relayScript)) : undefined;
  const services = (s: FitStores, active: ActiveWorkoutStore) => ({
    training: new TrainingService({ routines: s.routines, log: s.trainingLog, active }),
    health: new HealthService({ weighIns: s.weighIns, profiles: s.healthProfile, file: zeppCsv, scale, ids }),
    diet: new DietService({ foods: s.foods, presets: s.mealPresets, ids }),
  });
  if (owner && (google || hasFitCopy(owner))) {
    const keys = deviceKeys(owner);
    const sheet = google ? stores : undefined;
    const copies = {
      routines: new DeviceCopyStore(keys.routines, sheet?.routines),
      trainingLog: new DeviceCopyStore(keys.trainingLog, sheet?.trainingLog),
      weighIns: new DeviceCopyStore(keys.weighIns, sheet?.weighIns),
      healthProfile: new DeviceCopyStore(keys.healthProfile, sheet?.healthProfile),
      foods: new DeviceCopyStore(keys.foods, sheet?.foods),
      mealPresets: new DeviceCopyStore(keys.mealPresets, sheet?.mealPresets),
    };
    const all: SyncedStore[] = Object.values(copies);
    const fitSync: SyncedStore = {
      waiting: () => all.reduce((n, c) => n + c.waiting(), 0),
      sync: async () => {
        for (const c of all) await c.sync();
      },
    };
    return { ...services(copies, new LocalActiveWorkoutStore(activeKey(owner))), fitSync, fitOffline: !google };
  }
  const active = demo ? new InMemoryActiveWorkoutStore() : new LocalActiveWorkoutStore(activeKey(profile));
  return { ...services(stores, active), fitSync: { waiting: () => 0, sync: async () => {} }, fitOffline: false };
};
