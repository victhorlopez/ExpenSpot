import { Banner, Button, Card, EmptyState, Icon, IconButton, ItemList, LinkButton, PageTitle, SegmentedButtons, Select, seriesColor, StatTile, Text, TimeLineChart } from '@kit';
import { useState } from 'react';
import { goalDate, METRICS, progress, RANGES, weeklyPace, type Metric, type Range, type WeighIn } from '../domain/health';
import { useAsync } from '../../shared/ui/common/useAsync';
import { today } from '../../shared/ui/common/today';
import { useI18n } from './i18n/useI18n';
import { useServices } from './ServicesContext';
import { ConfirmModal } from './ConfirmModal';
import { ImportForm, ProfileForm, WeighInForm } from './HealthForms';
import { useFitSync } from './useFitSync';
import { WaitingBanner } from './WaitingBanner';

const UNIT: Record<Metric, { unit: string; digits: number }> = {
  kg: { unit: ' kg', digits: 1 },
  bmi: { unit: '', digits: 1 },
  fatPct: { unit: ' %', digits: 1 },
  muscleKg: { unit: ' kg', digits: 1 },
  waterPct: { unit: ' %', digits: 1 },
  visceralFat: { unit: '', digits: 0 },
  boneKg: { unit: ' kg', digits: 1 },
  basalKcal: { unit: ' kcal', digits: 0 },
};
const PAGE = 10;

type Open = { form: 'add' | 'import' | 'profile' } | { form: 'edit'; weighIn: WeighIn };

