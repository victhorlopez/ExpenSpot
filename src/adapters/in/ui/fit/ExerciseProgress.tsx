import { Card, Select, Text, TimeLineChart } from '@kit';
import { useState } from 'react';
import { changeSinceLast, exerciseHistory, exerciseNames, type Change } from '../../../../domain/exerciseProgress';
import type { Routine, TrainingSession } from '../../../../domain/training';
import { useI18n } from '../i18n/I18nContext';
import { setsText } from './sets';

/** How one exercise goes from day to day: its weight, or its reps when it has no weight. */
export const ExerciseProgress = ({ routine, sessions, suggested }: {
  routine?: Routine;
  sessions: readonly TrainingSession[];
  /** Exercises of the day on screen: the first one done before is shown until another is chosen. */
  suggested: readonly string[];
}) => {
  const { t, number, dayLabel } = useI18n();
  const [chosen, setChosen] = useState<string>();
  const names = exerciseNames(routine, sessions);
  const known = (name: string) => names.find((n) => n.trim().toLowerCase() === name.trim().toLowerCase());
  const wasDone = (name: string) => exerciseHistory(sessions, name).length > 0;
  const name = (chosen && known(chosen)) ?? [...suggested.flatMap((s) => known(s) ?? []), ...names].find(wasDone) ?? names[0];
  if (!name) return null;

  const history = exerciseHistory(sessions, name);
  const measure = history.some((d) => d.weight !== undefined) ? 'weight' : 'reps';
  const points = history.flatMap((d) => {
    const value = d[measure];
    return value === undefined ? [] : [{ time: Date.parse(d.date), value }];
  });
  const show = (value: number, signed = false) => number(value, Number.isInteger(value) ? 0 : 1, signed);
  const format = (value: number) => (measure === 'weight' ? `${show(value)} kg` : t.progress.reps(show(value)));
  const changeText = (c: Change) =>
    c.kind === 'same' ? t.progress.same
    : t.progress.change(c.kind === 'weight' ? `${show(c.by, true)} kg` : c.kind === 'reps' ? t.progress.reps(show(c.by, true)) : t.progress.sets(show(c.by, true)));

  const last = history.at(-1);
  const change = changeSinceLast(history, history.length - 1);
  return (
    <Card
      title={t.progress.title}
      actions={<Select size="sm" aria-label={t.progress.exercise} value={name} onChange={setChosen} options={names.map((n) => ({ value: n, label: n }))} />}
    >
      {last ? (
        <Text muted small>
          {[`${dayLabel(last.date)}: ${last.entries.map(setsText).join(' + ')}`, change && changeText(change)].filter(Boolean).join(' · ')}
        </Text>
      ) : (
        <Text muted>{t.progress.notDone}</Text>
      )}
      {points.length > 0 && (
        <TimeLineChart
          small
          data={points}
          name={t.progress.measures[measure]}
          format={format}
          formatAxis={(v) => number(v, 0)}
          formatTime={(time) => dayLabel(new Date(time).toISOString().slice(0, 10))}
        />
      )}
    </Card>
  );
};
