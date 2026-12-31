import { describe, expect, it } from 'vitest';
import { fromRows, toRows } from '../../adapters/out/google/rows';
import { InMemoryActiveWorkoutStore } from '../../adapters/out/memory/InMemoryActiveWorkoutStore';
import { InMemoryRecordStore } from '../../adapters/out/memory/InMemoryRecordStore';
import type { Routine, TrainingSession } from '../../domain/training';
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
