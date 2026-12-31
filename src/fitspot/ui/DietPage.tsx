import { AmountField, Banner, Button, Card, EmptyState, GoalBar, GoalRing, Icon, IconButton, ItemList, LinkButton, PageTitle, SegmentedButtons, seriesColor, StickySummary, Text, TextField } from '@kit';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import {
  ACTIVITY, activityFor, ageOn, DEFAULT_PCT, dietPlan, eaten, firstAmount, kcalOf, MACROS, NO_MACROS, stepAmount, TARGETS, totalOf, withAmount,
  type DietSettings, type Food, type Macro, type Macros, type Target,
} from '../domain/diet';
import { isEaten, type MealPreset } from '../domain/mealPresets';
import { STARTER_FOODS, type StarterFood } from '../domain/starterFoods';
import { workoutsPerWeek } from '../domain/training';
import { useAsync } from '../../shared/ui/common/useAsync';
import { today } from '../../shared/ui/common/today';
import { ConfirmModal } from './ConfirmModal';
import { DietForm, FoodForm, FoodPicker } from './DietForms';
import { PresetForm, PresetList } from './DietPresets';
import { starterFoodNames } from './i18n/i18n';
import { useI18n } from './i18n/useI18n';
import { asText, parse } from './numberText';
import { useServices } from './ServicesContext';
import { useFitSync } from './useFitSync';
import { WaitingBanner } from './WaitingBanner';

type Open =
  | { form: 'settings' | 'pick' | 'presets' | 'savePreset' }
  | { form: 'create'; name: string }
  | { form: 'edit' | 'remove'; food: Food }
  | { form: 'usePreset'; preset: MealPreset; chosen: readonly string[] }
  | { form: 'removePreset'; preset: MealPreset };

/** This far over the target, as a part of it, is still fine. */
const CLOSE = 0.05;
/** The step buttons save once they are left alone for this long. */
const SAVE_AFTER = 700;

/** What is typed, while it is a usable number. */
const typedOr = (text: string | undefined, saved: number): number => {
  const n = text === undefined ? saved : (parse(text) ?? 0);
  return n >= 0 ? n : saved;
};

