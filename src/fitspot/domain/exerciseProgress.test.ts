import { describe, expect, it } from 'vitest';
import { changeBetween, changeSinceLast, exerciseHistory, exerciseNames, parseNumber } from './exerciseProgress';
import type { Routine, TrainingSession } from './training';

const session = (date: string, workoutId: string, ...exercises: [string, string, string[]][]): TrainingSession => ({
  id: date, date, workoutId, workoutName: workoutId, exercises: exercises.map(([name, weight, reps]) => ({ name, weight, reps })),
});

describe('exerciseHistory', () => {
  it('lists the days in order with weight, sets and reps', () => {
    const history = exerciseHistory([
      session('2026-12-24', 'a', ['Bench press', '62,5', ['5', '5']]),
      session('2026-12-20', 'a', ['bench press ', '60', ['5', '4']], ['Dips', '', ['8']]),
      session('2026-12-22', 'a', ['Bench press', '60', []]), // not done that day
    ], 'Bench press');
    expect(history.map((d) => [d.date, d.weight, d.sets, d.reps])).toEqual([['2026-12-20', 60, 2, 9], ['2026-12-24', 62.5, 2, 10]]);
  });

  it('puts an exercise that is twice in a workout together', () => {
    const [day] = exerciseHistory([session('2026-12-20', 'a', ['Raises', '5', ['20', '18']], ['Raises', '4', ['15']])], 'Raises');
    expect(day).toMatchObject({ weight: 5, sets: 3, reps: 53 });
  });

  it('does not make up what was not written down', () => {
    const [day] = exerciseHistory([session('2026-12-20', 'a', ['Raises', '45/10', ['20', '']])], 'Raises');
    expect(day).toMatchObject({ weight: undefined, sets: 2, reps: undefined });
    expect(['72,5', ' 72.5 ', '', '45/10', '0'].map(parseNumber)).toEqual([72.5, 72.5, undefined, undefined, 0]);
  });
});

describe('changes', () => {
  const day = (weight: string, reps: string[]) => exerciseHistory([session('2026-12-20', 'a', ['X', weight, reps])], 'X')[0];

  it('looks at the weight first, then reps, then sets', () => {
    expect(changeBetween(day('60', ['8', '8']), day('62.5', ['5', '5']))).toEqual({ kind: 'weight', by: 2.5 });
    expect(changeBetween(day('60', ['8', '8']), day('60', ['8', '6']))).toEqual({ kind: 'reps', by: -2 });
    expect(changeBetween(day('', ['8']), day('', ['10']))).toEqual({ kind: 'reps', by: 2 });
    expect(changeBetween(day('60', ['', '']), day('60', ['', '', '']))).toEqual({ kind: 'sets', by: 1 });
    expect(changeBetween(day('60', ['8']), day('60', ['8']))).toEqual({ kind: 'same' });
  });

  it('compares with the same workout', () => {
    const history = exerciseHistory([
      session('2026-12-20', 'heavy', ['X', '80', ['5']]),
      session('2026-12-24', 'light', ['X', '60', ['10']]),
      session('2026-12-28', 'heavy', ['X', '82.5', ['5']]),
    ], 'X');
    expect(history.map((_, i) => changeSinceLast(history, i))).toEqual([undefined, undefined, { kind: 'weight', by: 2.5 }]);
  });
});

describe('exerciseNames', () => {
  it('has each exercise of the routine once, in order', () => {
    const exercises = (...names: string[]) => names.map((name) => ({ name, sets: '3x8' }));
    const routine = { workouts: [{ id: 'a', name: 'A', exercises: exercises('Squat', 'Curls') }, { id: 'b', name: 'B', exercises: exercises('curls', 'Rows') }] } as unknown as Routine;
    const log = [session('2026-12-20', 'a', ['Old one', '5', ['5']])];
    expect(exerciseNames(routine, log)).toEqual(['Squat', 'Curls', 'Rows']);
    expect(exerciseNames(undefined, log)).toEqual(['Old one']);
  });
});
