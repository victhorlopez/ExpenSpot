import { Chip, Select, Text, TextField } from '@kit';
import { cycleOf, workoutsPerWeek, type Frequency, type Workout } from '../../../../domain/training';
import { useI18n } from '../i18n/I18nContext';

export interface Schedule extends Frequency {
  readonly startDate: string;
}

const NEVER = 'never';

/** How often to rest and when to start. */
export const FrequencyFields = ({ value, onChange }: { value: Schedule; onChange: (value: Schedule) => void }) => {
  const { t } = useI18n();
  return (
    <>
      <Select
        label={t.fit.frequency}
        value={value.restDays ? String(value.trainDays) : NEVER}
        onChange={(v) => onChange(v === NEVER ? { ...value, trainDays: 1, restDays: 0 } : { ...value, trainDays: Number(v), restDays: value.restDays || 1 })}
        options={[...[1, 2, 3, 4, 5, 6].map((d) => ({ value: String(d), label: t.fit.restAfter(d) })), { value: NEVER, label: t.fit.neverRest }]}
      />
      {value.restDays > 0 && (
        <Select
          label={t.fit.restDays}
          value={String(value.restDays)}
          onChange={(v) => onChange({ ...value, restDays: Number(v) })}
          options={['1', '2', '3'].map((d) => ({ value: d, label: d }))}
        />
      )}
      <TextField label={t.fit.firstDay} type="date" required value={value.startDate} onChange={(e) => onChange({ ...value, startDate: e.target.value })} />
    </>
  );
};

/** The order of workouts and rest days until it starts over. */
export const CyclePreview = ({ workouts, frequency }: { workouts: readonly Workout[]; frequency: Frequency }) => {
  const { t, locale } = useI18n();
  const cycle = cycleOf(workouts, frequency);
  const perWeek = workoutsPerWeek(frequency).toLocaleString(locale, { maximumFractionDigits: 1 });
  return (
    <>
      <div className="row">
        {cycle.map((d, i) => <Chip key={i}>{d.kind === 'workout' ? d.workout.name : t.fit.rest}</Chip>)}
      </div>
      <Text muted>{t.fit.cycle(cycle.length, perWeek)}</Text>
    </>
  );
};
