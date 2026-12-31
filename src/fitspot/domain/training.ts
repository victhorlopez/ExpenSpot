// Training: a routine is a list of workouts done in order, with rest days put in between.
// It is not tied to weekdays: the calendar is worked out from the start date.
import { SharedError } from '../../shared/domain/appError';
import { FitError } from './fitError';

export interface Exercise {
  readonly name: string;
  /** As people write it: "3x8-12", "4x5, 1x5+". */
  readonly sets: string;
  /** Text, as it can be "45/10" in a superset. */
  readonly weight?: string;
  /** Done together with the exercise before it. */
  readonly superset?: boolean;
}

export interface Workout {
  readonly id: string;
  readonly name: string;
  readonly exercises: readonly Exercise[];
}

/** How often to rest: `restDays` after every `trainDays` workouts. */
export interface Frequency {
  readonly trainDays: number;
  /** 0 to train every day. */
  readonly restDays: number;
}

/** The one row in the TrainingRoutine tab. */
export interface Routine extends Frequency {
  readonly id: string;
  /** Day (YYYY-MM-DD) of the first workout. */
  readonly startDate: string;
  readonly workouts: readonly Workout[];
  /** Days the user rested instead of training: everything after them moves by one day. */
  readonly extraRestDates: readonly string[];
  /** Days whose workout is left out: nothing else moves. */
  readonly skippedDates: readonly string[];
}

export interface LoggedExercise {
  readonly name: string;
  /** The same for every set. */
  readonly weight: string;
  /** One per set done: the reps, or '' when they were not written down. */
  readonly reps: readonly string[];
}

/** A workout that was done: one row in the TrainingLog tab, at most one per day. */
export interface TrainingSession {
  /** The date. */
  readonly id: string;
  readonly date: string;
  readonly workoutId: string;
  /** Kept, so the log stays readable after the routine changes. */
  readonly workoutName: string;
  readonly exercises: readonly LoggedExercise[];
}

/** A workout being done. It lives on the device, so it needs no connection. */
export interface ActiveWorkout {
  readonly date: string;
  readonly workoutId: string;
  readonly workoutName: string;
  readonly exercises: readonly (LoggedExercise & { /** What the routine asks for. */ readonly sets: string; readonly superset?: boolean })[];
}

export type PlannedDay =
  | { readonly kind: 'none' } // before the routine starts
  | { readonly kind: 'rest'; /** Chosen by the user, not part of the cycle. */ readonly extra: boolean }
  | { readonly kind: 'workout' | 'skipped'; readonly workout: Workout };

const DAY = 86_400_000;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const time = (date: string) => Date.parse(`${date}T00:00:00Z`);

export const isDate = (s: string): boolean =>
  DATE_RE.test(s) && !Number.isNaN(time(s)) && new Date(time(s)).toISOString().startsWith(s);
