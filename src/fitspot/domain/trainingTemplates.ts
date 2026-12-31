// The splits to start a routine from. Everything in them can be changed afterwards.
import type { Exercise, Workout } from './training';

export const SPLITS = ['ppl-ab', 'ppl', 'upper-lower', 'full-body', 'own'] as const;
export type Split = (typeof SPLITS)[number];
export const DEFAULT_SPLIT: Split = 'ppl-ab';

const ex = (sets: string, name: string): Exercise => ({ name, sets });
const superset = (sets: string, name: string): Exercise => ({ name, sets, superset: true });

const BACK = [ex('3x8-12', 'Pulldowns'), ex('3x8-12', 'Seated cable rows')];
const REAR_DELTS_AND_BICEPS = [ex('5x15-20', 'Face pulls'), ex('4x8-12', 'Hammer curls'), ex('4x8-12', 'Dumbbell curls')];
const PUSH = [
  ex('3x8-12', 'Incline dumbbell press'),
  ex('3x8-12', 'Triceps pushdowns'), superset('3x15-20', 'Lateral raises'),
  ex('3x8-12', 'Overhead triceps extensions'), superset('3x15-20', 'Lateral raises'),
];
const LEGS = [ex('2x5, 1x5+', 'Squat'), ex('3x8-12', 'Romanian deadlift'), ex('3x8-12', 'Leg press'), ex('3x8-12', 'Leg curls'), ex('5x8-12', 'Calf raises')];

const PULL_A = [
  ex('1x5+', 'Deadlift'), ...BACK,
  ex('3x8-12', 'Reverse pec deck'), ...REAR_DELTS_AND_BICEPS, ex('3-5', 'False muscle-ups'),
];
const PULL_B = [ex('4x5, 1x5+', 'Barbell rows'), ...BACK, ...REAR_DELTS_AND_BICEPS];
const PUSH_A = [ex('4x5, 1x5+', 'Bench press'), ex('3x8-12', 'Overhead press'), ...PUSH];
const PUSH_B = [ex('4x5, 1x5+', 'Overhead press'), ex('3x8-12', 'Bench press'), ...PUSH];

const TEMPLATES: Record<Split, readonly (readonly [string, readonly Exercise[]])[]> = {
  ppl: [['Pull', PULL_A], ['Push', PUSH_A], ['Legs', LEGS]],
  'ppl-ab': [['Pull A', PULL_A], ['Push A', PUSH_A], ['Legs A', LEGS], ['Pull B', PULL_B], ['Push B', PUSH_B], ['Legs B', LEGS]],
  'upper-lower': [
    ['Upper', [ex('4x5-8', 'Bench press'), ex('4x5-8', 'Barbell rows'), ex('3x8-12', 'Overhead press'), ex('3x8-12', 'Pulldowns'), ex('3x8-12', 'Dumbbell curls'), superset('3x8-12', 'Triceps pushdowns')]],
    ['Lower', LEGS],
  ],
  'full-body': [
    ['Full body A', [ex('3x5', 'Squat'), ex('3x5', 'Bench press'), ex('3x8-12', 'Barbell rows'), ex('3x8-12', 'Lateral raises'), ex('3x8-12', 'Dumbbell curls')]],
    ['Full body B', [ex('1x5', 'Deadlift'), ex('3x5', 'Overhead press'), ex('3x8-12', 'Pulldowns'), ex('3x8-12', 'Leg press'), ex('3x8-12', 'Triceps pushdowns')]],
  ],
  own: [['A', []]],
};

export const templateWorkouts = (split: Split): Workout[] =>
  TEMPLATES[split].map(([name, exercises], i) => ({ id: `w${i + 1}`, name, exercises }));

/** The usual frequency for each split, to start from. */
export const usualFrequency = (split: Split) =>
  split === 'full-body' ? { trainDays: 1, restDays: 1 } : split === 'upper-lower' ? { trainDays: 2, restDays: 1 } : { trainDays: 3, restDays: 1 };
