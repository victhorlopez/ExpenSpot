import { describe, expect, it } from 'vitest';
import { fromRows, toRows } from '../../../shared/adapters/google/rows';
import { InMemoryActiveWorkoutStore } from '../../adapters/memory/InMemoryActiveWorkoutStore';
import { InMemoryRecordStore } from '../../../shared/adapters/memory/InMemoryRecordStore';
import { plannedDay, type Routine, type TrainingSession } from '../../domain/training';
import { TrainingService } from './TrainingService';

const setup = () => {
  const routines = new InMemoryRecordStore<Routine>();
  const log = new InMemoryRecordStore<TrainingSession>();
  const active = new InMemoryActiveWorkoutStore();
  return { routines, log, svc: new TrainingService({ routines, log, active }) };
};
const input = { split: 'ppl', trainDays: 3, restDays: 1, startDate: '2026-12-28' } as const;

describe('TrainingService', () => {
  it('keeps one routine: creating again replaces it', async () => {
    const { svc, routines } = setup();
    expect(await svc.routine()).toBeUndefined();
    await svc.create(input);
    await svc.create({ ...input, split: 'upper-lower' });
    expect(await routines.list()).toHaveLength(1);
    expect((await svc.routine())?.workouts.map((w) => w.name)).toEqual(['Upper', 'Lower']);
  });

  it('rests only on training days, and can undo it', async () => {
    const { svc } = setup();
    await svc.create(input);
    await svc.setExtraRest('2026-12-31', true); // already a rest day
    expect((await svc.routine())?.extraRestDates).toEqual([]);
    await svc.setExtraRest('2026-12-29', true);
    await svc.setExtraRest('2026-12-29', true);
    expect((await svc.routine())?.extraRestDates).toEqual(['2026-12-29']);
    await svc.setExtraRest('2026-12-29', false);
    expect((await svc.routine())?.extraRestDates).toEqual([]);
  });

  it('does a missed workout later, and everything after it moves along', async () => {
    const { svc } = setup();
    await svc.create(input); // Pull 28, Push 29, Legs 30, rest 31, Pull 1
    await svc.setSkipped(['2027-01-01'], true);
    await svc.moveWorkout('2026-12-30', '2027-01-01');
    const routine = (await svc.routine())!;
    const names = ['29', '30', '31'].map((d) => `2026-12-${d}`).concat('2027-01-01', '2027-01-02', '2027-01-03').map((d) => {
      const day = plannedDay(routine, d);
      return 'workout' in day ? `${day.kind} ${day.workout.name}` : day.kind;
    });
    expect(names).toEqual(['workout Push', 'rest', 'rest', 'workout Legs', 'rest', 'workout Pull']);
  });

  it('skips and takes it back, also with a routine saved before skipping existed', async () => {
    const { svc, routines } = setup();
    const { skippedDates: _, ...old } = await svc.create(input);
    await routines.save(old as Routine);
    await svc.setSkipped(['2026-12-28', '2026-12-29'], true);
    expect((await svc.routine())?.skippedDates).toEqual(['2026-12-28', '2026-12-29']);
    await svc.setSkipped(['2026-12-28'], false);
    expect((await svc.routine())?.skippedDates).toEqual(['2026-12-29']);
  });

  it('forgets the moved days when the start changes, not on other edits', async () => {
    const { svc } = setup();
    await svc.create(input);
    await svc.setExtraRest('2026-12-29', true);
    const edited = await svc.save({ ...(await svc.routine())!, restDays: 2 });
    expect(edited.extraRestDates).toEqual(['2026-12-29']);
    expect((await svc.save({ ...edited, startDate: '2026-12-27' })).extraRestDates).toEqual([]);
  });

  it('does a workout: start, sets, finish, and the log outlives the routine', async () => {
    const { svc } = setup();
    await svc.create(input);
    const active = await svc.start('2026-12-28');
    expect([active.workoutName, active.exercises[0].name, svc.active()]).toEqual(['Pull', 'Deadlift', active]);
    svc.change({ ...active, exercises: active.exercises.map((e, i) => (i ? e : { ...e, weight: ' 70 ', reps: ['5', ''] })) });
    expect((await svc.start('2026-12-28')).exercises[0].reps).toEqual(['5', '']); // goes on, does not start over
    await svc.finish();
    expect(svc.active()).toBeUndefined();
    await svc.remove();
    const [done, ...more] = await svc.sessions();
    expect(more).toEqual([]);
    expect([done.id, done.workoutName, done.exercises[0]]).toEqual(['2026-12-28', 'Pull', { name: 'Deadlift', weight: '70', reps: ['5', ''] }]);
    // Opened again to correct it, also without a routine.
    expect((await svc.start('2026-12-28')).exercises.map((e) => e.name)).toEqual(['Deadlift']);
    svc.discard();
    await svc.removeSession('2026-12-28');
    expect(await svc.sessions()).toEqual([]);
  });

  it('reads back what a spreadsheet stored', async () => {
    const a = setup();
    await a.svc.create(input);
    await a.svc.setExtraRest('2026-12-29', true);
    await a.svc.start('2026-12-28');
    await a.svc.finish();
    const reload = <T extends { id: string }>(records: T[]) => new InMemoryRecordStore(fromRows<T>(toRows(records)).records);
    const b = new TrainingService({ routines: reload(await a.routines.list()), log: reload(await a.log.list()), active: new InMemoryActiveWorkoutStore() });
    expect(await b.routine()).toEqual(await a.svc.routine());
    expect(await b.sessions()).toEqual(await a.svc.sessions());
  });
});
