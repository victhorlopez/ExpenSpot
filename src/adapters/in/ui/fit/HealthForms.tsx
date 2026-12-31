import { Banner, Button, Card, Text, TextField } from '@kit';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import type { WeighInInput, WeighInPreview } from '../../../../application/ports/in';
import type { HealthProfile, WeighIn } from '../../../../domain/health';
import { today } from '../common/today';
import { useI18n } from '../i18n/I18nContext';
import { useServices } from '../ServicesContext';

type Submit = (action: () => Promise<void>) => Promise<void>;

/** Typed with a comma or a point; undefined when empty, NaN when it is no number. */
const parse = (text: string): number | undefined => (text.trim() ? Number(text.trim().replace(',', '.')) : undefined);
const asText = (n?: number) => (n === undefined ? '' : String(n));

export const WeighInForm = ({ editing, onSubmit, onCancel }: { editing?: WeighIn; onSubmit: Submit; onCancel: () => void }) => {
  const { health } = useServices();
  const { t } = useI18n();
  const oldDate = editing && today(new Date(editing.time));
  const [date, setDate] = useState(oldDate ?? today());
  const [kg, setKg] = useState(asText(editing?.kg));
  const [fat, setFat] = useState(asText(editing?.fatPct));

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const now = new Date();
    // The time only matters to keep the order: now, or noon on another day.
    const time = editing && date === oldDate ? editing.time : (date === today(now) ? now : new Date(`${date}T12:00:00`)).toISOString();
    const input: WeighInInput = { id: editing?.id, time, kg: parse(kg) ?? NaN, fatPct: parse(fat) };
    void onSubmit(() => health.save(input));
  };
  return (
    <Card title={editing ? t.health.editTitle : t.health.add}>
      <form className="form-grid" onSubmit={submit}>
        <TextField label={t.common.date} type="date" required max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
        <TextField label={t.health.weightKg} inputMode="decimal" required autoFocus value={kg} onChange={(e) => setKg(e.target.value)} />
        <TextField label={t.health.fatPct} inputMode="decimal" placeholder={t.health.optional} value={fat} onChange={(e) => setFat(e.target.value)} />
        <Button type="submit">{t.common.save}</Button>
        <Button type="button" variant="text" onClick={onCancel}>{t.common.cancel}</Button>
      </form>
    </Card>
  );
};

export const ProfileForm = ({ profile, onSubmit, onCancel }: { profile: HealthProfile; onSubmit: Submit; onCancel: () => void }) => {
  const { health } = useServices();
  const { t } = useI18n();
  const [goal, setGoal] = useState(asText(profile.goalKg));
  const [height, setHeight] = useState(asText(profile.heightCm));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void onSubmit(() => health.saveProfile({ goalKg: parse(goal), heightCm: parse(height) }));
  };
  return (
    <Card title={t.health.goalHeight}>
      <form className="form-grid" onSubmit={submit}>
        <TextField label={t.health.goalKg} inputMode="decimal" autoFocus value={goal} onChange={(e) => setGoal(e.target.value)} />
        <TextField label={t.health.heightCm} inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} />
        <Button type="submit">{t.common.save}</Button>
        <Button type="button" variant="text" onClick={onCancel}>{t.common.cancel}</Button>
      </form>
    </Card>
  );
};

/** Shows what is in the file before anything is saved. */
export const ImportForm = ({ onSubmit, onCancel }: { onSubmit: Submit; onCancel: () => void }) => {
  const { health } = useServices();
  const { t, errorText } = useI18n();
  const [preview, setPreview] = useState<WeighInPreview>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // so the same file can be chosen again
    if (!file) return;
    try {
      setPreview(await health.preview(await file.text()));
      setError(undefined);
    } catch (err) {
      setPreview(undefined);
      setError(errorText(err));
    }
  };
  const save = async () => {
    setBusy(true);
    await onSubmit(() => health.import(preview!.fresh));
    setBusy(false);
  };

  return (
    <Card title={t.health.import}>
      <Text muted>{t.health.importHelp}</Text>
      {error && <Banner tone="error">{error}</Banner>}
      {preview && (
        <Text>
          {[
            t.health.importFresh(preview.fresh.length),
            preview.known > 0 && t.health.importKnown(preview.known),
            preview.skipped > 0 && t.health.importSkipped(preview.skipped),
          ].filter(Boolean).join(' ')}
        </Text>
      )}
      <div className="row">
        {!!preview?.fresh.length && (
          <Button disabled={busy} onClick={() => void save()}>{busy ? t.common.saving : t.health.importNow(preview.fresh.length)}</Button>
        )}
        <Button asChild variant={preview?.fresh.length ? 'outlined' : 'filled'}>
          <label>
            {t.health.chooseFile}
            <input type="file" accept=".csv,text/csv" hidden onChange={(e) => void pick(e)} />
          </label>
        </Button>
        <Button variant="text" onClick={onCancel}>{t.common.cancel}</Button>
      </div>
    </Card>
  );
};
