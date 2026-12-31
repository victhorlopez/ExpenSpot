import { Banner, Button, IconButton, ItemList, Modal, SegmentedButtons, Select, seriesColor, Text, TextField } from '@kit';
import { useState, type FormEvent } from 'react';
import { kcalOf, MACROS, type Food, type Macros } from '../domain/diet';
import { choicesOf, foodsOf, presetMacros, type MealPreset } from '../domain/mealPresets';
import type { FormProps } from './DietForms';
import { useI18n } from './i18n/useI18n';
import { asText } from './numberText';
import { useServices } from './ServicesContext';

interface PresetListProps {
  presets: readonly MealPreset[];
  foods: readonly Food[];
  /** To compare them with. */
  target?: Macros;
  error?: string;
  note?: string;
  busy: boolean;
  onUse: (preset: MealPreset, chosen: readonly string[]) => void;
  onRemove: (preset: MealPreset) => void;
  onAddMeals: () => void;
  /** Not there while nothing is eaten. */
  onSave?: () => void;
  onClose: () => void;
}

/** The presets, what each comes to, and a button to eat it. */
export const PresetList = ({ presets, foods, target, error, note, busy, onUse, onRemove, onAddMeals, onSave, onClose }: PresetListProps) => {
  const { t, number } = useI18n();
  const choices = choicesOf(presets, foods);
  /** The food taken from each choice, by position; the first unless the user picks the other. */
  const [picked, setPicked] = useState<Readonly<Record<number, string>>>({});
  const chosen = choices.map(([first], i) => picked[i] ?? first.id);
  return (
    <Modal title={t.diet.presets} onEscape={onClose}>
      {error && <Banner tone="error">{error}</Banner>}
      {note && <Banner>{note}</Banner>}
      {presets.length ? (
        <>
          {choices.map((pair, i) => (
            <SegmentedButtons
              key={pair.map((f) => f.id).join()}
              aria-label={t.diet.choose(pair[0].name, pair[1].name)}
              value={chosen[i]}
              onChange={(id) => setPicked({ ...picked, [i]: id })}
              options={pair.map((f) => ({ value: f.id, label: f.name }))}
            />
          ))}
          <div className="food-pick">
            <ItemList
              divided
              items={presets.map((p) => {
                const list = foodsOf(p, foods, chosen);
                const macros = presetMacros(p, foods, chosen);
                const gone = p.items.length - list.length;
                return {
                  key: p.id,
                  icon: 'utensils',
                  color: seriesColor(1),
                  title: p.name,
                  meta: (
                    <>
                      <span>{number(kcalOf(macros), 0)} kcal</span>
                      {MACROS.map((m) => <span key={m}>{t.diet.macros[m]} {number(macros[m], 0)}{target && `/${number(target[m], 0)}`}</span>)}
                      <span>{list.map((f) => `${f.name} ${asText(f.amount)} ${t.diet.amountUnit[f.unit]}`).join(', ')}</span>
                      {gone > 0 && <span>{t.diet.foodsGone(gone)}</span>}
                    </>
                  ),
                  actions: (
                    <div className="row">
                      <Button size="sm" variant="tonal" aria-label={t.diet.usePreset(p.name)} disabled={!list.length} onClick={() => onUse(p, chosen)}>{t.diet.use}</Button>
                      <IconButton icon="close" label={`${t.diet.removePreset}: ${p.name}`} onClick={() => onRemove(p)} />
                    </div>
                  ),
                };
              })}
            />
          </div>
        </>
      ) : (
        <>
          <Text muted>{t.diet.noPresets}</Text>
          <div><Button disabled={busy} onClick={onAddMeals}>{t.diet.addMeals}</Button></div>
        </>
      )}
      <div className="row end">
        {onSave && <Button variant="text" onClick={onSave}>{t.diet.savePreset}</Button>}
        <Button variant={presets.length ? 'filled' : 'text'} onClick={onClose}>{t.diet.done}</Button>
      </div>
    </Modal>
  );
};

interface PresetFormProps extends FormProps {
  presets: readonly MealPreset[];
  /** What is eaten now. */
  current: Macros;
}

/** Saves what is eaten now as a new preset, or in place of one there is. */
export const PresetForm = ({ presets, current, error, onSubmit, onCancel }: PresetFormProps) => {
  const { diet } = useServices();
  const { t, number } = useI18n();
  const [id, setId] = useState('');
  const [name, setName] = useState('');
  const choose = (next: string) => {
    setId(next);
    setName(presets.find((p) => p.id === next)?.name ?? '');
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void onSubmit(() => diet.savePreset({ id: id || undefined, name }));
  };
  return (
    <Modal title={t.diet.savePreset} onEscape={onCancel}>
      {error && <Banner tone="error">{error}</Banner>}
      <form className="modal-form" onSubmit={submit}>
        {presets.length > 0 && (
          <Select label={t.diet.saveAs} value={id} onChange={choose} options={[{ value: '', label: t.diet.newPreset }, ...presets.map((p) => ({ value: p.id, label: p.name }))]} />
        )}
        <TextField label={t.diet.name} width="full" required autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        <Text muted small>{number(kcalOf(current), 0)} kcal · {MACROS.map((m) => `${t.diet.macros[m]} ${number(current[m], 0)}`).join(' · ')}</Text>
        <div className="row end">
          <Button type="button" variant="text" onClick={onCancel}>{t.common.cancel}</Button>
          <Button type="submit">{t.common.save}</Button>
        </div>
      </form>
    </Modal>
  );
};
