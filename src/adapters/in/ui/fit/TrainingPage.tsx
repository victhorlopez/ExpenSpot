import { Banner, Button, Card, Icon, IconButton, ItemList, PageTitle, seriesColor, Text, WeekCalendar } from '@kit';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { addDays, exerciseKeys, lastTime, plannedDay, weekOf, type Routine, type TrainingSession } from '../../../../domain/training';
import { today as getToday } from '../common/today';
import { useI18n } from '../i18n/I18nContext';
import { useServices } from '../ServicesContext';
import { ConfirmModal } from './ConfirmModal';
import { RoutineSetup } from './RoutineSetup';
import { setsText } from './sets';
import { useTraining } from './useTraining';

/** What to train this week, and what was done. */
export const TrainingPage = () => {
  const { training, trainingOffline } = useServices();
  const { t, errorText, weekdayLabel, dayLabel } = useI18n();
  const navigate = useNavigate();
  const [state, reload] = useTraining();
  const today = getToday();
  const [chosen, setChosen] = useState(today);
  const [error, setError] = useState<string>();
  const data = state.data;

  const run = async (action: () => Promise<unknown>) => {
    try {
      await action();
      setError(undefined);
    } catch (e) {
      setError(errorText(e));
    }
    reload();
  };
  const open = (date: string) => run(async () => {
    await training.start(date);
    navigate('/fit/workout');
  });

  const week = weekOf(chosen);
  const { routine, sessions = [], active, waiting = 0 } = data ?? {};
  // At the top of the page: on a phone the day itself is below the whole week.
  const startable = routine && !active && !sessions.some((s) => s.date === today) && plannedDay(routine, today).kind === 'workout';
  const empty = data && !routine && !sessions.length;

  return (
    <div className="page">
      <div className="page-head">
        <PageTitle>{t.fit.training}</PageTitle>
        {routine && (
          <div className="row">
            <Button asChild variant="outlined"><Link to="/fit/routine"><Icon name="edit" /> {t.fit.editRoutine}</Link></Button>
            {startable && <Button onClick={() => open(today)}><Icon name="dumbbell" /> {t.fit.start}</Button>}
          </div>
        )}
      </div>
      {state.status === 'error' && <Banner tone="error">{t.fit.loadError(errorText(state.error))}</Banner>}
      {error && <Banner tone="error">{error}</Banner>}
      {waiting > 0 && (
        <Banner tone="warning">
          <span>{t.fit.waiting(waiting)}</span>
          {!trainingOffline && <Button variant="outlined" size="sm" onClick={() => run(() => training.sync())}>{t.fit.send}</Button>}
        </Banner>
      )}
      {active && (
        <Banner>
          <span>{t.fit.otherOpen(active.workoutName, dayLabel(active.date))}</span>
          <Button asChild size="sm"><Link to="/fit/workout">{t.fit.goOn}</Link></Button>
        </Banner>
      )}
      {!data && state.status === 'loading' && <Card><Text muted>{t.common.loading}</Text></Card>}
      {data && !routine && <RoutineSetup onCreated={reload} />}

      {data && !empty && (
        <>
          <div className="row">
            <IconButton icon="chevron-left" label={t.fit.previousWeek} onClick={() => setChosen(addDays(chosen, -7))} />
            <Text>{dayLabel(week[0])} – {dayLabel(week[6])}</Text>
            <IconButton icon="chevron-right" label={t.fit.nextWeek} onClick={() => setChosen(addDays(chosen, 7))} />
            {chosen !== today && <Button variant="text" size="sm" onClick={() => setChosen(today)}>{t.fit.today}</Button>}
          </div>
          <WeekCalendar
            label={t.fit.calendar}
            chosen={chosen}
            onChoose={setChosen}
            days={week.map((date) => {
              const session = sessions.find((s) => s.date === date);
              const plan = routine ? plannedDay(routine, date) : { kind: 'none' as const };
              return {
                id: date,
                weekday: weekdayLabel(date),
                date: dayLabel(date),
                title: session?.workoutName ?? (plan.kind === 'workout' ? plan.workout.name : plan.kind === 'rest' ? t.fit.rest : '–'),
                today: date === today,
                quiet: !session && plan.kind !== 'workout',
                done: session && t.fit.done,
              };
            })}
          />
          <DayCard
            key={chosen}
            date={chosen}
            today={today}
            routine={routine}
            sessions={sessions}
            canStart={!active}
            onOpen={() => open(chosen)}
            onRest={(rest) => run(() => training.setExtraRest(chosen, rest))}
            onRemove={() => run(() => training.removeSession(chosen))}
          />
        </>
      )}
    </div>
  );
};

