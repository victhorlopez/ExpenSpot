import { Banner, Button, Card, Select, Text } from '@kit';
import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { DEFAULT_SPLIT, SPLITS, templateWorkouts, usualFrequency, type Split } from '../domain/trainingTemplates';
import { today } from '../../shared/ui/common/today';
import { useI18n } from './i18n/useI18n';
import { useServices } from './ServicesContext';
import { CyclePreview, FrequencyFields } from './FrequencyFields';

/** Makes the first routine: a split, and how often to rest. */
export const RoutineSetup = ({ onCreated }: { onCreated: () => void }) => {
  const { training } = useServices();
  const { t, errorText } = useI18n();
  const navigate = useNavigate();
  const [split, setSplit] = useState<Split>(DEFAULT_SPLIT);
  const [schedule, setSchedule] = useState(() => ({ ...usualFrequency(DEFAULT_SPLIT), startDate: today() }));
  const [error, setError] = useState<string>();
  const workouts = useMemo(() => templateWorkouts(split), [split]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await training.create({ split, ...schedule });
      onCreated();
      // An empty routine has to be filled in first.
      if (split === 'own') navigate('/fit/routine');
    } catch (err) {
      setError(errorText(err));
    }
  };

  return (
    <Card title={t.fit.setupTitle}>
      <Text muted>{t.fit.setupText}</Text>
      {error && <Banner tone="error">{error}</Banner>}
      <form className="modal-form" onSubmit={submit}>
        <div className="form-grid roomy">
          <Select
            label={t.fit.split}
            value={split}
            onChange={(v) => {
              setSplit(v as Split);
              setSchedule((s) => ({ ...s, ...usualFrequency(v as Split) }));
            }}
            options={SPLITS.map((s) => ({ value: s, label: t.fit.splits[s] }))}
          />
          <FrequencyFields value={schedule} onChange={setSchedule} />
        </div>
        <CyclePreview workouts={workouts} frequency={schedule} />
        <div className="row"><Button type="submit">{t.fit.create}</Button></div>
      </form>
    </Card>
  );
};
