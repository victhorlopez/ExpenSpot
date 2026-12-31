import { Banner, Button, ItemList, LinkButton, Modal, searchOptions, Select, seriesColor, Text, TextField } from '@kit';
import { useState, type FormEvent } from 'react';
import { ACTIVITY, DEFAULT_PCT, kcalOf, MACROS, TARGETS, type Activity, type DietSettings, type Food, type Macros, type Target } from '../domain/diet';
import type { HealthProfile } from '../domain/health';
import { today } from '../../shared/ui/common/today';
import { useI18n } from './i18n/useI18n';
import { asText, parse } from './numberText';
import { useServices } from './ServicesContext';

export interface FormProps {
  /** Why the last try to save failed. */
  error?: string;
  onSubmit: (action: () => Promise<void>) => Promise<void>;
  onCancel: () => void;
}

export const DietForm = ({ profile, suggested, error, onSubmit, onCancel }: FormProps & { profile: HealthProfile; suggested: Activity }) => {
  const { health } = useServices();
  const { t } = useI18n();
  const diet = profile.diet ?? {};
  const [sex, setSex] = useState<string>(diet.sex ?? '');
  const [birthDate, setBirthDate] = useState(diet.birthDate ?? '');
  const [height, setHeight] = useState(asText(profile.heightCm));
  const [activity, setActivity] = useState<string>(diet.activity ?? '');
  const [target, setTarget] = useState<Target>(diet.target ?? 'maintain');
  const [losePct, setLosePct] = useState(asText(diet.losePct ?? DEFAULT_PCT.lose));
  const [gainPct, setGainPct] = useState(asText(diet.gainPct ?? DEFAULT_PCT.gain));
  const [basal, setBasal] = useState(asText(diet.basalKcal));
  const [own, setOwn] = useState(asText(diet.ownKcal));
  const [more, setMore] = useState(diet.basalKcal !== undefined || diet.ownKcal !== undefined);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const next: DietSettings = {
      sex: (sex || undefined) as DietSettings['sex'],
      birthDate: birthDate || undefined,
      activity: (activity || undefined) as Activity | undefined,
      target,
      losePct: parse(losePct),
      gainPct: parse(gainPct),
      basalKcal: parse(basal),
      ownKcal: parse(own),
    };
    void onSubmit(() => health.saveDiet(next, parse(height)));
  };
  return (
    <Modal title={t.diet.settings} onEscape={onCancel}>
      {error && <Banner tone="error">{error}</Banner>}
      <form className="modal-form" onSubmit={submit}>
        <div className="form-grid">
          <Select label={t.diet.sex} value={sex} onChange={setSex} placeholder="–" options={(['male', 'female'] as const).map((s) => ({ value: s, label: t.diet.sexes[s] }))} />
          <TextField label={t.diet.birthDate} type="date" autoFocus max={today()} value={birthDate} onChange={(e) => setBirthDate(e.target.value)} />
          <TextField label={t.health.heightCm} inputMode="decimal" value={height} onChange={(e) => setHeight(e.target.value)} />
          <Select label={t.diet.target} value={target} onChange={(v) => setTarget(v as Target)} options={TARGETS.map((v) => ({ value: v, label: t.diet.targets[v] }))} />
        </div>
        <Select
          label={t.diet.activity}
          value={activity}
          onChange={setActivity}
          options={[
            { value: '', label: t.diet.fromRoutine(t.diet.activities[suggested]) },
            ...(Object.keys(ACTIVITY) as Activity[]).map((a) => ({ value: a, label: `${t.diet.activities[a]} (× ${ACTIVITY[a]})` })),
          ]}
        />
        {more ? (
          <div className="form-grid">
            <TextField label={t.diet.losePct} inputMode="decimal" value={losePct} onChange={(e) => setLosePct(e.target.value)} />
            <TextField label={t.diet.gainPct} inputMode="decimal" value={gainPct} onChange={(e) => setGainPct(e.target.value)} />
            <TextField label={t.diet.ownBasal} inputMode="decimal" placeholder={t.diet.calculated} value={basal} onChange={(e) => setBasal(e.target.value)} />
            <TextField label={t.diet.ownKcal} inputMode="decimal" placeholder={t.diet.calculated} value={own} onChange={(e) => setOwn(e.target.value)} />
          </div>
        ) : (
          <LinkButton onClick={() => setMore(true)}>{t.diet.moreOptions}</LinkButton>
        )}
        <div className="row end">
          <Button type="button" variant="text" onClick={onCancel}>{t.common.cancel}</Button>
          <Button type="submit">{t.common.save}</Button>
        </div>
      </form>
    </Modal>
  );
};

