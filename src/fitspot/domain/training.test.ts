import { describe, expect, it } from 'vitest';
import { addDays, cleanRoutine, cycleOf, isDate, lastTime, missedWorkouts, plannedDay, plannedSets, startWorkout, weekOf, workoutsPerWeek, type PlannedDay, type Routine, type TrainingSession } from './training';
import { DEFAULT_SPLIT, SPLITS, templateWorkouts, usualFrequency, type Split } from './trainingTemplates';

const routine = (split: Split, trainDays: number, restDays: number, extra: Partial<Routine> = {}): Routine => ({
  id: 'routine', startDate: '2026-12-30', trainDays, restDays, workouts: templateWorkouts(split), extraRestDates: [], skippedDates: [], ...extra,
});
const show = (d: PlannedDay) => (d.kind === 'workout' ? d.workout.name : d.kind === 'none' ? '-' : 'rest');
const days = (r: Routine, n: number, from = r.startDate) => Array.from({ length: n }, (_, i) => show(plannedDay(r, addDays(from, i))));

describe('training calendar', () => {
  it('puts rest days between the workouts and keeps their order', () => {
    const cycle = ['Pull A', 'Push A', 'Legs A', 'rest', 'Pull B', 'Push B', 'Legs B', 'rest'];
    expect(days(routine('ppl-ab', 3, 1), 16)).toEqual([...cycle, ...cycle]);
    expect(days(routine('ppl', 2, 1), 9)).toEqual(['Pull', 'Push', 'rest', 'Legs', 'Pull', 'rest', 'Push', 'Legs', 'rest']);
    expect(days(routine('ppl', 1, 2), 6)).toEqual(['Pull', 'rest', 'rest', 'Push', 'rest', 'rest']);
    expect(days(routine('ppl', 3, 0), 4)).toEqual(['Pull', 'Push', 'Legs', 'Pull']);
  });

  it('knows how long the cycle is and how often you train', () => {
    for (const [r, length] of [[routine('ppl-ab', 3, 1), 8], [routine('ppl-ab', 6, 1), 7], [routine('ppl', 2, 1), 9], [routine('ppl', 1, 0), 3]] as const) {
      const cycle = cycleOf(r.workouts, r).map(show);
      expect(cycle).toHaveLength(length);
      expect(days(r, 2 * length)).toEqual([...cycle, ...cycle]);
    }
    expect(workoutsPerWeek({ trainDays: 6, restDays: 1 })).toBe(6);
    expect(workoutsPerWeek({ trainDays: 3, restDays: 1 })).toBe(5.25);
  });

  it('moves what follows, and nothing before, when a day is rested', () => {
    const r = routine('ppl', 3, 1, { extraRestDates: ['2026-12-31'] });
    expect(days(r, 6)).toEqual(['Pull', 'rest', 'Push', 'Legs', 'rest', 'Pull']);
    expect(plannedDay(r, '2026-12-31')).toEqual({ kind: 'rest', extra: true });
  });

  it('leaves a skipped workout out without moving anything', () => {
    const r = routine('ppl', 3, 1, { skippedDates: ['2026-12-31'] });
    expect(plannedDay(r, '2026-12-31')).toMatchObject({ kind: 'skipped', workout: { name: 'Push' } });
    expect(days(r, 3, '2027-01-01')).toEqual(['Legs', 'rest', 'Pull']);
  });

  it('finds what was missed since the last workout done', () => {
    const r = routine('ppl', 3, 1); // Pull 30, Push 31, Legs 1, rest 2, Pull 3
    const done = (date: string) => ({ id: date, date, workoutId: 'w1', workoutName: 'x', exercises: [] });
    const missed = (sessions: TrainingSession[], today: string, x = r) => missedWorkouts(x, sessions, today).map((m) => m.workout.name);
    expect(missed([done('2026-12-30')], '2027-01-03')).toEqual(['Push', 'Legs']);
    expect(missed([done('2026-12-30')], '2027-01-03', { ...r, skippedDates: ['2026-12-31'] })).toEqual(['Legs']);
    expect(missed([done('2026-12-30'), done('2027-01-01')], '2027-01-02')).toEqual([]);
    expect(missed([done('2027-01-03')], '2027-01-03')).toEqual([]);
    expect(missed([], '2026-12-30')).toEqual([]);
  });

  it('is empty before the start, and weeks start on Monday, across years and clock changes', () => {
    expect(days(routine('ppl', 3, 1), 3, '2026-12-28')).toEqual(['-', '-', 'Pull']);
    expect(weekOf('2027-01-03')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(weekOf('2026-12-28')[0]).toBe('2026-12-28');
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30');
    expect(['2026-02-28', '2026-02-30', '2026-13-01', ''].map(isDate)).toEqual([true, false, false, false]);
  });
});

describe('routine', () => {
  it('every split makes a valid routine', () => {
    for (const s of SPLITS) expect(cleanRoutine(routine(s, 3, 1)).workouts).toEqual(templateWorkouts(s));
  });

  it('starts from two different Push/Pull/Legs with a rest day after each', () => {
    const { trainDays, restDays } = usualFrequency(DEFAULT_SPLIT);
    const r = routine(DEFAULT_SPLIT, trainDays, restDays);
    expect(days(r, 8)).toEqual(['Pull A', 'Push A', 'Legs A', 'rest', 'Pull B', 'Push B', 'Legs B', 'rest']);
    const exercises = (i: number) => r.workouts[i].exercises.map((e) => e.name);
    expect(exercises(0)).toEqual([
      'Deadlift', 'Pulldowns', 'Seated cable rows', 'Reverse pec deck', 'Face pulls', 'Hammer curls', 'Dumbbell curls', 'False muscle-ups',
    ]);
    expect(exercises(3)).toEqual(['Barbell rows', 'Pulldowns', 'Seated cable rows', 'Face pulls', 'Hammer curls', 'Dumbbell curls']);
    expect([exercises(1)[0], exercises(4)[0]]).toEqual(['Bench press', 'Overhead press']);
  });

  it('tidies what was typed and refuses what cannot work', () => {
    const typed = [{ id: 'w1', name: ' Arms ', exercises: [{ name: ' ', sets: '3x8' }, { name: ' Curls ', sets: ' 3x8 ', weight: ' ', superset: true }] }];
    expect(cleanRoutine(routine('own', 1, 1, { workouts: typed })).workouts).toEqual([{ id: 'w1', name: 'Arms', exercises: [{ name: 'Curls', sets: '3x8' }] }]);
    expect(() => cleanRoutine(routine('own', 1, 1, { workouts: [] }))).toThrow('at least one workout');
    expect(() => cleanRoutine(routine('own', 1, 1, { workouts: [{ id: 'w1', name: ' ', exercises: [] }] }))).toThrow('needs a name');
    expect(() => cleanRoutine(routine('own', 1, 1, { startDate: '' }))).toThrow('Invalid date');
    expect(() => cleanRoutine(routine('own', 0, 1))).toThrow('Invalid frequency');
  });
});

describe('doing a workout', () => {
  const session = (date: string, workoutId: string, ...exercises: [string, string, string][]): TrainingSession => ({
    id: date, date, workoutId, workoutName: workoutId, exercises: exercises.map(([name, weight, reps]) => ({ name, weight, reps: reps ? reps.split(', ') : [] })),
  });

  it('prefers the same workout, skips blanks and tells repeated exercises apart', () => {
    const sessions = [
      session('2026-12-20', 'w2', ['Bench press', '50', '5, 5'], ['Raises', '5', '20'], ['Raises', '4', '18']),
      session('2026-12-24', 'w5', ['bench press', '40', '10'], ['Dips', '', '12']),
      session('2026-12-26', 'w2', ['Bench press', '55', '']),
      session('2026-12-31', 'w2', ['Bench press', '60', '5']),
    ];
    const last = lastTime(sessions, 'w2', '2026-12-31');
    expect(last.get('bench press#1')?.weight).toBe('50');
    expect([last.get('raises#1')?.weight, last.get('raises#2')?.weight]).toEqual(['5', '4']);
    expect(last.get('dips#1')?.reps).toEqual(['12']);
  });
  it('counts the sets asked for', () => {
    expect(['3x8-12', '4x5, 1x5+', '5 X 15', 'until tired', ''].map(plannedSets)).toEqual([3, 5, 5, undefined, undefined]);
  });

  it('starts with the last weight, or the routine’s, and no sets done', () => {
    const workout = { id: 'w2', name: 'Push', exercises: [{ name: 'Bench press', sets: '5x5', weight: '20' }, { name: 'Dips', sets: '3x8', weight: '5' }] };
    const active = startWorkout(workout, '2026-12-31', [session('2026-12-20', 'w2', ['Bench press', '50', '5, 5'])]);
    expect(active.exercises.map((e) => [e.weight, e.reps])).toEqual([['50', []], ['5', []]]);
  });

  it('opens a saved day with what was done, also exercises no longer in the routine', () => {
    const workout = { id: 'w2', name: 'Push', exercises: [{ name: 'Dips', sets: '3x8' }] };
    const active = startWorkout(workout, '2026-12-31', [session('2026-12-31', 'w2', ['Bench press', '50', '5, 5'], ['Dips', '7', '8'])]);
    expect(active.exercises.map((e) => [e.name, e.weight, e.reps])).toEqual([['Dips', '7', ['8']], ['Bench press', '50', ['5', '5']]]);
  });
});
