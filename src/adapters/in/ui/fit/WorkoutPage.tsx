import { Banner, Button, Card, EmptyState, Icon, PageTitle, Tag, Text, TextField } from '@kit';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { exerciseKeys, lastTime, plannedSets, type ActiveWorkout } from '../../../../domain/training';
import { useI18n } from '../i18n/I18nContext';
import { useServices } from '../ServicesContext';
import { ConfirmModal } from './ConfirmModal';
import { setsText } from './sets';
import { useTraining } from './useTraining';

/** The workout being done: a weight for each exercise and a button for each set. */
export const WorkoutPage = () => {
  const { training } = useServices();
  const { t, errorText, fullDayLabel } = useI18n();
  const navigate = useNavigate();
  const [state] = useTraining();
  const [active, setActive] = useState(() => training.active());
  const [discarding, setDiscarding] = useState(false);
  const [error, setError] = useState<string>();

  if (!active)
    return (
      <div className="page">
        <PageTitle>{t.fit.training}</PageTitle>
        <EmptyState title={t.fit.noWorkoutOpen} action={<Button asChild><Link to="/fit/training">{t.fit.backToCalendar}</Link></Button>}>{t.fit.savedHere}</EmptyState>
      </div>
    );

  const change = (i: number, part: Partial<ActiveWorkout['exercises'][number]>) => {
    const next = { ...active, exercises: active.exercises.map((e, j) => (j === i ? { ...e, ...part } : e)) };
    training.change(next); // on the device before anything else
    setActive(next);
  };
  const finish = async () => {
    try {
      await training.finish();
      navigate('/fit/training');
    } catch (e) {
      setError(errorText(e));
    }
  };
  const last = lastTime(state.data?.sessions ?? [], active.workoutId, active.date);
  const keys = exerciseKeys(active.exercises);

  return (
    <div className="page">
      <PageTitle>{active.workoutName}</PageTitle>
      <Text muted>{fullDayLabel(active.date)}. {t.fit.savedHere}</Text>
      {error && <Banner tone="error">{error}</Banner>}
      {active.exercises.map((e, i) => (
        <ExerciseCard key={keys[i]} exercise={e} last={last.get(keys[i])} onChange={(part) => change(i, part)} />
      ))}
      <div className="row">
        <Button onClick={finish}><Icon name="check" /> {t.fit.finish}</Button>
        <Button variant="text" onClick={() => setDiscarding(true)}>{t.fit.discard}</Button>
      </div>
      {discarding && (
        <ConfirmModal
          title={t.fit.discardTitle}
          text={t.fit.discardText}
          action={t.fit.discard}
          onCancel={() => setDiscarding(false)}
          onConfirm={() => { training.discard(); navigate('/fit/training'); }}
        />
      )}
    </div>
  );
};

const ExerciseCard = ({
  exercise: e,
  last,
  onChange,
}: {
  exercise: ActiveWorkout['exercises'][number];
  last?: { weight: string; reps: readonly string[] };
  onChange: (part: { weight?: string; reps?: readonly string[] }) => void;
}) => {
  const { t } = useI18n();
  // Stays for the next set, which is often the same.
  const [reps, setReps] = useState('');
  const planned = plannedSets(e.sets);
  const setsDone = t.fit.setsDone(e.reps.length, planned && e.reps.length <= planned ? planned : undefined);
  const complete = !!planned && e.reps.length >= planned;
  return (
    <Card title={e.name} actions={complete ? <Tag tone="ok">{setsDone}</Tag> : <Text muted small>{setsDone}</Text>}>
      <Text muted small>{[e.sets, e.superset && t.fit.superset, last && t.fit.lastTime(setsText(last))].filter(Boolean).join(' · ')}</Text>
      <form
        className="set-form"
        onSubmit={(ev) => {
          ev.preventDefault();
          onChange({ reps: [...e.reps, reps.trim()] });
        }}
      >
        <TextField label={t.fit.kg} width="full" inputMode="decimal" value={e.weight} onChange={(ev) => onChange({ weight: ev.target.value })} />
        <TextField label={t.fit.reps} width="full" inputMode="numeric" value={reps} onChange={(ev) => setReps(ev.target.value)} />
        <Button type="submit" variant={complete ? 'tonal' : 'filled'}><Icon name="check" /> {t.fit.setDone}</Button>
      </form>
      {e.reps.length > 0 && (
        <div className="row">
          <Text>{setsText(e)}</Text>
          <Button variant="text" size="sm" onClick={() => onChange({ reps: e.reps.slice(0, -1) })}>{t.fit.undoSet}</Button>
        </div>
      )}
    </Card>
  );
};