/** A new food, or one to change or delete. */
export const FoodForm = ({ editing, name: firstName = '', error, onSubmit, onCancel, onRemove }: FormProps & { editing?: Food; name?: string; onRemove?: () => void }) => {
  const { diet } = useServices();
  const { t, number } = useI18n();
  const [name, setName] = useState(editing?.name ?? firstName);
  const [unit, setUnit] = useState<Food['unit']>(editing?.unit ?? 'g');
  const [grams, setGrams] = useState({ protein: asText(editing?.protein), fat: asText(editing?.fat), carbs: asText(editing?.carbs) });
  const [amount, setAmount] = useState(asText(editing?.amount));
  const macros: Macros = { protein: parse(grams.protein) ?? 0, fat: parse(grams.fat) ?? 0, carbs: parse(grams.carbs) ?? 0 };
  const kcal = kcalOf(macros);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void onSubmit(() => diet.saveFood({ id: editing?.id, usual: editing?.usual, name, unit, ...macros, amount: parse(amount) ?? 0 }));
  };
  return (
    <Modal title={editing ? t.diet.editFood : t.diet.addFood} onEscape={onCancel}>
      {error && <Banner tone="error">{error}</Banner>}
      <form className="modal-form" onSubmit={submit}>
        <TextField label={t.diet.name} width="full" required autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        <div className="form-grid">
          <Select label={t.diet.unit} value={unit} onChange={(v) => setUnit(v as Food['unit'])} options={(['g', 'piece'] as const).map((u) => ({ value: u, label: t.diet.units[u] }))} />
          <TextField label={`${t.diet.amount} (${t.diet.amountUnit[unit]})`} inputMode="decimal" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <div className="diet-extra">
          {MACROS.map((m) => (
            <TextField key={m} label={t.diet.grams(t.diet.macros[m])} inputMode="decimal" placeholder="0" value={grams[m]} onChange={(e) => setGrams({ ...grams, [m]: e.target.value })} />
          ))}
        </div>
        {/* To compare with the package. */}
        <Text muted small>{t.diet.units[unit]}: {Number.isNaN(kcal) ? '–' : number(kcal, 0)} kcal</Text>
        <div className="row end">
          {onRemove && <Button type="button" variant="text" onClick={onRemove}>{t.common.delete}</Button>}
          <Button type="button" variant="text" onClick={onCancel}>{t.common.cancel}</Button>
          <Button type="submit">{t.common.save}</Button>
        </div>
      </form>
    </Modal>
  );
};

/** The foods that are not eaten now. It stays open, to add several. */
export const FoodPicker = ({ foods, onPick, onEdit, onCreate, onClose }: { foods: readonly Food[]; onPick: (food: Food) => void; onEdit: (food: Food) => void; onCreate: (name: string) => void; onClose: () => void }) => {
  const { t, number } = useI18n();
  const [query, setQuery] = useState('');
  const typed = query.trim();
  const found = typed ? searchOptions(foods.map((f) => ({ value: f.id, label: f.name })), typed).map((o) => foods.find((f) => f.id === o.value)!) : foods;
  return (
    <Modal title={t.diet.addFood} onEscape={onClose}>
      <TextField width="full" type="search" autoFocus aria-label={t.diet.searchFood} placeholder={t.diet.searchFood} value={query} onChange={(e) => setQuery(e.target.value)} />
      <Text muted small>{found.length ? t.diet.pickNote : typed ? t.diet.noMatch : t.diet.allAdded}</Text>
      <div className="food-pick">
        <ItemList
          items={found.map((f) => ({
            key: f.id,
            icon: 'utensils',
            color: seriesColor(1),
            title: <LinkButton onClick={() => onEdit(f)}>{f.name}</LinkButton>,
            meta: `${t.diet.units[f.unit]}: ${number(kcalOf(f), 0)} kcal`,
            actions: <Button size="sm" variant="tonal" aria-label={t.diet.addThis(f.name)} onClick={() => onPick(f)}>{t.diet.add}</Button>,
          }))}
        />
      </div>
      <div className="row end">
        <Button variant="text" onClick={() => onCreate(typed)}>{t.diet.create(typed)}</Button>
        <Button onClick={onClose}>{t.diet.done}</Button>
      </div>
    </Modal>
  );
};
