// How each exercise goes from one time to the next, from the training log. Pure.
import type { LoggedExercise, Routine, TrainingSession } from './training';

/** An exercise on one day. */
export interface ExerciseDay {
  readonly date: string;
  readonly workoutId: string;
  readonly workoutName: string;
  /** As logged; more than one when the workout has the exercise twice. */
  readonly entries: readonly LoggedExercise[];
  /** The heaviest, when it was written as a number. */
  readonly weight?: number;
  readonly sets: number;
  /** All sets together; undefined when some were not written down. */
  readonly reps?: number;
}

export type Change = { readonly kind: 'weight' | 'reps' | 'sets'; readonly by: number } | { readonly kind: 'same' };

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** "72,5" or "72.5"; undefined for "", "45/10" and other texts. */
export const parseNumber = (text: string): number | undefined => {
  const s = text.trim().replace(',', '.');
  const n = Number(s);
  return s && Number.isFinite(n) ? n : undefined;
};

/** Undefined when any of them is. */
const total = (values: readonly (number | undefined)[]): number | undefined =>
  values.reduce<number | undefined>((sum, v) => (sum === undefined || v === undefined ? undefined : sum + v), 0);

const repsOf = (e: LoggedExercise) => total(e.reps.map(parseNumber));

/** Every day an exercise was done, oldest first. */
export const exerciseHistory = (sessions: readonly TrainingSession[], name: string): ExerciseDay[] =>
  sessions
    .flatMap((s) => {
      const entries = s.exercises.filter((e) => same(e.name, name) && e.reps.length);
      if (!entries.length) return [];
      const weights = entries.flatMap((e) => parseNumber(e.weight) ?? []);
      return [{
        date: s.date,
        workoutId: s.workoutId,
        workoutName: s.workoutName,
        entries,
        weight: weights.length ? Math.max(...weights) : undefined,
        sets: entries.reduce((n, e) => n + e.reps.length, 0),
        reps: total(entries.map(repsOf)),
      }];
    })
    .sort((a, b) => a.date.localeCompare(b.date));

/** What changed most tellingly: the weight, or at the same weight the reps, or the sets when reps are not known. */
export const changeBetween = (before: ExerciseDay, now: ExerciseDay): Change => {
  const difference = (key: 'weight' | 'reps') => {
    const [a, b] = [before[key], now[key]];
    return a === undefined || b === undefined ? undefined : Math.round((b - a) * 100) / 100;
  };
  const weight = difference('weight');
  if (weight) return { kind: 'weight', by: weight };
  const reps = difference('reps');
  if (reps) return { kind: 'reps', by: reps };
  if (reps === undefined && now.sets !== before.sets) return { kind: 'sets', by: now.sets - before.sets };
  return { kind: 'same' };
};

/** Compared with the last time in the same workout: another one may ask for fewer, heavier reps. */
export const changeSinceLast = (history: readonly ExerciseDay[], i: number): Change | undefined => {
  const before = history.slice(0, i).filter((d) => d.workoutId === history[i].workoutId).at(-1);
  return before && changeBetween(before, history[i]);
};

/** The routine's exercises in order, each once; without a routine, those in the log. */
export const exerciseNames = (routine: Routine | undefined, sessions: readonly TrainingSession[]): string[] => {
  const lists = routine ? routine.workouts : sessions;
  const names = new Map<string, string>();
  for (const { exercises } of lists)
    for (const { name } of exercises) if (!names.has(name.trim().toLowerCase())) names.set(name.trim().toLowerCase(), name);
  return [...names.values()];
};