/** The weight and how it goes, with everything else the scale measures. */
export const HealthPage = () => {
  const { health } = useServices();
  const { t, errorText, number, dayLabel, dateLabel } = useI18n();
  const [state, reload] = useAsync(async () => {
    const [weighIns, profile] = await Promise.all([health.weighIns(), health.profile()]);
    return { weighIns, profile };
  }, [health]);
  useFitSync(reload);
  const [range, setRange] = useState<Range>('quarter');
  const [chosenMetric, setMetric] = useState<Metric>('kg');
  const [open, setOpen] = useState<Open>();
  const [removing, setRemoving] = useState<WeighIn>();
  const [shown, setShown] = useState(PAGE);
  const [error, setError] = useState<string>();
  const [pulling, setPulling] = useState(false);
  const [pulled, setPulled] = useState<number>();

  const run = async (action: () => Promise<void>) => {
    try {
      await action();
      setError(undefined);
      setOpen(undefined);
    } catch (e) {
      setError(errorText(e));
    }
    reload();
  };
  const pull = async () => {
    setPulling(true);
    setPulled(undefined);
    await run(async () => setPulled(await health.pull()));
    setPulling(false);
  };
  const close = () => {
    setError(undefined);
    setOpen(undefined);
  };

  const show = (value: number, metric: Metric = 'kg', signed = false) => `${number(value, UNIT[metric].digits, signed)}${UNIT[metric].unit}`;
  const { weighIns = [], profile } = state.data ?? {};
  const now = new Date();
  const { goalKg, heightCm } = profile ?? {};
  const [latest, before] = weighIns;

  // Only the figures there are: a plain scale measures nothing but weight.
  const available = METRICS.filter((m) => m === 'kg' || progress(weighIns, m, 'all', now, heightCm));
  const metric = available.includes(chosenMetric) ? chosenMetric : 'kg';
  const inRange = progress(weighIns, metric, range, now, heightCm);
  const weight = progress(weighIns, 'kg', range, now);
  const pace = weeklyPace(weighIns, now);
  const spansYears = !!inRange && inRange.points[inRange.points.length - 1].time - inRange.points[0].time > RANGES.year * 86_400_000;

  /** Good when it brings the weight closer to the goal. */
  const change = (kg: number) =>
    Math.abs(kg) < 0.05
      ? undefined
      : {
          direction: kg > 0 ? ('up' as const) : ('down' as const),
          good: goalKg === undefined || !latest ? undefined : Math.abs(latest.kg - goalKg) < Math.abs(latest.kg - kg - goalKg),
          text: show(Math.abs(kg)),
        };
  const reached = latest && goalKg !== undefined && Math.abs(latest.kg - goalKg) < 0.05;
  const goalOn = latest && goalKg !== undefined && pace !== undefined ? goalDate(latest.kg, goalKg, pace, now) : undefined;

  return (
    <div className="page">
      <div className="page-head">
        <PageTitle>{t.health.title}</PageTitle>
        <div className="row">
          {health.canPull && (
            <Button variant="outlined" disabled={pulling} onClick={() => void pull()}>{pulling ? t.health.pulling : t.health.pull}</Button>
          )}
          <Button variant="outlined" onClick={() => setOpen({ form: 'import' })}>{health.canPull ? t.health.importFile : t.health.import}</Button>
          <Button variant="outlined" onClick={() => setOpen({ form: 'profile' })}>{t.health.goalHeight}</Button>
          <Button onClick={() => setOpen({ form: 'add' })}><Icon name="add" /> {t.health.add}</Button>
        </div>
      </div>
      {state.status === 'error' && <Banner tone="error">{t.health.loadError(errorText(state.error))}</Banner>}
      {error && <Banner tone="error">{error}</Banner>}
      {pulled !== undefined && <Banner>{t.health.pulled(pulled)}</Banner>}
      <WaitingBanner onSent={reload} />
      {!state.data && state.status === 'loading' && <Card><Text muted>{t.common.loading}</Text></Card>}

      {open?.form === 'add' && <WeighInForm key="new" onSubmit={run} onCancel={close} />}
      {open?.form === 'edit' && <WeighInForm key={open.weighIn.id} editing={open.weighIn} onSubmit={run} onCancel={close} />}
      {open?.form === 'import' && <ImportForm onSubmit={run} onCancel={close} />}
      {open?.form === 'profile' && profile && <ProfileForm profile={profile} onSubmit={run} onCancel={close} />}

      {state.data && !latest && <EmptyState title={t.health.none}>{t.health.noneText}</EmptyState>}
      {latest && (
        <>
          <div>
            <SegmentedButtons
              aria-label={t.health.range}
              value={range}
              onChange={(v) => setRange(v as Range)}
              options={(Object.keys(RANGES) as Range[]).map((r) => ({ value: r, label: t.health.ranges[r] }))}
            />
          </div>
          <div className="kpis">
            <StatTile
              label={t.health.weight}
              value={show(latest.kg)}
              change={before && change(latest.kg - before.kg)}
              note={before && change(latest.kg - before.kg) ? t.health.sinceLast : t.health.lastWeighIn(dateLabel(latest.time))}
            />
            <StatTile
              label={`${t.health.changeIn} · ${t.health.ranges[range]}`}
              value={weight?.change === undefined ? '–' : show(weight.change, 'kg', true)}
              note={pace !== undefined && t.health.pace(show(pace, 'kg', true))}
            />
            <StatTile
              label={goalKg === undefined ? t.health.goal : t.health.goalLine(show(goalKg))}
              value={goalKg === undefined ? '–' : reached ? t.health.goalReached : t.health.toGoal(show(Math.abs(latest.kg - goalKg)))}
              note={goalKg === undefined ? t.health.noGoal : goalOn && t.health.reachedBy(dateLabel(goalOn.toISOString()))}
            />
          </div>

          <Card
            title={t.health.metrics[metric]}
            actions={
              available.length > 1 && (
                <Select
                  size="sm"
                  aria-label={t.health.figure}
                  value={metric}
                  onChange={(v) => setMetric(v as Metric)}
                  options={available.map((m) => ({ value: m, label: t.health.metrics[m] }))}
                />
              )
            }
          >
            {inRange ? (
              <>
                <TimeLineChart
                  data={inRange.points}
                  name={t.health.metrics[metric]}
                  format={(v) => show(v, metric)}
                  formatAxis={(v) => number(v, 0)}
                  formatTime={(time) => (spansYears ? dateLabel(new Date(time).toISOString()) : dayLabel(today(new Date(time))))}
                  target={metric === 'kg' && goalKg !== undefined ? { value: goalKg, label: t.health.goalLine(show(goalKg)) } : undefined}
                />
                <Text muted small>{t.health.lowHigh(show(inRange.min, metric), show(inRange.max, metric), show(inRange.average, metric))}</Text>
              </>
            ) : (
              <Text muted>{t.health.noneInRange}</Text>
            )}
          </Card>

          <div className="grid-2">
            {available.length > 1 && (
              <Card title={t.health.composition}>
                <Text muted small>{t.health.compositionNote}</Text>
                <ItemList
                  items={available.filter((m) => m !== 'kg').map((m) => {
                    // The newest there is, also when it is from before the period.
                    const p = progress(weighIns, m, range, now, heightCm);
                    const newest = p ?? progress(weighIns, m, 'all', now, heightCm)!;
                    return {
                      key: m,
                      icon: 'heart',
                      color: seriesColor(2),
                      title: <LinkButton onClick={() => setMetric(m)}>{t.health.metrics[m]}</LinkButton>,
                      meta: p?.change === undefined ? '–' : show(p.change, m, true),
                      value: show(newest.latest, m),
                    };
                  })}
                />
              </Card>
            )}
            <Card title={t.health.history}>
              <ItemList
                items={weighIns.slice(0, shown).map((w) => ({
                  key: w.id,
                  icon: 'heart',
                  color: seriesColor(0),
                  title: show(w.kg),
                  meta: [dateLabel(w.time), w.fatPct !== undefined && `${t.health.metrics.fatPct} ${show(w.fatPct, 'fatPct')}`].filter(Boolean).join(' · '),
                  actions: (
                    <>
                      <IconButton icon="edit" label={t.health.edit} onClick={() => { setOpen({ form: 'edit', weighIn: w }); scrollTo({ top: 0 }); }} />
                      <IconButton icon="delete" label={t.health.remove} onClick={() => setRemoving(w)} />
                    </>
                  ),
                }))}
              />
              {weighIns.length > shown && (
                <LinkButton onClick={() => setShown(shown + 5 * PAGE)}>{t.health.showMore(Math.min(5 * PAGE, weighIns.length - shown))}</LinkButton>
              )}
            </Card>
          </div>
        </>
      )}
      {removing && (
        <ConfirmModal
          title={t.health.remove}
          text={t.health.removeText(`${show(removing.kg)}, ${dateLabel(removing.time)}`)}
          action={t.common.delete}
          onCancel={() => setRemoving(undefined)}
          onConfirm={() => { setRemoving(undefined); void run(() => health.remove(removing.id)); }}
        />
      )}
    </div>
  );
};