export const addDays = (date: string, n: number): string => new Date(time(date) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => Math.round((time(to) - time(from)) / DAY);

/** The seven days, Monday first, of the week with this date. */
export const weekOf = (date: string): string[] => {
  const monday = addDays(date, -((new Date(time(date)).getUTCDay() + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
};

const cycleDay = (workouts: readonly Workout[], { trainDays, restDays }: Frequency, day: number): PlannedDay => {
  const block = trainDays + restDays;
  const position = day % block;
  if (position >= trainDays) return { kind: 'rest', extra: false };
  return { kind: 'workout', workout: workouts[(Math.floor(day / block) * trainDays + position) % workouts.length] };
};

/** What the routine says for a day. */
export const plannedDay = (r: Routine, date: string): PlannedDay => {
  if (date < r.startDate || !r.workouts.length) return { kind: 'none' };
  if (r.extraRestDates.includes(date)) return { kind: 'rest', extra: true };
  const moved = r.extraRestDates.filter((d) => d >= r.startDate && d < date).length;
  const day = cycleDay(r.workouts, r, daysBetween(r.startDate, date) - moved);
  return day.kind === 'workout' && r.skippedDates.includes(date) ? { ...day, kind: 'skipped' } : day;
};

/**
 * Workouts of the last days that were neither done nor skipped, oldest first. Looks back
 * to the last one that was done, a week at most: after a longer break nobody catches up.
 */
export const missedWorkouts = (r: Routine, sessions: readonly TrainingSession[], today: string): { date: string; workout: Workout }[] => {
  const done = new Set(sessions.map((s) => s.date));
  const missed: { date: string; workout: Workout }[] = [];
  if (done.has(today)) return missed;
  for (let back = 1; back <= 7; back++) {
    const date = addDays(today, -back);
    if (done.has(date)) break;
    const day = plannedDay(r, date);
    if (day.kind === 'workout') missed.unshift({ date, workout: day.workout });
  }
  return missed;
};

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** The days until everything starts over. */
export const cycleOf = (workouts: readonly Workout[], f: Frequency): PlannedDay[] => {
  if (!workouts.length) return [];
  const blocks = workouts.length / gcd(workouts.length, f.trainDays);
  return Array.from({ length: blocks * (f.trainDays + f.restDays) }, (_, i) => cycleDay(workouts, f, i));
};

export const workoutsPerWeek = ({ trainDays, restDays }: Frequency): number => (7 * trainDays) / (trainDays + restDays);

/** An exercise can be in a workout twice, so they are told apart by name and turn. */
export const exerciseKeys = (list: readonly { readonly name: string }[]): string[] => {
  const seen = new Map<string, number>();
  return list.map(({ name }) => {
    const key = name.trim().toLowerCase();
    const turn = (seen.get(key) ?? 0) + 1;
    seen.set(key, turn);
    return `${key}#${turn}`;
  });
};

/** What was done the last time before a date, by exercise key: in the same workout if there is one, or else in any. */
export const lastTime = (sessions: readonly TrainingSession[], workoutId: string, before: string): Map<string, LoggedExercise> => {
  const earlier = sessions.filter((s) => s.date < before).sort((a, b) => a.date.localeCompare(b.date));
  const last = new Map<string, LoggedExercise>();
  // Later ones replace earlier ones, and this workout's replace the rest.
  for (const s of [...earlier.filter((x) => x.workoutId !== workoutId), ...earlier.filter((x) => x.workoutId === workoutId)]) {
    const keys = exerciseKeys(s.exercises);
    s.exercises.forEach((e, i) => e.reps.length && last.set(keys[i], e));
  }
  return last;
};

/** How many sets "3x8-12" or "4x5, 1x5+" ask for; undefined when it does not say. */
export const plannedSets = (sets: string): number | undefined => {
  const counts = [...sets.matchAll(/(\d+)\s*[x×]/gi)].map((m) => Number(m[1]));
  return counts.length ? counts.reduce((a, b) => a + b, 0) : undefined;
};

/** Begins a workout with the weights of last time, or goes on with what was saved for that day. */
export const startWorkout = (workout: Workout, date: string, sessions: readonly TrainingSession[]): ActiveWorkout => {
  const saved = sessions.find((s) => s.date === date);
  const done = new Map(saved && exerciseKeys(saved.exercises).map((k, i) => [k, saved.exercises[i]] as const));
  const last = lastTime(sessions, workout.id, date);
  const keys = exerciseKeys(workout.exercises);
  const planned = workout.exercises.map((e, i) => ({
    name: e.name,
    sets: e.sets,
    ...(e.superset && { superset: true }),
    weight: (done.get(keys[i]) ?? last.get(keys[i]))?.weight || (e.weight ?? ''),
    reps: done.get(keys[i])?.reps ?? [],
  }));
  // Exercises done that day and taken out of the routine since.
  const others = [...done].filter(([k, e]) => !keys.includes(k) && e.reps.length).map(([, e]) => ({ ...e, sets: '' }));
  return { date, workoutId: workout.id, workoutName: workout.name, exercises: [...planned, ...others] };
};

/** Trims the texts, drops exercises without a name, and checks the rest. */
export const cleanRoutine = (r: Routine): Routine => {
  if (!isDate(r.startDate)) throw new SharedError('dateInvalid', { date: r.startDate });
  if (!Number.isInteger(r.trainDays) || r.trainDays < 1 || !Number.isInteger(r.restDays) || r.restDays < 0)
    throw new Error(`Invalid frequency ${r.trainDays}/${r.restDays}`);
  if (!r.workouts.length) throw new FitError('routineEmpty');
  const workouts = r.workouts.map((w) => {
    const name = w.name.trim();
    if (!name) throw new FitError('workoutNameRequired');
    const exercises = w.exercises
      .filter((e) => e.name.trim())
      .map((e, i) => ({
        name: e.name.trim(),
        sets: e.sets.trim(),
        ...(e.weight?.trim() && { weight: e.weight.trim() }),
        ...(e.superset && i > 0 && { superset: true }),
      }));
    return { ...w, name, exercises };
  });
  return { ...r, workouts, extraRestDates: r.extraRestDates.filter((d) => d >= r.startDate), skippedDates: r.skippedDates.filter((d) => d >= r.startDate) };
};
