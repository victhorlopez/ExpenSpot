import { Banner, Button, Card, Checkbox, Icon, IconButton, PageTitle, Text, TextField } from '@kit';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import type { Exercise, Routine, Workout } from '../../../../domain/training';
import { useI18n } from '../i18n/I18nContext';
import { useServices } from '../ServicesContext';
import { ConfirmModal } from './ConfirmModal';
import { CyclePreview, FrequencyFields } from './FrequencyFields';
import { RoutineSetup } from './RoutineSetup';
import { useTraining } from './useTraining';

export const RoutinePage = () => {
  const { t, errorText } = useI18n();
  const [state, reload] = useTraining();
  const { data } = state;
  return (
    <div className="page">
      <PageTitle>{t.fit.routine}</PageTitle>
      {state.status === 'error' && <Banner tone="error">{t.fit.loadError(errorText(state.error))}</Banner>}
      {!data && state.status === 'loading' && <Card><Text muted>{t.common.loading}</Text></Card>}
      {data && (data.routine ? <RoutineEditor key={data.routine.startDate} saved={data.routine} /> : <RoutineSetup onCreated={reload} />)}
    </div>
  );
};

const replaceAt = <T,>(list: readonly T[], i: number, item: T): T[] => list.map((x, j) => (j === i ? item : x));
const without = <T,>(list: readonly T[], i: number): T[] => list.filter((_, j) => j !== i);
const swap = <T,>(list: readonly T[], i: number, j: number): T[] => replaceAt(replaceAt(list, i, list[j]), j, list[i]);

/** Nothing is saved until "Save". */
const RoutineEditor = ({ saved }: { saved: Routine }) => {
  const { training } = useServices();
  const { t, errorText } = useI18n();
  const navigate = useNavigate();
  const [routine, setRoutine] = useState(saved);
  const [error, setError] = useState<string>();
  const [removing, setRemoving] = useState(false);
  const { workouts } = routine;
  const setWorkouts = (next: Workout[]) => setRoutine({ ...routine, workouts: next });

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
      navigate('/fit/training');
    } catch (e) {
      setError(errorText(e));
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(() => training.save(routine));
  };
  const addWorkout = () => {
    const id = `w${Math.max(0, ...workouts.map((w) => Number(w.id.slice(1)) || 0)) + 1}`;
    setWorkouts([...workouts, { id, name: t.fit.newWorkout(workouts.length + 1), exercises: [{ name: '', sets: '' }] }]);
  };

  return (
    <form className="page" onSubmit={submit}>
      <Card>
        <div className="form-grid roomy"><FrequencyFields value={routine} onChange={(s) => setRoutine({ ...routine, ...s })} /></div>
        <CyclePreview workouts={workouts} frequency={routine} />
      </Card>
      {workouts.map((w, i) => (
        <WorkoutEditor
          key={w.id}
          workout={w}
          onChange={(next) => setWorkouts(replaceAt(workouts, i, next))}
          onUp={i > 0 ? () => setWorkouts(swap(workouts, i, i - 1)) : undefined}
          onDown={i < workouts.length - 1 ? () => setWorkouts(swap(workouts, i, i + 1)) : undefined}
          onDelete={() => setWorkouts(without(workouts, i))}
        />
      ))}
      <div className="row"><Button type="button" variant="outlined" onClick={addWorkout}><Icon name="add" /> {t.fit.addWorkout}</Button></div>
      {error && <Banner tone="error">{error}</Banner>}
      <div className="row">
        <Button type="submit">{t.common.save}</Button>
        <Button type="button" variant="text" onClick={() => navigate('/fit/training')}>{t.common.cancel}</Button>
        <Button type="button" variant="text" onClick={() => setRemoving(true)}>{t.fit.deleteRoutine}</Button>
      </div>
      {removing && (
        <ConfirmModal
          title={t.fit.deleteRoutine}
          text={t.fit.deleteRoutineText}
          action={t.common.delete}
          onCancel={() => setRemoving(false)}
          onConfirm={() => void run(() => training.remove())}
        />
      )}
    </form>
  );
};

const WorkoutEditor = ({
  workout,
  onChange,
  onUp,
  onDown,
  onDelete,
}: {
  workout: Workout;
  onChange: (workout: Workout) => void;
  onUp?: () => void;
  onDown?: () => void;
  onDelete: () => void;
}) => {
  const { t } = useI18n();
  const { exercises } = workout;
  const setExercises = (next: Exercise[]) => onChange({ ...workout, exercises: next });
  return (
    <Card>
      <div className="workout-head">
        <TextField label={t.fit.workoutName} width="full" required value={workout.name} onChange={(e) => onChange({ ...workout, name: e.target.value })} />
        <span>
          <IconButton type="button" icon="up" label={t.fit.moveUp} disabled={!onUp} onClick={onUp} />
          <IconButton type="button" icon="down" label={t.fit.moveDown} disabled={!onDown} onClick={onDown} />
          <IconButton type="button" icon="delete" label={t.fit.deleteWorkout} onClick={onDelete} />
        </span>
      </div>
      {exercises.map((x, i) => {
        const change = (part: Partial<Exercise>) => setExercises(replaceAt(exercises, i, { ...x, ...part }));
        return (
          <div className="exercise-edit" key={i}>
            <TextField label={t.fit.exercise} width="full" value={x.name} onChange={(e) => change({ name: e.target.value })} />
            <TextField label={t.fit.sets} width="full" placeholder={t.fit.setsExample} value={x.sets} onChange={(e) => change({ sets: e.target.value })} />
            <TextField label={t.fit.weightOptional} width="full" inputMode="decimal" value={x.weight ?? ''} onChange={(e) => change({ weight: e.target.value })} />
            <div className="row">
              <IconButton type="button" icon="up" label={t.fit.moveUp} disabled={i === 0} onClick={() => setExercises(swap(exercises, i, i - 1))} />
              <IconButton type="button" icon="down" label={t.fit.moveDown} disabled={i === exercises.length - 1} onClick={() => setExercises(swap(exercises, i, i + 1))} />
              <IconButton type="button" icon="delete" label={t.fit.deleteExercise} onClick={() => setExercises(without(exercises, i))} />
              {i > 0 && <Checkbox label={t.fit.superset} checked={!!x.superset} onChange={(superset) => change({ superset })} />}
            </div>
          </div>
        );
      })}
      <div className="row">
        <Button type="button" variant="tonal" size="sm" onClick={() => setExercises([...exercises, { name: '', sets: '' }])}><Icon name="add" /> {t.fit.addExercise}</Button>
      </div>
    </Card>
  );
};
