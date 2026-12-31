import { addDays, cleanRoutine, plannedDay, startWorkout, type ActiveWorkout, type Routine, type TrainingSession, type Workout } from '../../domain/training';
import { templateWorkouts } from '../../domain/trainingTemplates';
import type { NewRoutineInput, TrainingUseCases } from '../ports/in';
import type { ActiveWorkoutStore, RoutineRepository, TrainingLogRepository } from '../ports/out';

/** There is one routine, so it needs no other id. */
const ROUTINE_ID = 'routine';

/** A list comes back from a spreadsheet cell as JSON text. */
const list = <T>(raw: readonly T[] | string | undefined): readonly T[] =>
  typeof raw === 'string' ? (JSON.parse(raw) as T[]) : (raw ?? []);

export class TrainingService implements TrainingUseCases {
  constructor(private readonly d: { routines: RoutineRepository; log: TrainingLogRepository; active: ActiveWorkoutStore }) {}

  async routine(): Promise<Routine | undefined> {
    const saved = (await this.d.routines.list()).find((r) => r.id === ROUTINE_ID);
    return saved && { ...saved, workouts: list(saved.workouts), extraRestDates: list(saved.extraRestDates), skippedDates: list(saved.skippedDates) };
  }

  async create({ split, ...rest }: NewRoutineInput): Promise<Routine> {
    return this.store({ ...rest, id: ROUTINE_ID, workouts: templateWorkouts(split), extraRestDates: [], skippedDates: [] });
  }

  async save(routine: Routine): Promise<Routine> {
    const before = await this.routine();
    // With another start the days changed by hand no longer mean anything.
    const restarted = before?.startDate !== routine.startDate;
    return this.store({ ...routine, id: ROUTINE_ID, ...(restarted && { extraRestDates: [], skippedDates: [] }) });
  }

  async remove(): Promise<void> {
    await this.d.routines.remove(ROUTINE_ID);
  }

  async setExtraRest(date: string, rest: boolean): Promise<void> {
    const routine = await this.routine();
    if (!routine) return;
    const others = routine.extraRestDates.filter((d) => d !== date);
    if (rest && plannedDay(routine, date).kind !== 'workout') return;
    // Later days get another workout, so skipping them is a new decision.
    const skippedDates = routine.skippedDates.filter((d) => d < date);
    await this.store({ ...routine, extraRestDates: rest ? [...others, date].sort() : others, skippedDates });
  }

  async setSkipped(dates: readonly string[], skipped: boolean): Promise<void> {
    const routine = await this.routine();
    if (!routine) return;
    const others = routine.skippedDates.filter((d) => !dates.includes(d));
    await this.store({ ...routine, skippedDates: skipped ? [...others, ...dates].sort() : others });
  }

  async moveWorkout(from: string, to: string): Promise<void> {
    const routine = await this.routine();
    if (!routine || plannedDay(routine, from).kind !== 'workout') return;
    const rest = new Set(routine.extraRestDates);
    for (let date = from; date < to; date = addDays(date, 1)) rest.add(date);
    await this.store({ ...routine, extraRestDates: [...rest].sort(), skippedDates: routine.skippedDates.filter((d) => d < from) });
  }

  async sessions(): Promise<TrainingSession[]> {
    return (await this.d.log.list()).map((s) => ({ ...s, exercises: list(s.exercises) }));
  }

  async removeSession(date: string): Promise<void> {
    await this.d.log.remove(date);
  }

  active(): ActiveWorkout | undefined {
    return this.d.active.get();
  }

  async start(date: string): Promise<ActiveWorkout> {
    const open = this.active();
    if (open?.date === date) return open;
    const [routine, sessions] = await Promise.all([this.routine(), this.sessions()]);
    const active = startWorkout(this.workoutOn(date, routine, sessions), date, sessions);
    this.d.active.set(active);
    return active;
  }

  change(active: ActiveWorkout): void {
    this.d.active.set(active);
  }

  async finish(): Promise<void> {
    const active = this.active();
    if (!active) return;
    const { date, workoutId, workoutName } = active;
    // Blank ones are kept: an exercise can be in a workout twice, told apart by its turn.
    const exercises = active.exercises.map((e) => ({ name: e.name, weight: e.weight.trim(), reps: e.reps }));
    await this.d.log.save({ id: date, date, workoutId, workoutName, exercises });
    this.d.active.set(undefined);
  }

  discard(): void {
    this.d.active.set(undefined);
  }

  /** The workout done that day, as it is in the routine now, or else the one planned. */
  private workoutOn(date: string, routine: Routine | undefined, sessions: readonly TrainingSession[]): Workout {
    const saved = sessions.find((s) => s.date === date);
    if (saved) {
      const now = routine?.workouts.find((w) => w.id === saved.workoutId);
      return { id: saved.workoutId, name: saved.workoutName, exercises: now?.exercises ?? [] };
    }
    const day = routine && plannedDay(routine, date);
    if (day?.kind !== 'workout') throw new Error(`No workout on ${date}`);
    return day.workout;
  }

  private async store(routine: Routine): Promise<Routine> {
    const clean = cleanRoutine(routine);
    await this.d.routines.save(clean);
    return clean;
  }
}