const DayCard = ({
  date,
  today,
  routine,
  sessions,
  canStart,
  onOpen,
  onRest,
  onRemove,
}: {
  date: string;
  today: string;
  routine?: Routine;
  sessions: readonly TrainingSession[];
  /** False while another workout is open. */
  canStart: boolean;
  onOpen: () => void;
  onRest: (rest: boolean) => void;
  onRemove: () => void;
}) => {
  const { t, fullDayLabel, dayLabel } = useI18n();
  const [removing, setRemoving] = useState(false);
  const day = fullDayLabel(date);
  const session = sessions.find((s) => s.date === date);

  if (session) {
    const done = session.exercises.filter((e) => e.reps.length);
    return (
      <Card title={`${day} · ${session.workoutName}`}>
        {done.length ? (
          <ItemList items={done.map((e, i) => ({ key: String(i), icon: 'dumbbell', color: seriesColor(0), title: e.name, meta: setsText(e) }))} />
        ) : (
          <Text muted>{t.fit.noSets}</Text>
        )}
        <div className="row">
          {canStart && <Button variant="tonal" onClick={onOpen}>{t.fit.edit}</Button>}
          <Button variant="text" onClick={() => setRemoving(true)}>{t.fit.removeSession}</Button>
        </div>
        {removing && (
          <ConfirmModal
            title={t.fit.removeSession}
            text={t.fit.removeSessionText}
            action={t.common.delete}
            onCancel={() => setRemoving(false)}
            onConfirm={() => { setRemoving(false); onRemove(); }}
          />
        )}
      </Card>
    );
  }

  const plan = routine ? plannedDay(routine, date) : undefined;
  if (!routine || !plan || plan.kind === 'none')
    return <Card title={day}><Text muted>{routine ? t.fit.notStarted(dayLabel(routine.startDate)) : t.fit.restText}</Text></Card>;

  if (plan.kind === 'rest')
    return (
      <Card title={`${day} · ${t.fit.rest}`}>
        <Text muted>{plan.extra ? t.fit.extraRest : t.fit.restText}</Text>
        {plan.extra && <div className="row"><Button variant="outlined" onClick={() => onRest(false)}>{t.fit.undoRest}</Button></div>}
      </Card>
    );

  const { workout } = plan;
  const last = lastTime(sessions, workout.id, date);
  const keys = exerciseKeys(workout.exercises);
  return (
    <Card title={`${day} · ${workout.name}`}>
      <div className="row">
        {date < today && canStart && <Button onClick={onOpen}><Icon name="edit" /> {t.fit.startPast}</Button>}
        <Button variant="text" onClick={() => onRest(true)}>{t.fit.restInstead}</Button>
      </div>
      <ItemList
        items={workout.exercises.map((e, i) => {
          const before = last.get(keys[i]);
          return {
            key: String(i),
            icon: 'dumbbell',
            color: seriesColor(0),
            title: e.superset ? `+ ${e.name}` : e.name,
            meta: [e.sets, before ? t.fit.lastTime(setsText(before)) : e.weight && `${e.weight} kg`].filter(Boolean).join(' · '),
          };
        })}
      />
    </Card>
  );
};