/** The calories and macros to reach, and the foods that add up to them. */
export const DietPage = () => {
  const { diet, health, training } = useServices();
  const { t, errorText, number } = useI18n();
  const [state, reload, update] = useAsync(async () => {
    const [foods, extra, presets, weighIns, profile, routine] = await Promise.all([diet.foods(), diet.extra(), diet.presets(), health.weighIns(), health.profile(), training.routine()]);
    return { foods, extra, presets, kg: weighIns[0]?.kg, profile, suggested: activityFor(routine ? workoutsPerWeek(routine) : 0) };
  }, [diet, health, training]);
  useFitSync(reload);
  const [open, setOpen] = useState<Open>();
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  /** Foods that adding the meals put in the list. */
  const [added, setAdded] = useState<readonly string[]>([]);
  /** Amounts not saved yet, by food id. They count at once. The ref is for the timers, which outlive a render. */
  const [typed, showTyped] = useState<Readonly<Record<string, string>>>({});
  const typedNow = useRef(typed);
  const timers = useRef(new Map<string, number>());
  const [typedExtra, setTypedExtra] = useState<Partial<Record<Macro, string>>>({});

  const { foods = [], extra: savedExtra = NO_MACROS, presets = [], kg, profile, suggested = 'sedentary' } = state.data ?? {};
  const inUse = foods.filter((f) => f.amount > 0);
  const notInUse = foods.filter((f) => !(f.amount > 0));
  const withTyped = (f: Food): Food => ({ ...f, amount: typedOr(typed[f.id], f.amount) });
  const extra: Macros = {
    protein: typedOr(typedExtra.protein, savedExtra.protein),
    fat: typedOr(typedExtra.fat, savedExtra.fat),
    carbs: typedOr(typedExtra.carbs, savedExtra.carbs),
  };
  const total = totalOf([...inUse.map((f) => eaten(withTyped(f))), extra]);
  const settings = profile?.diet ?? {};
  const activity = settings.activity ?? suggested;
  const target = settings.target ?? 'maintain';
  const plan = dietPlan(settings, { kg, heightCm: profile?.heightCm }, activity, today());

  /** Saves; a form only closes when that worked. */
  const run = async (action: () => Promise<void>, close = true) => {
    try {
      await action();
      setError(undefined);
      if (close) setOpen(undefined);
    } catch (e) {
      setError(errorText(e));
    }
    reload();
  };
  const setTyped = (id: string, text: string | undefined) => {
    const { [id]: _old, ...rest } = typedNow.current;
    typedNow.current = text === undefined ? rest : { ...rest, [id]: text };
    showTyped(typedNow.current);
  };
  const setAmount = (id: string, amount: number) => {
    if (amount >= 0 && amount <= 10_000) update((d) => ({ ...d, foods: d.foods.map((f) => (f.id === id ? withAmount(f, amount) : f)) }));
    void run(() => diet.setAmount(id, amount), false);
  };
  const saveTyped = (id: string) => {
    clearTimeout(timers.current.get(id));
    const amount = parse(typedNow.current[id] ?? '');
    setTyped(id, undefined);
    // An emptied field goes back to what it was: the cross takes a food out.
    if (amount !== undefined && amount !== foods.find((f) => f.id === id)?.amount) setAmount(id, amount);
  };
  const step = (f: Food, up: boolean) => {
    setTyped(f.id, asText(stepAmount(f.unit, f.amount, up)));
    clearTimeout(timers.current.get(f.id));
    timers.current.set(f.id, window.setTimeout(() => saveTyped(f.id), SAVE_AFTER));
  };
  const takeOut = (id: string) => {
    clearTimeout(timers.current.get(id));
    setTyped(id, undefined);
    setAmount(id, 0);
  };
  // Leaving the page does not lose the last step.
  useEffect(() => {
    const waiting = timers.current;
    return () => {
      waiting.forEach((timer) => clearTimeout(timer));
      for (const [id, text] of Object.entries(typedNow.current)) {
        const amount = parse(text);
        if (amount !== undefined) diet.setAmount(id, amount).catch(() => undefined);
      }
      typedNow.current = {};
    };
  }, [diet]);

  const leaveExtra = (macro: Macro) => {
    const text = typedExtra[macro];
    if (text === undefined) return;
    const next = { ...savedExtra, [macro]: parse(text) ?? 0 };
    setTypedExtra(({ [macro]: _done, ...rest }) => rest);
    if (next[macro] === savedExtra[macro]) return;
    if (next[macro] >= 0 && next[macro] <= 1000) update((d) => ({ ...d, extra: next }));
    void run(() => diet.saveExtra(next), false);
  };
  const addStarter = async () => {
    setBusy(true);
    const list = (Object.keys(STARTER_FOODS) as StarterFood[]).map((k) => ({ name: t.diet.starter[k], ...STARTER_FOODS[k], amount: 0 }));
    await run(() => diet.addFoods(list));
    setBusy(false);
    setOpen({ form: 'pick' });
  };
  const changeSettings = (changes: DietSettings) => {
    const next = { ...settings, ...changes };
    update((d) => ({ ...d, profile: { ...d.profile, diet: next } }));
    void run(() => health.saveDiet(next, profile?.heightCm), false);
  };
  const openForm = (next: Open) => {
    setError(undefined);
    setOpen(next);
  };
  const openPresets = () => {
    // The last steps are saved first, or they would come after the preset.
    for (const id of Object.keys(typedNow.current)) saveTyped(id);
    setAdded([]);
    openForm({ form: 'presets' });
  };
  const addMeals = async () => {
    setBusy(true);
    await run(async () => setAdded(await diet.addStarterMeals({ meals: t.diet.starterMeals, foods: starterFoodNames(t.diet.starter) })), false);
    setBusy(false);
  };
  const applyPreset = (preset: MealPreset, chosen: readonly string[]) => void run(() => diet.applyPreset(preset.id, chosen));
  const pickPreset = (preset: MealPreset, chosen: readonly string[]) => {
    if (!inUse.length || presets.some((p) => isEaten(p, foods))) applyPreset(preset, chosen);
    else openForm({ form: 'usePreset', preset, chosen });
  };
  const close = () => {
    setError(undefined);
    setOpen(undefined);
  };

  const kcal = (n: number) => `${number(n, 0)} kcal`;
  const grams = (n: number) => `${number(n, 0)} g`;
  const goal = (value: number, of: number) => {
    const fraction = of > 0 ? value / of : value > 0 ? 2 : 1;
    return { fraction, tone: fraction > 1 + CLOSE ? ('warning' as const) : ('ok' as const) };
  };
  const difference = (value: number, of: number, show: (n: number) => string) => (value > of ? t.diet.over(show(value - of)) : t.diet.left(show(of - value)));
  const { macros } = plan;
  const totalKcal = kcalOf(total);
  const pct = target === 'lose' ? (settings.losePct ?? DEFAULT_PCT.lose) : (settings.gainPct ?? DEFAULT_PCT.gain);
  const targetNote =
    settings.ownKcal !== undefined ? t.diet.ownUsed : target === 'maintain' ? t.diet.sameAsMaintenance : t.diet[target === 'lose' ? 'less' : 'more'](number(pct, 0));

  return (
    <div className="page">
      <div className="page-head">
        <PageTitle>{t.diet.title}</PageTitle>
        <div className="row">
          <Button variant="tonal" disabled={!state.data} onClick={openPresets}><Icon name="utensils" /> {t.diet.presets}</Button>
          <Button disabled={!state.data} onClick={() => openForm({ form: 'pick' })}><Icon name="add" /> {t.diet.addFood}</Button>
        </div>
      </div>
      {state.status === 'error' && <Banner tone="error">{t.diet.loadError(errorText(state.error))}</Banner>}
      {error && !open && <Banner tone="error">{error}</Banner>}
      <WaitingBanner onSent={reload} />
      {!state.data && state.status === 'loading' && <Card><Text muted>{t.common.loading}</Text></Card>}

      {state.data && (
        <>
          {kg === undefined && (
            <Banner><span>{t.diet.noWeight} <Link to="/fit/health">{t.diet.toHealth}</Link></span></Banner>
          )}
          {plan.belowBasal && <Banner tone="warning">{t.diet.belowBasal}</Banner>}
          {plan.noRoomForCarbs && <Banner tone="warning">{t.diet.noRoom}</Banner>}
          <div className="diet">
            <div className="diet-main">
              {plan.kcal === undefined ? (
                <EmptyState title={t.diet.none} action={<Button onClick={() => openForm({ form: 'settings' })}>{t.diet.settings}</Button>}>{t.diet.noneText}</EmptyState>
              ) : (
                <Card>
                  <div className="diet-goals">
                    <GoalRing
                      {...goal(totalKcal, plan.kcal)}
                      value={number(Math.abs(plan.kcal - totalKcal), 0)}
                      label={totalKcal > plan.kcal ? t.diet.kcalOver : t.diet.kcalLeft}
                      note={t.diet.kcalOf(number(totalKcal, 0), number(plan.kcal, 0))}
                    />
                    {macros && (
                      <div className="diet-macros">
                        {MACROS.map((m) => (
                          <GoalBar
                            key={m}
                            {...goal(total[m], macros[m])}
                            label={t.diet.macros[m]}
                            used={number(total[m], 0)}
                            limit={t.diet.of(grams(macros[m]))}
                            remaining={difference(total[m], macros[m], grams)}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                </Card>
              )}

              {foods.length ? (
                <div className="diet-foods">
                  <Card title={t.diet.foods}>
                    {inUse.length ? (
                      <ItemList
                        divided
                        items={inUse.map((saved) => {
                          const f = withTyped(saved);
                          const m = eaten(f);
                          return {
                            key: f.id,
                            icon: 'utensils',
                            color: seriesColor(1),
                            title: <LinkButton title={t.diet.editFood} onClick={() => openForm({ form: 'edit', food: saved })}>{f.name}</LinkButton>,
                            meta: MACROS.map((k) => <span key={k}>{t.diet.macros[k]} {number(m[k], 0)}</span>),
                            value: kcal(kcalOf(m)),
                            actions: (
                              <div className="row">
                                <AmountField
                                  label={t.diet.amountOf(f.name)}
                                  unit={t.diet.amountUnit[f.unit]}
                                  value={typed[f.id] ?? asText(f.amount)}
                                  onChange={(text) => setTyped(f.id, text)}
                                  onDone={() => typed[f.id] !== undefined && saveTyped(f.id)}
                                  less={{ label: t.diet.lessOf(f.name), onClick: stepAmount(f.unit, f.amount, false) < f.amount ? () => step(f, false) : undefined }}
                                  more={{ label: t.diet.moreOf(f.name), onClick: () => step(f, true) }}
                                />
                                <IconButton icon="close" label={t.diet.takeOut(f.name)} onClick={() => takeOut(f.id)} />
                              </div>
                            ),
                          };
                        })}
                      />
                    ) : (
                      <Text muted>{t.diet.nothingEaten}</Text>
                    )}
                    <div><Button variant="tonal" onClick={() => openForm({ form: 'pick' })}><Icon name="add" /> {t.diet.addFood}</Button></div>
                  </Card>
                  {plan.kcal !== undefined && inUse.length > 0 && (
                    <StickySummary title={difference(totalKcal, plan.kcal, kcal)}>
                      {macros && MACROS.map((m) => <span key={m}>{t.diet.macros[m]} {number(total[m], 0)}/{number(macros[m], 0)}</span>)}
                    </StickySummary>
                  )}
                </div>
              ) : (
                <EmptyState title={t.diet.foods} action={<Button disabled={busy} onClick={() => void addStarter()}>{t.diet.addStarter}</Button>}>{t.diet.noFoods}</EmptyState>
              )}

              <Card title={t.diet.extra}>
                <Text muted small>{t.diet.extraNote}</Text>
                <div className="diet-extra">
                  {MACROS.map((m) => (
                    <TextField
                      key={m}
                      label={t.diet.grams(t.diet.macros[m])}
                      inputMode="decimal"
                      value={typedExtra[m] ?? asText(savedExtra[m])}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => setTypedExtra({ ...typedExtra, [m]: e.target.value })}
                      onBlur={() => leaveExtra(m)}
                      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
                    />
                  ))}
                </div>
              </Card>
            </div>

            {plan.kcal !== undefined && (
              <Card
                title={t.diet.yourTarget}
                actions={<Button size="sm" variant="outlined" onClick={() => openForm({ form: 'settings' })}><Icon name="edit" /> {t.diet.change}</Button>}
              >
                {settings.ownKcal === undefined ? (
                  <SegmentedButtons
                    aria-label={t.diet.target}
                    value={target}
                    onChange={(v) => changeSettings({ target: v as Target })}
                    options={TARGETS.map((v) => ({ value: v, label: t.diet.targetsShort[v] }))}
                  />
                ) : (
                  plan.targets && <LinkButton onClick={() => changeSettings({ ownKcal: undefined })}>{t.diet.useCalculated}</LinkButton>
                )}
                <ItemList
                  items={[
                    ...(plan.basal !== undefined && plan.maintenance !== undefined
                      ? [
                          {
                            key: 'basal', icon: 'heart' as const, color: seriesColor(1), title: t.diet.basal, value: kcal(plan.basal),
                            meta:
                              settings.basalKcal !== undefined || !settings.sex
                                ? t.diet.basalOwn
                                : t.diet.person(t.diet.sexes[settings.sex], ageOn(settings.birthDate!, today()), `${number(profile!.heightCm!, 0)} cm`, `${number(kg!, 1)} kg`),
                          },
                          {
                            key: 'maintenance', icon: 'dumbbell' as const, color: seriesColor(2), title: t.diet.maintenance, value: kcal(plan.maintenance),
                            meta: `${t.diet.activities[activity]}, × ${number(ACTIVITY[activity], 2)}`,
                          },
                        ]
                      : []),
                    { key: 'target', icon: 'check', color: seriesColor(0), title: t.diet.target, meta: targetNote, value: kcal(plan.kcal) },
                  ]}
                />
                <Text muted small>{t.diet.estimate}</Text>
              </Card>
            )}
          </div>
        </>
      )}

      {open?.form === 'settings' && profile && <DietForm profile={profile} suggested={suggested} error={error} onSubmit={run} onCancel={close} />}
      {open?.form === 'presets' && (
        <PresetList
          presets={presets}
          foods={foods}
          target={macros}
          error={error}
          note={added.length ? t.diet.foodsAdded(added.join(', ')) : undefined}
          busy={busy}
          onUse={pickPreset}
          onRemove={(preset) => openForm({ form: 'removePreset', preset })}
          onAddMeals={() => void addMeals()}
          onSave={inUse.length ? () => openForm({ form: 'savePreset' }) : undefined}
          onClose={close}
        />
      )}
      {open?.form === 'savePreset' && <PresetForm presets={presets} current={totalOf(inUse.map(eaten))} error={error} onSubmit={run} onCancel={openPresets} />}
      {open?.form === 'usePreset' && (
        <ConfirmModal
          title={t.diet.replaceFoods}
          text={t.diet.replaceFoodsText(open.preset.name)}
          action={t.diet.use}
          onCancel={openPresets}
          onConfirm={() => applyPreset(open.preset, open.chosen)}
        />
      )}
      {open?.form === 'removePreset' && (
        <ConfirmModal
          title={t.diet.removePreset}
          text={t.diet.removeFoodText(open.preset.name)}
          action={t.common.delete}
          onCancel={openPresets}
          onConfirm={() => void run(() => diet.removePreset(open.preset.id))}
        />
      )}
      {open?.form === 'pick' && (
        <FoodPicker
          foods={notInUse}
          onPick={(f) => setAmount(f.id, firstAmount(f))}
          onEdit={(food) => openForm({ form: 'edit', food })}
          onCreate={(name) => openForm({ form: 'create', name })}
          onClose={close}
        />
      )}
      {open?.form === 'create' && <FoodForm name={open.name} error={error} onSubmit={run} onCancel={close} />}
      {open?.form === 'edit' && (
        <FoodForm key={open.food.id} editing={open.food} error={error} onSubmit={run} onCancel={close} onRemove={() => openForm({ form: 'remove', food: open.food })} />
      )}
      {open?.form === 'remove' && (
        <ConfirmModal
          title={t.diet.removeFood}
          text={t.diet.removeFoodText(open.food.name)}
          action={t.common.delete}
          onCancel={close}
          onConfirm={() => void run(() => diet.removeFood(open.food.id))}
        />
      )}
    </div>
  );
};
