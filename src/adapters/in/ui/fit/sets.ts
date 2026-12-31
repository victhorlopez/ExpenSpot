import type { LoggedExercise } from '../../../../domain/training';

/** "60 kg × 10, 9, ✓": a tick is a set whose reps were not written down. */
export const setsText = ({ weight, reps }: Pick<LoggedExercise, 'weight' | 'reps'>): string =>
  `${weight ? `${weight} kg ` : ''}× ${reps.map((r) => r || '✓').join(', ')}`;
